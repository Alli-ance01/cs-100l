import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  loadPlatformRegistry,
  RepAuthError,
  verifyRepFromRequest,
} from "@/lib/firebase-admin";
import {
  canRepCollaborateOnCourse,
  DEFAULT_FACULTY_ID,
  getEffectiveRepCohortId,
  getRepCohortBadge,
} from "@/lib/platform";
import { filterMatchingSubscriptions } from "@/lib/push-filter";
import { resolveRepPermissions } from "@/lib/rep-permissions";
import { getLagosTodayISO } from "@/lib/time";
import type {
  AlertItem,
  Course,
  CourseResource,
  PushSubscriptionRecord,
  ResourceCategory,
} from "@/lib/types";
import { configureVapid, sendHighUrgencyPush } from "@/lib/web-push-server";

export const maxDuration = 30;

const CategoryEnum = z.enum([
  "lecture_note",
  "textbook",
  "past_questions",
  "lab_manual",
  "video",
  "other",
]);

const CreateResourceSchema = z.object({
  courseId: z.string().min(1),
  targetCohortId: z.string().min(1).max(60).optional(),
  title: z.string().min(2).max(150),
  category: CategoryEnum,
  url: z.string().url(),
  fileSize: z.string().max(40).optional(),
  description: z.string().max(400).optional(),
  pinned: z.boolean().optional(),
  sendPush: z.boolean().default(false),
});

const BulkCreateResourcesSchema = z.object({
  mode: z.literal("bulk"),
  courseId: z.string().min(1),
  targetCohortId: z.string().min(1).max(60).optional(),
  defaultCategory: CategoryEnum,
  items: z
    .array(
      z.object({
        title: z.string().min(2).max(150),
        url: z.string().url(),
        category: CategoryEnum.optional(),
        fileSize: z.string().max(40).optional(),
        description: z.string().max(400).optional(),
      })
    )
    .min(1)
    .max(50),
  sendPush: z.boolean().default(false),
});

const PatchResourceSchema = z.object({
  id: z.string().min(1),
  courseId: z.string().min(1).optional(),
  title: z.string().min(2).max(150).optional(),
  category: CategoryEnum.optional(),
  url: z.string().url().optional(),
  fileSize: z.string().max(40).optional(),
  description: z.string().max(400).optional(),
  pinned: z.boolean().optional(),
});

const DeleteResourceSchema = z.object({
  id: z.string().min(1),
});

const CATEGORY_LABELS: Record<ResourceCategory, string> = {
  lecture_note: "Lecture Notes",
  textbook: "Textbook",
  past_questions: "Past Questions",
  lab_manual: "Lab Manual",
  video: "Video Tutorial",
  other: "Study Material",
};

