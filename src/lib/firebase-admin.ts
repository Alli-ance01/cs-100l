import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, initializeFirestore, type Firestore } from "firebase-admin/firestore";
import type { RepProfile } from "./types";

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

  const repRef = db.collection("reps").doc(uid);
  const repSnap = await repRef.get();

  if (repSnap.exists) {
    const data = repSnap.data() as Omit<RepProfile, "uid">;
    if (!data.active) {
      throw new RepAuthError("Your Course Rep access has been deactivated.", 403);
    }
    return {
      rep: { uid, ...data },
      db,
      auth,
    };
  }

  // Bootstrap Lead Class Rep on first login if email matches BOOTSTRAP_LEAD_REP_EMAIL
  const bootstrapEmail = (process.env.BOOTSTRAP_LEAD_REP_EMAIL || "").trim().toLowerCase();
  if (bootstrapEmail && email && email === bootstrapEmail) {
    const profile: Omit<RepProfile, "uid"> = {
      name: decoded.name || email.split("@")[0] || "Class Rep",
      email,
      role: "lead_rep",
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

export class RepAuthError extends Error {
  status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.status = status;
  }
}
