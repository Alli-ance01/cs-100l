import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getFirebaseAdmin,
  isFirebaseAdminConfigured,
  loadPlatformRegistry,
  RepAuthError,
  verifyRepFromRequest,
} from "@/lib/firebase-admin";
import {
  DEFAULT_COHORT_ID,
  doesOpenDeskBelongToCohort,
  getEffectiveRepCohortId,
  getRepCohortBadge,
} from "@/lib/platform";
import { filterMatchingSubscriptions } from "@/lib/push-filter";
import { resolveRepPermissions } from "@/lib/rep-permissions";
import { getLagosTodayISO } from "@/lib/time";
import type {
  AlertItem,
  OpenDeskPublicItem,
  OpenDeskSubmission,
  PushSubscriptionRecord,
} from "@/lib/types";
import { configureVapid, sendHighUrgencyPush } from "@/lib/web-push-server";

export const maxDuration = 30;

const SubmitOpenDeskSchema = z.object({
  cohortId: z.string().min(1).max(60).optional(),
  category: z.enum(["academics", "lms_portal", "welfare", "suggestion", "urgent"]),
  subject: z.string().min(3).max(120),
  message: z.string().min(8).max(1500),
  isAnonymous: z.boolean().default(true),
  senderName: z.string().max(80).optional(),
});

const ModerateOpenDeskSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["new", "in_review", "replied", "resolved"]).optional(),
  repReply: z.string().max(1500).optional(),
  isPublic: z.boolean().optional(),
  broadcastPush: z.boolean().optional(),
});

const DeleteOpenDeskSchema = z.object({
  id: z.string().min(1),
});

function generateTrackingCode(): string {
  const num = crypto.randomInt(1000, 9999);
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const letter = chars[crypto.randomInt(0, chars.length)];
  return `OD-${letter}${num}`;
}

/**
 * Public student submission -> strictly saved in private `openDeskSubmissions`.
 */
export async function POST(req: Request) {
  try {
    if (!isFirebaseAdminConfigured()) {
      return NextResponse.json({ error: "Server not configured." }, { status: 503 });
    }

    const body = await req.json();
    const parsed = SubmitOpenDeskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a clear subject (3+ chars) and message (8+ chars)." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const { db } = getFirebaseAdmin();
    const trackingCode = generateTrackingCode();
    const nowISO = new Date().toISOString();

    const submissionData: Omit<OpenDeskSubmission, "id"> = {
      cohortId: d.cohortId || DEFAULT_COHORT_ID,
      trackingCode,
      category: d.category,
      subject: d.subject.trim(),
      message: d.message.trim(),
      isAnonymous: d.isAnonymous,
      ...(!d.isAnonymous && d.senderName?.trim()
        ? { senderName: d.senderName.trim() }
        : {}),
      status: "new",
      isPublic: false,
      upvotes: 0,
      createdAt: nowISO,
    };

    const ref = await db.collection("openDeskSubmissions").add(submissionData);

    return NextResponse.json({
      ok: true,
      submission: {
        id: ref.id,
        trackingCode,
        category: submissionData.category,
        subject: submissionData.subject,
        message: submissionData.message,
        status: submissionData.status,
        isPublic: false,
        createdAt: nowISO,
      },
    });
  } catch (err) {
    console.error("POST /api/opendesk error:", err);
    return NextResponse.json({ error: "Failed to send submission." }, { status: 500 });
  }
}

/**
 * Active Rep Inbox: returns all private + published OpenDesk submissions.
 */
export async function GET(req: Request) {
  try {
    const { rep, db } = await verifyRepFromRequest(req);
    if (!resolveRepPermissions(rep).canManageOpenDesk) {
      return NextResponse.json({ error: "Access unavailable." }, { status: 403 });
    }
    const reqUrl = new URL(req.url);
    const requestedCohortId = reqUrl.searchParams.get("cohortId")?.trim();
    const activeCohortId =
      rep.isSuperAdmin && requestedCohortId
        ? requestedCohortId
        : getEffectiveRepCohortId(rep);

    const snap = await db
      .collection("openDeskSubmissions")
      .orderBy("createdAt", "desc")
      .limit(150)
      .get();

    const submissions: OpenDeskSubmission[] = snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OpenDeskSubmission, "id">),
      }))
      .filter((item) => doesOpenDeskBelongToCohort(item, activeCohortId));

    return NextResponse.json({ submissions, activeCohortId });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("GET /api/opendesk error:", err);
    return NextResponse.json({ error: "Failed to load OpenDesk inbox." }, { status: 500 });
  }
}

/**
 * Active Rep Moderation & Reply: reply privately, update status, or publish anonymized Q&A to Public Board.
 */
