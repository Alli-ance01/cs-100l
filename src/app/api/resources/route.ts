import { NextResponse } from "next/server";
import { z } from "zod";
import { RepAuthError, verifyRepFromRequest } from "@/lib/firebase-admin";
import { filterMatchingSubscriptions } from "@/lib/push-filter";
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

const CreateResourceSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().min(2).max(150),
  category: z.enum([
    "lecture_note",
    "textbook",
    "past_questions",
    "lab_manual",
    "video",
    "other",
  ]),
  url: z.string().url(),
  fileSize: z.string().max(40).optional(),
  description: z.string().max(400).optional(),
  pinned: z.boolean().optional(),
  sendPush: z.boolean().default(false),
});

const PatchResourceSchema = z.object({
  id: z.string().min(1),
  pinned: z.boolean(),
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
    const parsed = CreateResourceSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid title and URL.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const courseSnap = await db.collection("courses").doc(d.courseId).get();
    const course = courseSnap.exists ? (courseSnap.data() as Course) : null;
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
      `Added by: ${rep.name} (CSDesk Rep)`,
      ...(appUrl ? [`Open Library: ${appUrl}/resources`] : [`Direct Link: ${resourceData.url}`]),
    ].join("\n");

    let pushSentCount = 0;
    let pushWarning = "";

    if (d.sendPush) {
      const vapid = configureVapid();
      if (!vapid.ok) {
        pushWarning = vapid.reason;
      } else {
        const subsSnap = await db.collection("pushSubscriptions").get();
        const allSubs = subsSnap.docs.map((docSnap) => docSnap.data() as PushSubscriptionRecord);
        const targets = filterMatchingSubscriptions(allSubs, d.courseId);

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
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    await db.collection("resources").doc(parsed.data.id).update({
      pinned: parsed.data.pinned,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update material." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { db } = await verifyRepFromRequest(req);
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
