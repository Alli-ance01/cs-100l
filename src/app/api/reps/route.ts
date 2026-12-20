import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  loadPlatformRegistry,
  RepAuthError,
  verifyRepFromRequest,
} from "@/lib/firebase-admin";
import {
  DEFAULT_COHORT_ID,
  DEFAULT_FACULTY_ID,
  doesAlertBelongToCohort,
  doesOpenDeskBelongToCohort,
  getEffectiveRepCohortId,
  getRepCohortBadge,
} from "@/lib/platform";
import {
  DEFAULT_ASSISTANT_PERMISSIONS,
  resolveRepPermissions,
} from "@/lib/rep-permissions";
import type {
  AlertItem,
  OpenDeskSubmission,
  PushSubscriptionRecord,
  RepProfile,
} from "@/lib/types";

export const maxDuration = 30;

const PermissionsSchema = z.object({
  canManageSetup: z.boolean().optional(),
  canSendPush: z.boolean().optional(),
  canManageOpenDesk: z.boolean().optional(),
  canDeleteContent: z.boolean().optional(),
});

const CreateRepSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(80),
  password: z.string().min(6).max(128).optional(),
  title: z.string().max(60).optional(),
  phone: z.string().max(30).optional(),
  bio: z.string().max(200).optional(),
  permissions: PermissionsSchema.optional(),
});

const PatchRepSchema = z.object({
  uid: z.string().min(1).optional(),
  name: z.string().min(2).max(80).optional(),
  title: z.string().max(60).optional(),
  phone: z.string().max(30).optional(),
  bio: z.string().max(200).optional(),
  active: z.boolean().optional(),
  permissions: PermissionsSchema.optional(),
  newPassword: z.string().min(6).max(128).optional(),
});

const DeleteRepSchema = z.object({
  uid: z.string().min(1),
});