export async function PATCH(req: Request) {
  try {
    const { rep, db } = await verifyRepFromRequest(req);
    if (!resolveRepPermissions(rep).canManageOpenDesk) {
      return NextResponse.json({ error: "Access unavailable." }, { status: 403 });
    }
    const body = await req.json();
    const parsed = ModerateOpenDeskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid moderation payload." }, { status: 400 });
    }

    const d = parsed.data;
    const subRef = db.collection("openDeskSubmissions").doc(d.id);
    const subSnap = await subRef.get();
    if (!subSnap.exists) {
      return NextResponse.json({ error: "Submission not found." }, { status: 404 });
    }

    const current = subSnap.data() as Omit<OpenDeskSubmission, "id">;
    const itemCohortId = current.cohortId || DEFAULT_COHORT_ID;
    if (!rep.isSuperAdmin && itemCohortId !== getEffectiveRepCohortId(rep)) {
      return NextResponse.json(
        { error: "This OpenDesk submission belongs to another department." },
        { status: 403 }
      );
    }

    const nowISO = new Date().toISOString();
    const repReply = d.repReply !== undefined ? d.repReply.trim() : current.repReply;
    const nextStatus =
      d.status || (repReply && current.status === "new" ? "replied" : current.status);
    const nextIsPublic = d.isPublic !== undefined ? d.isPublic : current.isPublic;

    const updates: Record<string, unknown> = {
      status: nextStatus,
      isPublic: nextIsPublic,
    };

    if (d.repReply !== undefined) {
      updates.repReply = repReply;
      updates.repliedByName = rep.name;
      updates.repliedAt = nowISO;
    }

    // Sync sanitized public board copy (NEVER include senderName or trackingCode)
    let publicDocId = current.publicDocId || d.id;
    const publicRef = db.collection("openDeskPublic").doc(publicDocId);

    if (nextIsPublic) {
      const publicData: Omit<OpenDeskPublicItem, "id"> = {
        cohortId: itemCohortId,
        submissionId: d.id,
        category: current.category,
        subject: current.subject,
        message: current.message,
        status: nextStatus,
        ...(repReply ? { repReply } : {}),
        ...(d.repReply !== undefined
          ? { repliedByName: rep.name, repliedAt: nowISO }
          : current.repliedByName
          ? { repliedByName: current.repliedByName, repliedAt: current.repliedAt }
          : {}),
        upvotes: current.upvotes || 0,
        createdAt: current.createdAt,
      };
      await publicRef.set(publicData, { merge: true });
      updates.publicDocId = publicDocId;
    } else if (current.publicDocId) {
      await db.collection("openDeskPublic").doc(current.publicDocId).delete();
      publicDocId = "";
      updates.publicDocId = null;
    }

    await subRef.update(updates);

    let pushSentCount = 0;
    let pushWarning = "";
    let whatsappText = "";

    if (nextIsPublic && d.broadcastPush && resolveRepPermissions(rep).canSendPush) {
      const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim();
      const headline = `OpenDesk Answered: ${current.subject}`;
      const details = repReply
        ? `Rep Response (${rep.name}): ${repReply}`
        : current.message;

      whatsappText = [
        `💬 *OPENDESK UPDATE*`,
        `Q: *${current.subject}*`,
        ...(repReply ? [`Rep Reply (${rep.name}): ${repReply}`] : []),
        ...(appUrl ? [`OpenDesk Board: ${appUrl}/opendesk`] : []),
      ].join("\n");

      const { cohorts } = await loadPlatformRegistry(db);
      const targetCohortObj = cohorts.find((c) => c.id === itemCohortId);
      const repCohortBadge = getRepCohortBadge(rep, cohorts);

      const vapid = configureVapid();
      if (!vapid.ok) {
        pushWarning = vapid.reason;
      } else {
        const subsSnap = await db.collection("pushSubscriptions").get();
        const allSubs = subsSnap.docs.map((docSnap) => docSnap.data() as PushSubscriptionRecord);
        const targets = filterMatchingSubscriptions(allSubs, {
          scope: "cohort",
          cohortId: itemCohortId,
        });
        const staleIds: string[] = [];

        await Promise.all(
          targets.map(async (sub) => {
            const res = await sendHighUrgencyPush(
              { endpoint: sub.endpoint, keys: sub.keys },
              {
                title: headline,
                body: details.slice(0, 140),
                url: "/opendesk",
                tag: `cs100l-opendesk-${d.id}`,
                urgent: false,
              }
            );
            if (res.ok) pushSentCount += 1;
            else if (res.statusCode === 404 || res.statusCode === 410) staleIds.push(sub.id);
          })
        );

        if (staleIds.length > 0) {
          const batch = db.batch();
          staleIds.forEach((id) => batch.delete(db.collection("pushSubscriptions").doc(id)));
          await batch.commit();
        }
      }

      const alertData: Omit<AlertItem, "id"> = {
        date: getLagosTodayISO(),
        scope: "cohort",
        cohortId: itemCohortId,
        ...(targetCohortObj ? { facultyId: targetCohortObj.facultyId } : {}),
        courseCode: "OpenDesk",
        type: "opendesk",
        headline,
        details,
        whatsappText,
        createdByUid: rep.uid,
        createdByName: rep.name,
        createdByRole: rep.role,
        createdByCohortLabel: repCohortBadge,
        createdAt: nowISO,
        pushSentCount,
      };
      await db.collection("alerts").add(alertData);
    }

    return NextResponse.json({
      ok: true,
      pushSentCount,
      pushWarning: pushWarning || undefined,
      whatsappText: whatsappText || undefined,
    });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("PATCH /api/opendesk error:", err);
    return NextResponse.json({ error: "Failed to update submission." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { rep, db } = await verifyRepFromRequest(req);
    const perms = resolveRepPermissions(rep);
    if (!perms.canManageOpenDesk || !perms.canDeleteContent) {
      return NextResponse.json({ error: "Unable to delete this submission." }, { status: 403 });
    }
    const body = await req.json();
    const parsed = DeleteOpenDeskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid id." }, { status: 400 });
    }

    const subRef = db.collection("openDeskSubmissions").doc(parsed.data.id);
    const snap = await subRef.get();
    if (snap.exists) {
      const data = snap.data() as Omit<OpenDeskSubmission, "id">;
      if (
        !rep.isSuperAdmin &&
        (data.cohortId || DEFAULT_COHORT_ID) !== getEffectiveRepCohortId(rep)
      ) {
        return NextResponse.json(
          { error: "This OpenDesk submission belongs to another department." },
          { status: 403 }
        );
      }
      if (data.publicDocId) {
        await db.collection("openDeskPublic").doc(data.publicDocId).delete();
      }
      await subRef.delete();
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to delete submission." }, { status: 500 });
  }
}
