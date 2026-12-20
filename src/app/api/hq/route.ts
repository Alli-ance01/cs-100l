import { NextResponse } from "next/server";
import { z } from "zod";
import {
  loadPlatformRegistry,
  RepAuthError,
  verifySuperAdminFromRequest,
} from "@/lib/firebase-admin";
import {
  DEFAULT_COHORTS,
  DEFAULT_COHORT_ID,
  DEFAULT_CURRICULUM_POOL_ID,
  DEFAULT_DEPARTMENTS,
  DEFAULT_FACULTIES,
  DEFAULT_PLATFORM_CONFIG,
  getEffectiveRepCohortId,
  slugifyPlatformId,
} from "@/lib/platform";
import { DEFAULT_ASSISTANT_PERMISSIONS } from "@/lib/rep-permissions";
import type {
  AlertItem,
  Cohort,
  Department,
  Faculty,
  OpenDeskSubmission,
  PlatformConfig,
  PushSubscriptionRecord,
  RepContact,
  RepProfile,
} from "@/lib/types";

export const maxDuration = 30;

const HqActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_config"),
    multiDepartmentEnabled: z.boolean().optional(),
    brandName: z.string().min(2).max(32).optional(),
    brandTagline: z.string().min(2).max(60).optional(),
    defaultCohortId: z.string().min(1).optional(),
    allowSharedSetupEdits: z.boolean().optional(),
    showRepContacts: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("upsert_faculty"),
    id: z.string().min(1).optional(),
    name: z.string().min(2).max(80),
    shortName: z.string().min(2).max(32),
    enabled: z.boolean(),
    order: z.number().int().min(1).max(999).optional(),
  }),
  z.object({
    action: z.literal("upsert_department"),
    id: z.string().min(1).optional(),
    facultyId: z.string().min(1),
    name: z.string().min(2).max(80),
    code: z.string().min(2).max(12),
    enabled: z.boolean(),
    order: z.number().int().min(1).max(999).optional(),
    autoCreate100LCohort: z.boolean().optional(),
    curriculumPoolId: z.string().max(40).nullable().optional(),
  }),
  z.object({
    action: z.literal("upsert_cohort"),
    id: z.string().min(1).optional(),
    facultyId: z.string().min(1),
    departmentId: z.string().min(1),
    level: z.number().int().min(100).max(900),
    label: z.string().min(2).max(80).optional(),
    shortLabel: z.string().min(2).max(24).optional(),
    curriculumPoolId: z.string().max(40).nullable().optional(),
    enabled: z.boolean(),
  }),
  z.object({
    action: z.literal("assign_rep"),
    email: z.string().email(),
    name: z.string().min(2).max(80),
    role: z.enum(["lead_rep", "assistant_rep"]),
    cohortId: z.string().min(1),
    isFacultyAssistant: z.boolean().optional(),
    password: z.string().min(6).max(128).optional(),
    title: z.string().max(60).optional(),
  }),
  z.object({
    action: z.literal("update_rep"),
    uid: z.string().min(1),
    active: z.boolean().optional(),
    role: z.enum(["lead_rep", "assistant_rep"]).optional(),
    isFacultyAssistant: z.boolean().optional(),
    cohortId: z.string().min(1).optional(),
    newPassword: z.string().min(6).max(128).optional(),
  }),
  z.object({
    action: z.literal("delete_rep"),
    uid: z.string().min(1),
  }),
  z.object({
    action: z.literal("upsert_rep_contact"),
    id: z.string().min(1).optional(),
    cohortId: z.string().min(1),
    name: z.string().min(2).max(80),
    roleTitle: z.string().min(2).max(60),
    phone: z.string().max(30).optional(),
    email: z.union([z.string().email(), z.literal("")]).optional(),
    note: z.string().max(140).optional(),
    enabled: z.boolean(),
    order: z.number().int().min(1).max(999).optional(),
  }),
  z.object({
    action: z.literal("delete_rep_contact"),
    id: z.string().min(1),
  }),
]);