export async function GET(req: Request) {
  try {
    const { rep, db } = await verifyRepFromRequest(req);
    const isLead = rep.role === "lead_rep" || Boolean(rep.isSuperAdmin);
    const perms = resolveRepPermissions(rep);

    const reqUrl = new URL(req.url);
    const requestedCohortId = reqUrl.searchParams.get("cohortId")?.trim();
    const activeCohortId =
      rep.isSuperAdmin && requestedCohortId
        ? requestedCohortId
        : getEffectiveRepCohortId(rep);

    const [snap, subsSnap, deskSnap, recentAlertsSnap] = await Promise.all([
      db.collection("reps").orderBy("createdAt", "asc").get(),
      db.collection("pushSubscriptions").get(),
      db.collection("openDeskSubmissions").get(),
      db.collection("alerts").orderBy("createdAt", "desc").limit(100).get(),
    ]);

    const allReps: RepProfile[] = snap.docs
      .map((d) => ({
        uid: d.id,
        ...(d.data() as Omit<RepProfile, "uid">),
      }))
      .filter((r) => getEffectiveRepCohortId(r) === activeCohortId);

    // Assistant Reps only receive active teammates without exposing permission metadata
    const visibleReps: RepProfile[] = isLead
      ? allReps
      : allReps
          .filter((r) => r.active)
          .map((r) => ({
            uid: r.uid,
            name: r.name,
            email: r.email,
            role: r.role,
            cohortId: getEffectiveRepCohortId(r),
            ...(r.cohortLabel ? { cohortLabel: r.cohortLabel } : {}),
            ...(r.title ? { title: r.title } : {}),
            ...(r.phone ? { phone: r.phone } : {}),
            ...(r.bio ? { bio: r.bio } : {}),
            active: r.active,
            createdAt: r.createdAt,
          }));

    const subs = subsSnap.docs
      .map((d) => d.data() as PushSubscriptionRecord)
      .filter((sub) => (sub.cohortId || DEFAULT_COHORT_ID) === activeCohortId);
    let allCoursesSubscribers = 0;
    const customCourseSubscribers: Record<string, number> = {};

    subs.forEach((sub) => {
      if (!sub.courseIds || sub.courseIds.length === 0) {
        allCoursesSubscribers += 1;
      } else {
        sub.courseIds.forEach((cid) => {
          customCourseSubscribers[cid] = (customCourseSubscribers[cid] || 0) + 1;
        });
      }
    });

    const deskItems = deskSnap.docs
      .map((d) => d.data() as OpenDeskSubmission)
      .filter((item) => doesOpenDeskBelongToCohort(item, activeCohortId));
    let deskPending = 0;
    let deskReplied = 0;
    let deskPublished = 0;
    deskItems.forEach((item) => {
      if (item.status === "new" || item.status === "in_review") deskPending += 1;
      if (item.repReply) deskReplied += 1;
      if (item.isPublic) deskPublished += 1;
    });

    const totalPushesDelivered = recentAlertsSnap.docs.reduce((sum, docSnap) => {
      const alert = docSnap.data() as AlertItem;
      if (
        !doesAlertBelongToCohort(alert, {
          id: activeCohortId,
          facultyId: rep.facultyId || DEFAULT_FACULTY_ID,
        })
      ) {
        return sum;
      }
      return sum + (typeof alert.pushSentCount === "number" ? alert.pushSentCount : 0);
    }, 0);

    return NextResponse.json({
      currentRep: {
        ...rep,
        permissions: perms,
      },
      activeCohortId,
      reps: visibleReps,
      subscriberCount: subs.length,
      pendingOpenDeskCount: perms.canManageOpenDesk ? deskPending : 0,
      analytics: {
        totalSubscribers: subs.length,
        allCoursesSubscribers,
        customCourseSubscribers,
        openDesk: perms.canManageOpenDesk
          ? {
              total: deskItems.length,
              pending: deskPending,
              replied: deskReplied,
              published: deskPublished,
            }
          : { total: 0, pending: 0, replied: 0, published: 0 },
        totalPushesDelivered,
      },
    });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("GET /api/reps error:", err);
    const message = err instanceof Error ? err.message : "Failed to verify rep.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { rep, db, auth } = await verifyRepFromRequest(req);
    if (rep.role !== "lead_rep") {
      return NextResponse.json(
        { error: "Unable to perform this action." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = CreateRepSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid rep details.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const name = parsed.data.name.trim();
    const title = parsed.data.title?.trim();
    const phone = parsed.data.phone?.trim();
    const bio = parsed.data.bio?.trim();

    let userRecord;
    try {
      userRecord = await auth.getUserByEmail(email);
      if (parsed.data.password) {
        await auth.updateUser(userRecord.uid, {
          displayName: name,
          password: parsed.data.password,
        });
      }
    } catch {
      if (!parsed.data.password) {
        return NextResponse.json(
          {
            error:
              "No Firebase Auth account exists for this email yet. Provide an initial password (min 6 chars) to create it.",
          },
          { status: 400 }
        );
      }
      userRecord = await auth.createUser({
        email,
        password: parsed.data.password,
        displayName: name,
      });
    }

    const { cohorts, departments } = await loadPlatformRegistry(db);
    const repCohortId = getEffectiveRepCohortId(rep);
    const repCohort = cohorts.find((c) => c.id === repCohortId);
    const repDept = departments.find((item) => item.id === repCohort?.departmentId);

    const mergedPermissions = {
      ...DEFAULT_ASSISTANT_PERMISSIONS,
      ...(parsed.data.permissions || {}),
    };

    const newRepData: Omit<RepProfile, "uid"> = {
      name,
      email,
      role: "assistant_rep",
      cohortId: repCohortId,
      facultyId: repCohort?.facultyId || rep.facultyId || "computing",
      departmentCode: repDept?.code || rep.departmentCode || "CSC",
      cohortLabel: getRepCohortBadge(rep, cohorts),
      ...(title ? { title } : { title: "Assistant Course Rep" }),
      ...(phone ? { phone } : {}),
      ...(bio ? { bio } : {}),
      permissions: mergedPermissions,
      active: true,
      createdAt: new Date().toISOString(),
    };

    await db.collection("reps").doc(userRecord.uid).set(newRepData, { merge: true });

    return NextResponse.json({
      ok: true,
      rep: { uid: userRecord.uid, ...newRepData },
    });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/reps error:", err);
    return NextResponse.json({ error: "Failed to add assistant rep." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { rep, db, auth } = await verifyRepFromRequest(req);
    const body = await req.json();
    const parsed = PatchRepSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid profile update.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const targetUid = d.uid || rep.uid;
    const isSelf = targetUid === rep.uid;
    const isLead = rep.role === "lead_rep";

    if (!isSelf && !isLead) {
      return NextResponse.json(
        { error: "Unable to edit another rep profile." },
        { status: 403 }
      );
    }

    if (isSelf && d.active === false) {
      return NextResponse.json(
        { error: "You cannot deactivate your own account." },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };

    if (d.name !== undefined) {
      const cleanName = d.name.trim();
      updates.name = cleanName;
      await auth.updateUser(targetUid, { displayName: cleanName }).catch(() => undefined);
    }

    if (d.title !== undefined) {
      updates.title = d.title.trim() ? d.title.trim() : FieldValue.delete();
    }
    if (d.phone !== undefined) {
      updates.phone = d.phone.trim() ? d.phone.trim() : FieldValue.delete();
    }
    if (d.bio !== undefined) {
      updates.bio = d.bio.trim() ? d.bio.trim() : FieldValue.delete();
    }

    // Lead-only management operations on another Rep
    if (!isSelf && isLead) {
      const targetSnap = await db.collection("reps").doc(targetUid).get();
      if (!targetSnap.exists) {
        return NextResponse.json({ error: "Rep account not found." }, { status: 404 });
      }
      const targetData = targetSnap.data() as Omit<RepProfile, "uid">;
      if (
        !rep.isSuperAdmin &&
        getEffectiveRepCohortId(targetData) !== getEffectiveRepCohortId(rep)
      ) {
        return NextResponse.json(
          { error: "You can only manage reps in your own department." },
          { status: 403 }
        );
      }
      if (targetData.isSuperAdmin && !rep.isSuperAdmin) {
        return NextResponse.json({ error: "Unable to modify this account." }, { status: 403 });
      }
      if (targetData.role === "lead_rep" && d.active === false) {
        return NextResponse.json(
          { error: "Cannot deactivate a Lead Rep account." },
          { status: 400 }
        );
      }

      if (typeof d.active === "boolean") {
        updates.active = d.active;
        if (!d.active) {
          await auth.revokeRefreshTokens(targetUid).catch(() => undefined);
        }
      }

      if (d.permissions !== undefined) {
        updates.permissions = {
          ...DEFAULT_ASSISTANT_PERMISSIONS,
          ...(targetData.permissions || {}),
          ...d.permissions,
        };
      }

      if (d.newPassword) {
        await auth.updateUser(targetUid, { password: d.newPassword });
        await auth.revokeRefreshTokens(targetUid).catch(() => undefined);
      }
    }

    await db.collection("reps").doc(targetUid).update(updates);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("PATCH /api/reps error:", err);
    return NextResponse.json({ error: "Failed to update rep profile." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { rep, db, auth } = await verifyRepFromRequest(req);
    if (rep.role !== "lead_rep") {
      return NextResponse.json(
        { error: "Unable to perform this action." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = DeleteRepSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid rep id." }, { status: 400 });
    }

    if (parsed.data.uid === rep.uid) {
      return NextResponse.json(
        { error: "You cannot remove your own Lead Rep account." },
        { status: 400 }
      );
    }

    const targetRef = db.collection("reps").doc(parsed.data.uid);
    const snap = await targetRef.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Rep not found." }, { status: 404 });
    }

    const targetData = snap.data() as Omit<RepProfile, "uid">;
    if (
      !rep.isSuperAdmin &&
      getEffectiveRepCohortId(targetData) !== getEffectiveRepCohortId(rep)
    ) {
      return NextResponse.json(
        { error: "You can only remove reps in your own department." },
        { status: 403 }
      );
    }
    if (targetData.role === "lead_rep" || targetData.isSuperAdmin) {
      return NextResponse.json(
        { error: "Cannot remove a Lead Rep account." },
        { status: 400 }
      );
    }

    await targetRef.delete();
    await auth.revokeRefreshTokens(parsed.data.uid).catch(() => undefined);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("DELETE /api/reps error:", err);
    return NextResponse.json({ error: "Failed to remove rep." }, { status: 500 });
  }
}
