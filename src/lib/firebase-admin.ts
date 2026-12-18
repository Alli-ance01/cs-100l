import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, initializeFirestore, type Firestore } from "firebase-admin/firestore";
import {
  DEFAULT_COHORTS,
  DEFAULT_COHORT_ID,
  DEFAULT_DEPARTMENTS,
  DEFAULT_FACULTIES,
  DEFAULT_FACULTY_ID,
  DEFAULT_PLATFORM_CONFIG,
} from "./platform";
import type {
  Cohort,
  Department,
  Faculty,
  PlatformConfig,
  RepProfile,
} from "./types";

function normalizePrivateKey(raw?: string): string | undefined {
  if (!raw) return undefined;
  let cleaned = raw.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1);
  }
  return cleaned.replace(/\\n/g, "\n");
}

function getServiceAccountCredential() {
  const rawJson = process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON;
  if (rawJson) {
    let cleanedJson = rawJson.trim();
    if (
      (cleanedJson.startsWith("'") && cleanedJson.endsWith("'")) ||
      (cleanedJson.startsWith('"') && cleanedJson.endsWith('"'))
    ) {
      cleanedJson = cleanedJson.slice(1, -1);
    }
    const parsed = JSON.parse(cleanedJson);
    return cert({
      projectId: parsed.project_id,
      clientEmail: parsed.client_email,
      privateKey: normalizePrivateKey(parsed.private_key),
    });
  }

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim();
  const privateKey = normalizePrivateKey(process.env.FIREBASE_ADMIN_PRIVATE_KEY);

  if (projectId && clientEmail && privateKey) {
    return cert({ projectId, clientEmail, privateKey });
  }

  return null;
}

export function isFirebaseAdminConfigured(): boolean {
  return Boolean(
    process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON ||
      (process.env.FIREBASE_ADMIN_PROJECT_ID &&
        process.env.FIREBASE_ADMIN_CLIENT_EMAIL &&
        process.env.FIREBASE_ADMIN_PRIVATE_KEY)
  );
}

let cachedAdminApp: App | null = null;
let cachedAdminDb: Firestore | null = null;

export function getFirebaseAdmin(): { auth: Auth; db: Firestore } {
  if (!cachedAdminApp) {
    if (getApps().length > 0) {
      cachedAdminApp = getApps()[0]!;
    } else {
      const credential = getServiceAccountCredential();
      if (!credential) {
        throw new Error(
          "Firebase Admin is not configured. Set FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON or individual FIREBASE_ADMIN_* variables."
        );
      }
      cachedAdminApp = initializeApp({ credential });
    }
  }

  if (!cachedAdminDb) {
    try {
      cachedAdminDb = initializeFirestore(cachedAdminApp, { preferRest: true });
    } catch {
      cachedAdminDb = getFirestore(cachedAdminApp);
    }
  }

  return {
    auth: getAuth(cachedAdminApp),
    db: cachedAdminDb,
  };
}

function getConfiguredSuperAdminEmails(): string[] {
  const raw = [
    process.env.SUPER_ADMIN_EMAIL || "",
    process.env.BOOTSTRAP_LEAD_REP_EMAIL || "",
  ]
    .join(",")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set(raw));
}

export function isSuperAdminEmail(email: string): boolean {
  if (!email) return false;
  return getConfiguredSuperAdminEmails().includes(email.trim().toLowerCase());
}

export async function loadPlatformRegistry(db: Firestore): Promise<{
  config: PlatformConfig;
  faculties: Faculty[];
  departments: Department[];
  cohorts: Cohort[];
}> {
  const [cfgSnap, facSnap, deptSnap, cohSnap] = await Promise.all([
    db.collection("platformConfig").doc("main").get(),
    db.collection("faculties").get(),
    db.collection("departments").get(),
    db.collection("cohorts").get(),
  ]);

  const config: PlatformConfig = cfgSnap.exists
    ? { ...DEFAULT_PLATFORM_CONFIG, ...(cfgSnap.data() as Partial<PlatformConfig>) }
    : DEFAULT_PLATFORM_CONFIG;

  const faculties: Faculty[] =
    facSnap.size > 0
      ? facSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Faculty, "id">) }))
          .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
      : DEFAULT_FACULTIES;

  const departments: Department[] =
    deptSnap.size > 0
      ? deptSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Department, "id">) }))
          .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
      : DEFAULT_DEPARTMENTS;

  const cohorts: Cohort[] =
    cohSnap.size > 0
      ? cohSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Cohort, "id">) }))
      : DEFAULT_COHORTS;

  return { config, faculties, departments, cohorts };
}

export async function verifyRepFromRequest(req: Request): Promise<{
  rep: RepProfile;
  db: Firestore;
  auth: Auth;
}> {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (!token) {
    throw new RepAuthError("Missing Authorization Bearer token", 401);
  }

  const { auth, db } = getFirebaseAdmin();
  const decoded = await auth.verifyIdToken(token);
  const uid = decoded.uid;
  const email = (decoded.email || "").toLowerCase();
  const emailIsSuperAdmin = isSuperAdminEmail(email);

  const repRef = db.collection("reps").doc(uid);
  const repSnap = await repRef.get();

  if (repSnap.exists) {
    const data = repSnap.data() as Omit<RepProfile, "uid">;
    if (!data.active && !emailIsSuperAdmin) {
      throw new RepAuthError("Your Course Rep access has been deactivated.", 403);
    }

    const effectiveSuperAdmin = Boolean(data.isSuperAdmin || emailIsSuperAdmin);
    if (effectiveSuperAdmin && !data.isSuperAdmin) {
      await repRef.set({ isSuperAdmin: true }, { merge: true }).catch(() => undefined);
    }

    return {
      rep: {
        uid,
        ...data,
        cohortId: data.cohortId || DEFAULT_COHORT_ID,
        facultyId: data.facultyId || DEFAULT_FACULTY_ID,
        departmentCode: data.departmentCode || "CSC",
        cohortLabel: data.cohortLabel || "CSC 100L",
        isSuperAdmin: effectiveSuperAdmin,
      },
      db,
      auth,
    };
  }

  // Bootstrap Lead Class Rep / Super Admin on first login if email matches env
  if (emailIsSuperAdmin) {
    const profile: Omit<RepProfile, "uid"> = {
      name: decoded.name || email.split("@")[0] || "Class Rep",
      email,
      role: "lead_rep",
      cohortId: DEFAULT_COHORT_ID,
      facultyId: DEFAULT_FACULTY_ID,
      departmentCode: "CSC",
      cohortLabel: "CSC 100L",
      isSuperAdmin: true,
      active: true,
      createdAt: new Date().toISOString(),
    };
    await repRef.set(profile);
    return {
      rep: { uid, ...profile },
      db,
      auth,
    };
  }

  throw new RepAuthError(
    "You are signed in, but not registered as an active Course Rep.",
    403
  );
}

export async function verifySuperAdminFromRequest(req: Request): Promise<{
  rep: RepProfile;
  db: Firestore;
  auth: Auth;
}> {
  const result = await verifyRepFromRequest(req);
  if (!result.rep.isSuperAdmin) {
    throw new RepAuthError("Not found.", 404);
  }
  return result;
}

export class RepAuthError extends Error {
  status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.status = status;
  }
}