async function ensureSeededRegistry(db: FirebaseFirestore.Firestore) {
  const [cfgSnap, facSnap] = await Promise.all([
    db.collection("platformConfig").doc("main").get(),
    db.collection("faculties").limit(1).get(),
  ]);

  if (cfgSnap.exists && !facSnap.empty) return;

  const nowISO = new Date().toISOString();
  const batch = db.batch();

  if (!cfgSnap.exists) {
    batch.set(db.collection("platformConfig").doc("main"), {
      ...DEFAULT_PLATFORM_CONFIG,
      updatedAt: nowISO,
    });
  }

  if (facSnap.empty) {
    DEFAULT_FACULTIES.forEach((f) => {
      batch.set(db.collection("faculties").doc(f.id), { ...f, createdAt: nowISO });
    });
    DEFAULT_DEPARTMENTS.forEach((d) => {
      batch.set(db.collection("departments").doc(d.id), { ...d, createdAt: nowISO });
    });
    DEFAULT_COHORTS.forEach((c) => {
      batch.set(db.collection("cohorts").doc(c.id), { ...c, createdAt: nowISO });
    });
  }

  await batch.commit();
}

export async function GET(req: Request) {
  try {
    const { rep, db } = await verifySuperAdminFromRequest(req);
    await ensureSeededRegistry(db);

    const [
      registry,
      repsSnap,
      subsSnap,
      deskSnap,
      coursesSnap,
      telemetrySnap,
      contactsSnap,
      alertsSnap,
    ] = await Promise.all([
      loadPlatformRegistry(db),
      db.collection("reps").orderBy("createdAt", "asc").get(),
      db.collection("pushSubscriptions").get(),
      db.collection("openDeskSubmissions").get(),
      db.collection("courses").get(),
      db.collection("deviceTelemetry").orderBy("lastSeenAt", "desc").limit(300).get(),
      db.collection("repContacts").get(),
      db.collection("alerts").orderBy("createdAt", "desc").limit(40).get(),
    ]);

    const hqNotices: AlertItem[] = alertsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AlertItem, "id">) }))
      .filter((a) => a.type === "general" || a.scope === "faculty");

    const repContacts: RepContact[] = contactsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<RepContact, "id">) }))
      .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

    const reps: RepProfile[] = repsSnap.docs.map((d) => ({
      uid: d.id,
      ...(d.data() as Omit<RepProfile, "uid">),
    }));

    const subscribersByCohort: Record<string, number> = {};
    subsSnap.docs.forEach((docSnap) => {
      const sub = docSnap.data() as PushSubscriptionRecord;
      const cid = sub.cohortId || DEFAULT_COHORT_ID;
      subscribersByCohort[cid] = (subscribersByCohort[cid] || 0) + 1;
    });

    const openDeskPendingByCohort: Record<string, number> = {};
    deskSnap.docs.forEach((docSnap) => {
      const item = docSnap.data() as OpenDeskSubmission;
      if (item.status === "new" || item.status === "in_review") {
        const cid = item.cohortId || DEFAULT_COHORT_ID;
        openDeskPendingByCohort[cid] = (openDeskPendingByCohort[cid] || 0) + 1;
      }
    });

    const nowMs = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const byOs: Record<string, number> = {};
    const byDeviceType: Record<string, number> = { mobile: 0, tablet: 0, desktop: 0 };
    let activeLast24h = 0;
    let installedCount = 0;
    let pushEnabledTelemetryCount = 0;

    const cohortLabelMap = new Map(
      registry.cohorts.map((c) => [c.id, c.shortLabel])
    );

    const recentDevices = telemetrySnap.docs.map((docSnap) => {
      const data = docSnap.data() as {
        deviceId?: string;
        deviceName?: string;
        deviceType?: string;
        os?: string;
        browser?: string;
        installed?: boolean;
        pushEnabled?: boolean;
        cohortId?: string;
        visits?: number;
        firstSeenAt?: string;
        lastSeenAt?: string;
      };
      const os = data.os || "Other";
      byOs[os] = (byOs[os] || 0) + 1;
      const dtype = data.deviceType || "mobile";
      byDeviceType[dtype] = (byDeviceType[dtype] || 0) + 1;
      if (data.installed) installedCount += 1;
      if (data.pushEnabled) pushEnabledTelemetryCount += 1;
      if (data.lastSeenAt && nowMs - new Date(data.lastSeenAt).getTime() <= dayMs) {
        activeLast24h += 1;
      }

      const cid = data.cohortId || DEFAULT_COHORT_ID;
      return {
        deviceId: docSnap.id,
        deviceName: data.deviceName || "Unknown Device",
        deviceType: dtype,
        os,
        browser: data.browser || "Browser",
        installed: Boolean(data.installed),
        pushEnabled: Boolean(data.pushEnabled),
        cohortId: cid,
        cohortLabel: cohortLabelMap.get(cid) || cid,
        visits: typeof data.visits === "number" ? data.visits : 1,
        firstSeenAt: data.firstSeenAt || data.lastSeenAt || "",
        lastSeenAt: data.lastSeenAt || "",
      };
    });

    return NextResponse.json({
      currentRep: rep,
      ...registry,
      reps,
      repContacts,
      hqNotices,
      stats: {
        totalSubscribers: subsSnap.size,
        totalCourses: coursesSnap.size,
        subscribersByCohort,
        openDeskPendingByCohort,
      },
      analytics: {
        uniqueDevices: telemetrySnap.size,
        activeLast24h,
        installedCount,
        pushSubscribedCount: subsSnap.size,
        pushEnabledDevices: pushEnabledTelemetryCount,
        byOs,
        byDeviceType,
        recentDevices: recentDevices.slice(0, 100),
      },
    });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("GET /api/hq error:", err);
    return NextResponse.json({ error: "Failed to load HQ console." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { rep, db, auth } = await verifySuperAdminFromRequest(req);
    await ensureSeededRegistry(db);

    const body = await req.json();
    const parsed = HqActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid HQ action payload.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const nowISO = new Date().toISOString();

    if (d.action === "update_config") {
      const updates: Partial<PlatformConfig> = { updatedAt: nowISO };
      if (typeof d.multiDepartmentEnabled === "boolean") {
        updates.multiDepartmentEnabled = d.multiDepartmentEnabled;
      }
      if (d.brandName !== undefined) updates.brandName = d.brandName.trim();
      if (d.brandTagline !== undefined) updates.brandTagline = d.brandTagline.trim();
      if (d.defaultCohortId !== undefined) updates.defaultCohortId = d.defaultCohortId.trim();
      if (typeof d.allowSharedSetupEdits === "boolean") {
        updates.allowSharedSetupEdits = d.allowSharedSetupEdits;
      }
      if (typeof d.showRepContacts === "boolean") {
        updates.showRepContacts = d.showRepContacts;
      }

      await db.collection("platformConfig").doc("main").set(updates, { merge: true });

      // When enabling Multi-Department Mode, ensure any already-enabled single-level department
      // also has its sole cohort enabled so it immediately goes live.
      if (d.multiDepartmentEnabled === true) {
        const [deptsSnap, cohsSnap] = await Promise.all([
          db.collection("departments").get(),
          db.collection("cohorts").get(),
        ]);
        const enabledDeptIds = new Set(
          deptsSnap.docs.filter((docSnap) => docSnap.data().enabled).map((docSnap) => docSnap.id)
        );
        const cohortsByDept = new Map<string, FirebaseFirestore.QueryDocumentSnapshot[]>();
        cohsSnap.docs.forEach((cDoc) => {
          const depId = cDoc.data().departmentId as string;
          const list = cohortsByDept.get(depId) || [];
          list.push(cDoc);
          cohortsByDept.set(depId, list);
        });
        const syncBatch = db.batch();
        let syncCount = 0;
        cohortsByDept.forEach((docs, depId) => {
          if (enabledDeptIds.has(depId) && docs.length === 1 && !docs[0]!.data().enabled) {
            syncBatch.set(docs[0]!.ref, { enabled: true }, { merge: true });
            syncCount += 1;
          }
        });
        if (syncCount > 0) await syncBatch.commit();
      }

      return NextResponse.json({ ok: true });
    }

    if (d.action === "upsert_faculty") {
      const id = d.id ? slugifyPlatformId(d.id) : slugifyPlatformId(d.shortName || d.name);
      if (!id) {
        return NextResponse.json({ error: "Invalid faculty name." }, { status: 400 });
      }
      const existingSnap = await db.collection("faculties").doc(id).get();
      const faculty: Omit<Faculty, "id"> = {
        name: d.name.trim(),
        shortName: d.shortName.trim(),
        enabled: d.enabled,
        order: d.order ?? (existingSnap.exists ? (existingSnap.data()?.order ?? 10) : 10),
        createdAt: existingSnap.exists
          ? (existingSnap.data()?.createdAt as string) || nowISO
          : nowISO,
      };
      await db.collection("faculties").doc(id).set(faculty, { merge: true });
      return NextResponse.json({ ok: true, faculty: { id, ...faculty } });
    }

    if (d.action === "upsert_department") {
      const code = d.code.trim().toUpperCase();
      const id = d.id ? slugifyPlatformId(d.id) : slugifyPlatformId(code || d.name);
      if (!id) {
        return NextResponse.json({ error: "Invalid department code." }, { status: 400 });
      }
      const existingSnap = await db.collection("departments").doc(id).get();
      const dept: Omit<Department, "id"> = {
        facultyId: d.facultyId,
        name: d.name.trim(),
        code,
        enabled: d.enabled,
        order: d.order ?? (existingSnap.exists ? (existingSnap.data()?.order ?? 10) : 10),
        createdAt: existingSnap.exists
          ? (existingSnap.data()?.createdAt as string) || nowISO
          : nowISO,
      };
      await db.collection("departments").doc(id).set(dept, { merge: true });

      // Keep 100L cohort in sync when toggling a department from HQ, or auto-create if requested
      const cohortId = `${d.facultyId}-${id}-100`;
      const cohortRef = db.collection("cohorts").doc(cohortId);
      const cohortSnap = await cohortRef.get();
      if (!cohortSnap.exists && d.autoCreate100LCohort) {
        const defaultPool =
          d.curriculumPoolId !== undefined
            ? d.curriculumPoolId
            : d.facultyId === "computing"
            ? DEFAULT_CURRICULUM_POOL_ID
            : `${d.facultyId}-100`;
        const cohortData: Omit<Cohort, "id"> = {
          facultyId: d.facultyId,
          departmentId: id,
          level: 100,
          label: `${dept.name} · 100L`,
          shortLabel: `${code} 100L`,
          curriculumPoolId: defaultPool || null,
          enabled: d.enabled,
          createdAt: nowISO,
        };
        await cohortRef.set(cohortData);
      } else if (cohortSnap.exists && d.id) {
        // When toggling department ON/OFF directly, mirror onto its 100L cohort if it's the only level
        const deptCohortsSnap = await db
          .collection("cohorts")
          .where("departmentId", "==", id)
          .get();
        if (deptCohortsSnap.size === 1) {
          await deptCohortsSnap.docs[0]!.ref.set({ enabled: d.enabled }, { merge: true });
        }
      }

      return NextResponse.json({ ok: true, department: { id, ...dept } });
    }

    if (d.action === "upsert_cohort") {
      const deptSnap = await db.collection("departments").doc(d.departmentId).get();
      const dept = deptSnap.exists ? (deptSnap.data() as Department) : null;
      const code = dept?.code || d.departmentId.toUpperCase();
      const deptName = dept?.name || code;
      const id =
        d.id ? slugifyPlatformId(d.id) : `${d.facultyId}-${d.departmentId}-${d.level}`;
      const existingSnap = await db.collection("cohorts").doc(id).get();

      const cohort: Omit<Cohort, "id"> = {
        facultyId: d.facultyId,
        departmentId: d.departmentId,
        level: d.level,
        label: d.label?.trim() || `${deptName} · ${d.level}L`,
        shortLabel: d.shortLabel?.trim() || `${code} ${d.level}L`,
        curriculumPoolId:
          d.curriculumPoolId !== undefined
            ? d.curriculumPoolId?.trim() || null
            : existingSnap.exists
            ? (existingSnap.data()?.curriculumPoolId ?? null)
            : null,
        enabled: d.enabled,
        createdAt: existingSnap.exists
          ? (existingSnap.data()?.createdAt as string) || nowISO
          : nowISO,
      };
      await db.collection("cohorts").doc(id).set(cohort, { merge: true });
      return NextResponse.json({ ok: true, cohort: { id, ...cohort } });
    }

    if (d.action === "assign_rep") {
      const { cohorts, departments } = await loadPlatformRegistry(db);
      const cohort = cohorts.find((c) => c.id === d.cohortId);
      if (!cohort) {
        return NextResponse.json({ error: "Selected department cohort not found." }, { status: 404 });
      }
      const dept = departments.find((item) => item.id === cohort.departmentId);

      const email = d.email.trim().toLowerCase();
      const name = d.name.trim();

      let userRecord;
      try {
        userRecord = await auth.getUserByEmail(email);
        if (d.password) {
          await auth.updateUser(userRecord.uid, { displayName: name, password: d.password });
        }
      } catch {
        if (!d.password) {
          return NextResponse.json(
            {
              error:
                "No Firebase Auth account exists for this email yet. Provide an initial password (min 6 chars).",
            },
            { status: 400 }
          );
        }
        userRecord = await auth.createUser({
          email,
          password: d.password,
          displayName: name,
        });
      }

      const existingRepSnap = await db.collection("reps").doc(userRecord.uid).get();
      const existingSuper = existingRepSnap.exists && Boolean(existingRepSnap.data()?.isSuperAdmin);
      const isFacultyAssistant = Boolean(d.isFacultyAssistant);

      const repData: Omit<RepProfile, "uid"> = {
        name,
        email,
        role: d.role,
        title:
          d.title?.trim() ||
          (isFacultyAssistant
            ? "Assistant Faculty Rep"
            : d.role === "lead_rep"
            ? `${cohort.shortLabel} Course Rep`
            : `${cohort.shortLabel} Assistant Rep`),
        cohortId: cohort.id,
        facultyId: cohort.facultyId,
        departmentCode: dept?.code || cohort.departmentId.toUpperCase(),
        cohortLabel: cohort.shortLabel,
        ...(existingSuper ? { isSuperAdmin: true } : {}),
        isFacultyAssistant,
        ...(d.role === "assistant_rep"
          ? {
              permissions: isFacultyAssistant
                ? {
                    ...DEFAULT_ASSISTANT_PERMISSIONS,
                    canSendPush: true,
                    canDeleteContent: true,
                  }
                : DEFAULT_ASSISTANT_PERMISSIONS,
            }
          : {}),
        active: true,
        createdAt: existingRepSnap.exists
          ? (existingRepSnap.data()?.createdAt as string) || nowISO
          : nowISO,
        updatedAt: nowISO,
      };

      await db.collection("reps").doc(userRecord.uid).set(repData, { merge: true });
      return NextResponse.json({ ok: true, rep: { uid: userRecord.uid, ...repData } });
    }

    if (d.action === "update_rep") {
      if (d.uid === rep.uid && d.active === false) {
        return NextResponse.json(
          { error: "You cannot deactivate your own Super Admin account." },
          { status: 400 }
        );
      }

      const targetRef = db.collection("reps").doc(d.uid);
      const targetSnap = await targetRef.get();
      if (!targetSnap.exists) {
        return NextResponse.json({ error: "Rep not found." }, { status: 404 });
      }

      const updates: Record<string, unknown> = { updatedAt: nowISO };
      if (typeof d.active === "boolean") {
        updates.active = d.active;
        if (!d.active) {
          await auth.revokeRefreshTokens(d.uid).catch(() => undefined);
        }
      }
      if (d.role) updates.role = d.role;
      if (typeof d.isFacultyAssistant === "boolean") {
        updates.isFacultyAssistant = d.isFacultyAssistant;
        if (d.isFacultyAssistant) {
          const existingPerms =
            (targetSnap.data()?.permissions as Record<string, boolean> | undefined) ||
            DEFAULT_ASSISTANT_PERMISSIONS;
          updates.permissions = {
            ...existingPerms,
            canSendPush: true,
            canDeleteContent: true,
          };
        }
      }
      if (d.cohortId) {
        const { cohorts, departments } = await loadPlatformRegistry(db);
        const cohort = cohorts.find((c) => c.id === d.cohortId);
        if (!cohort) {
          return NextResponse.json({ error: "Cohort not found." }, { status: 404 });
        }
        const dept = departments.find((item) => item.id === cohort.departmentId);
        updates.cohortId = cohort.id;
        updates.facultyId = cohort.facultyId;
        updates.departmentCode = dept?.code || cohort.departmentId.toUpperCase();
        updates.cohortLabel = cohort.shortLabel;
      }
      if (d.newPassword) {
        await auth.updateUser(d.uid, { password: d.newPassword });
        await auth.revokeRefreshTokens(d.uid).catch(() => undefined);
      }

      await targetRef.update(updates);
      return NextResponse.json({ ok: true });
    }

    if (d.action === "delete_rep") {
      if (d.uid === rep.uid) {
        return NextResponse.json(
          { error: "You cannot delete your own Super Admin account." },
          { status: 400 }
        );
      }
      const targetRef = db.collection("reps").doc(d.uid);
      const snap = await targetRef.get();
      if (!snap.exists) {
        return NextResponse.json({ error: "Rep not found." }, { status: 404 });
      }
      if (snap.data()?.isSuperAdmin) {
        return NextResponse.json({ error: "Cannot delete a Super Admin." }, { status: 400 });
      }
      await targetRef.delete();
      await auth.revokeRefreshTokens(d.uid).catch(() => undefined);
      return NextResponse.json({ ok: true, deletedCohortId: getEffectiveRepCohortId(snap.data() as RepProfile) });
    }

    if (d.action === "upsert_rep_contact") {
      const contactRef = d.id
        ? db.collection("repContacts").doc(d.id)
        : db.collection("repContacts").doc();
      const existingSnap = d.id ? await contactRef.get() : null;
      const contact: Omit<RepContact, "id"> = {
        cohortId: d.cohortId,
        name: d.name.trim(),
        roleTitle: d.roleTitle.trim(),
        ...(d.phone?.trim() ? { phone: d.phone.trim() } : {}),
        ...(d.email?.trim() ? { email: d.email.trim().toLowerCase() } : {}),
        ...(d.note?.trim() ? { note: d.note.trim() } : {}),
        enabled: d.enabled,
        order:
          d.order ??
          (existingSnap?.exists ? (existingSnap.data()?.order as number) ?? 10 : 10),
        createdAt: existingSnap?.exists
          ? (existingSnap.data()?.createdAt as string) || nowISO
          : nowISO,
      };
      await contactRef.set(contact);
      return NextResponse.json({ ok: true, contact: { id: contactRef.id, ...contact } });
    }

    if (d.action === "delete_rep_contact") {
      await db.collection("repContacts").doc(d.id).delete();
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/hq error:", err);
    return NextResponse.json({ error: "Failed to process HQ action." }, { status: 500 });
  }
}