export async function POST(req: Request) {
  try {
    const { rep, db } = await verifyRepFromRequest(req);
    const body = await req.json();

    // Bulk import path (up to 50 study materials in one atomic batch)
    if (body && body.mode === "bulk") {
      const bulkParsed = BulkCreateResourcesSchema.safeParse(body);
      if (!bulkParsed.success) {
        return NextResponse.json(
          { error: "Check your bulk items — every entry needs a valid title and URL.", issues: bulkParsed.error.issues },
          { status: 400 }
        );
      }

      const d = bulkParsed.data;
      const [{ cohorts }, courseSnap] = await Promise.all([
        loadPlatformRegistry(db),
        db.collection("courses").doc(d.courseId).get(),
      ]);
      const course = courseSnap.exists ? (courseSnap.data() as Course) : null;
      if (course && !canRepCollaborateOnCourse(rep, course, cohorts)) {
        return NextResponse.json(
          { error: "This course does not belong to your department curriculum." },
          { status: 403 }
        );
      }
      const repCohortId = getEffectiveRepCohortId(rep);
      const targetCohortId =
        rep.isSuperAdmin && d.targetCohortId ? d.targetCohortId : repCohortId;
      const targetCohortObj = cohorts.find((c) => c.id === targetCohortId);
      const repCohortBadge = targetCohortObj?.shortLabel || getRepCohortBadge(rep, cohorts);
      const courseCode = course?.code || d.courseId.toUpperCase();
      const nowMs = Date.now();
      const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim();

      const batch = db.batch();
      const createdIds: string[] = [];

      d.items.forEach((item, index) => {
        const docRef = db.collection("resources").doc();
        createdIds.push(docRef.id);
        const createdAt = new Date(nowMs - index * 1000).toISOString();
        const resourceData: Omit<CourseResource, "id"> = {
          courseId: d.courseId,
          courseCode,
          title: item.title.trim(),
          category: item.category || d.defaultCategory,
          url: item.url.trim(),
          ...(item.fileSize?.trim() ? { fileSize: item.fileSize.trim() } : {}),
          ...(item.description?.trim() ? { description: item.description.trim() } : {}),
          uploadedByUid: rep.uid,
          uploadedByName: rep.name,
          uploadedByCohortLabel: repCohortBadge,
          createdAt,
        };
        batch.set(docRef, resourceData);
      });

      await batch.commit();

      const count = d.items.length;
      const headline = `${count} New Study ${count === 1 ? "Material" : "Materials"}: ${courseCode}`;
      const previewTitles = d.items
        .slice(0, 4)
        .map((i) => `• ${i.title.trim()}`)
        .join("\n");
      const details = `${previewTitles}${count > 4 ? `\n+ ${count - 4} more in ${courseCode} Library` : ""}`;

      const whatsappText = [
        `📚 *${count} NEW ${courseCode} STUDY ${count === 1 ? "MATERIAL" : "MATERIALS"}*`,
        previewTitles,
        ...(count > 4 ? [`...and ${count - 4} more files`] : []),
        `Added by: ${rep.name} (${repCohortBadge} Rep)`,
        ...(appUrl ? [`Open Library: ${appUrl}/resources?course=${encodeURIComponent(d.courseId)}`] : []),
      ].join("\n");

      let pushSentCount = 0;
      let pushWarning = "";

      if (d.sendPush && resolveRepPermissions(rep).canSendPush) {
        const vapid = configureVapid();
        if (!vapid.ok) {
          pushWarning = vapid.reason;
        } else {
          const subsSnap = await db.collection("pushSubscriptions").get();
          const allSubs = subsSnap.docs.map((docSnap) => docSnap.data() as PushSubscriptionRecord);
          const targets = filterMatchingSubscriptions(allSubs, {
            scope: "cohort",
            cohortId: targetCohortId,
            courseId: d.courseId,
          });

          if (targets.length === 0) {
            pushWarning = "No subscribed phones matched this course yet.";
          } else {
            const staleIds: string[] = [];
            await Promise.all(
              targets.map(async (sub) => {
                const res = await sendHighUrgencyPush(
                  { endpoint: sub.endpoint, keys: sub.keys },
                  {
                    title: headline,
                    body: d.items
                      .slice(0, 2)
                      .map((i) => i.title.trim())
                      .join(", ")
                      .slice(0, 140),
                    url: `/resources?course=${encodeURIComponent(d.courseId)}`,
                    tag: `csdesk-bulk-res-${nowMs}`,
                    urgent: false,
                  }
                );
                if (res.ok) pushSentCount += 1;
                else if (res.statusCode === 404 || res.statusCode === 410) staleIds.push(sub.id);
              })
            );

            if (staleIds.length > 0) {
              const delBatch = db.batch();
              staleIds.forEach((id) => delBatch.delete(db.collection("pushSubscriptions").doc(id)));
              await delBatch.commit();
            }
          }
        }

        const alertData: Omit<AlertItem, "id"> = {
          date: getLagosTodayISO(),
          scope: "cohort",
          cohortId: targetCohortId,
          facultyId: targetCohortObj?.facultyId || rep.facultyId || DEFAULT_FACULTY_ID,
          courseId: d.courseId,
          courseCode,
          type: "resource",
          headline,
          details,
          ...(appUrl ? { linkUrl: `${appUrl}/resources?course=${encodeURIComponent(d.courseId)}` } : {}),
          linkLabel: `Open ${courseCode} Library`,
          whatsappText,
          createdByUid: rep.uid,
          createdByName: rep.name,
          createdByRole: rep.role,
          createdByCohortLabel: repCohortBadge,
          createdAt: new Date().toISOString(),
          pushSentCount,
        };
        await db.collection("alerts").add(alertData);
      }

      return NextResponse.json({
        ok: true,
        importedCount: count,
        ids: createdIds,
        pushSentCount,
        pushWarning: pushWarning || undefined,
        whatsappText,
      });
    }

    const parsed = CreateResourceSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid title and URL.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const [{ cohorts }, courseSnap] = await Promise.all([
      loadPlatformRegistry(db),
      db.collection("courses").doc(d.courseId).get(),
    ]);
    const course = courseSnap.exists ? (courseSnap.data() as Course) : null;
    if (course && !canRepCollaborateOnCourse(rep, course, cohorts)) {
      return NextResponse.json(
        { error: "This course does not belong to your department curriculum." },
        { status: 403 }
      );
    }
    const repCohortId = getEffectiveRepCohortId(rep);
    const targetCohortId =
      rep.isSuperAdmin && d.targetCohortId ? d.targetCohortId : repCohortId;
    const targetCohortObj = cohorts.find((c) => c.id === targetCohortId);
    const repCohortBadge = targetCohortObj?.shortLabel || getRepCohortBadge(rep, cohorts);
    const courseCode = course?.code || d.courseId.toUpperCase();
    const nowISO = new Date().toISOString();
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim();

    const resourceData: Omit<CourseResource, "id"> = {
      courseId: d.courseId,
      courseCode,
      title: d.title.trim(),
      category: d.category,
      url: d.url.trim(),
      ...(d.fileSize?.trim() ? { fileSize: d.fileSize.trim() } : {}),
      ...(d.description?.trim() ? { description: d.description.trim() } : {}),
      ...(d.pinned ? { pinned: true } : {}),
      uploadedByUid: rep.uid,
      uploadedByName: rep.name,
      uploadedByCohortLabel: repCohortBadge,
      createdAt: nowISO,
    };

    const ref = await db.collection("resources").add(resourceData);

    const catLabel = CATEGORY_LABELS[d.category];
    const headline = `New ${catLabel}: ${courseCode} — ${resourceData.title}`;
    const details = resourceData.description || `${catLabel} added to ${courseCode} Library.`;

    const whatsappText = [
      `📚 *NEW ${catLabel.toUpperCase()} — ${courseCode}*`,
      `*${resourceData.title}*`,
      ...(resourceData.description ? [resourceData.description] : []),
      ...(resourceData.fileSize ? [`Size: ${resourceData.fileSize}`] : []),
      `Added by: ${rep.name} (${repCohortBadge} Rep)`,
      ...(appUrl ? [`Open Library: ${appUrl}/resources`] : [`Direct Link: ${resourceData.url}`]),
    ].join("\n");

    let pushSentCount = 0;
    let pushWarning = "";

    if (d.sendPush && resolveRepPermissions(rep).canSendPush) {
      const vapid = configureVapid();
      if (!vapid.ok) {
        pushWarning = vapid.reason;
      } else {
        const subsSnap = await db.collection("pushSubscriptions").get();
        const allSubs = subsSnap.docs.map((docSnap) => docSnap.data() as PushSubscriptionRecord);
        const targets = filterMatchingSubscriptions(allSubs, {
          scope: "cohort",
          cohortId: targetCohortId,
          courseId: d.courseId,
        });

        if (targets.length === 0) {
          pushWarning = "No subscribed phones matched this course yet.";
        } else {
          const staleIds: string[] = [];
          await Promise.all(
            targets.map(async (sub) => {
              const res = await sendHighUrgencyPush(
                { endpoint: sub.endpoint, keys: sub.keys },
                {
                  title: headline,
                  body: details.slice(0, 140),
                  url: `/resources?course=${encodeURIComponent(d.courseId)}`,
                  tag: `csdesk-resource-${ref.id}`,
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
      }

      const alertData: Omit<AlertItem, "id"> = {
        date: getLagosTodayISO(),
        scope: "cohort",
        cohortId: targetCohortId,
        facultyId: targetCohortObj?.facultyId || rep.facultyId || DEFAULT_FACULTY_ID,
        courseId: d.courseId,
        courseCode,
        type: "resource",
        headline,
        details,
        linkUrl: resourceData.url,
        linkLabel: "Open Material",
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
      resource: { id: ref.id, ...resourceData },
      pushSentCount,
      pushWarning: pushWarning || undefined,
      whatsappText,
    });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/resources error:", err);
    return NextResponse.json({ error: "Failed to save study material." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { db } = await verifyRepFromRequest(req);
    const body = await req.json();
    const parsed = PatchResourceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid material update.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const updates: Record<string, unknown> = {};

    if (d.courseId !== undefined) {
      const courseSnap = await db.collection("courses").doc(d.courseId).get();
      const course = courseSnap.exists ? (courseSnap.data() as Course) : null;
      updates.courseId = d.courseId;
      updates.courseCode = course?.code || d.courseId.toUpperCase();
    }
    if (d.title !== undefined) updates.title = d.title.trim();
    if (d.category !== undefined) updates.category = d.category;
    if (d.url !== undefined) updates.url = d.url.trim();
    if (typeof d.pinned === "boolean") updates.pinned = d.pinned;
    if (d.fileSize !== undefined) {
      updates.fileSize = d.fileSize.trim() ? d.fileSize.trim() : FieldValue.delete();
    }
    if (d.description !== undefined) {
      updates.description = d.description.trim() ? d.description.trim() : FieldValue.delete();
    }

    await db.collection("resources").doc(d.id).update(updates);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("PATCH /api/resources error:", err);
    return NextResponse.json({ error: "Failed to update material." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { rep, db } = await verifyRepFromRequest(req);
    if (!resolveRepPermissions(rep).canDeleteContent) {
      return NextResponse.json({ error: "Unable to delete this material." }, { status: 403 });
    }
    const body = await req.json();
    const parsed = DeleteResourceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid resource id." }, { status: 400 });
    }
    await db.collection("resources").doc(parsed.data.id).delete();
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to delete material." }, { status: 500 });
  }
}
