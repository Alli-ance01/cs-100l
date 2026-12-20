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
  doesCohortItemBelongToCohort,
  getEffectiveRepCohortId,
  getRepCohortBadge,
} from "@/lib/platform";
import { filterMatchingSubscriptions } from "@/lib/push-filter";
import { resolveRepPermissions } from "@/lib/rep-permissions";
import { formatHumanDate, formatTime12h, getLagosTodayISO } from "@/lib/time";
import type {
  AlertItem,
  Course,
  CourseTask,
  PushSubscriptionRecord,
} from "@/lib/types";
import { configureVapid, sendHighUrgencyPush } from "@/lib/web-push-server";

export const maxDuration = 30;

const CreateTaskSchema = z.object({
  courseId: z.string().min(1),
  targetCohortId: z.string().min(1).max(60).optional(),
  title: z.string().min(2).max(140),
  kind: z.enum(["assignment", "lms_discussion", "activity", "quiz"]),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueTime: z.string().regex(/^\d{2}:\d{2}$/).default("23:59"),
  linkUrl: z.string().url().optional(),
  linkLabel: z.string().max(60).optional(),
  instructions: z.string().min(2).max(1000),
  pinned: z.boolean().optional(),
  sendPush: z.boolean().default(true),
});

const PatchTaskSchema = z.object({
  id: z.string().min(1),
  courseId: z.string().min(1).optional(),
  title: z.string().min(2).max(140).optional(),
  kind: z.enum(["assignment", "lms_discussion", "activity", "quiz"]).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  dueTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  linkUrl: z.union([z.string().url(), z.literal("")]).optional(),
  linkLabel: z.string().max(60).optional(),
  instructions: z.string().min(2).max(1000).optional(),
  pinned: z.boolean().optional(),
});

const DeleteTaskSchema = z.object({
  id: z.string().min(1),
});

const KIND_LABELS: Record<CourseTask["kind"], string> = {
  assignment: "Assignment",
  lms_discussion: "LMS Discussion",
  activity: "Class Activity",
  quiz: "Quiz / Test",
};

export async function POST(req: Request) {
  try {
    const { rep, db } = await verifyRepFromRequest(req);
    const body = await req.json();
    const parsed = CreateTaskSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid task payload.", issues: parsed.error.issues },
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

    const taskData: Omit<CourseTask, "id"> = {
      cohortId: targetCohortId,
      courseId: d.courseId,
      courseCode,
      title: d.title.trim(),
      kind: d.kind,
      dueDate: d.dueDate,
      dueTime: d.dueTime,
      ...(d.linkUrl ? { linkUrl: d.linkUrl.trim() } : {}),
      ...(d.linkLabel ? { linkLabel: d.linkLabel.trim() } : {}),
      instructions: d.instructions.trim(),
      ...(d.pinned ? { pinned: true } : {}),
      createdByUid: rep.uid,
      createdByName: rep.name,
      createdByCohortLabel: repCohortBadge,
      createdAt: nowISO,
    };

    const taskRef = await db.collection("tasks").add(taskData);

    const kindLabel = KIND_LABELS[d.kind];
    const headline = `${kindLabel}: ${courseCode} — ${taskData.title}`;
    const duePretty = `${formatHumanDate(d.dueDate)} · ${formatTime12h(d.dueTime)} WAT`;
    const details = `Due ${duePretty}\n${taskData.instructions}`;

    const whatsappText = [
      `📝 *NEW ${kindLabel.toUpperCase()} — ${courseCode}*`,
      `*${taskData.title}*`,
      `Deadline: ${duePretty}`,
      taskData.instructions,
      ...(taskData.linkUrl ? [`Portal / Link: ${taskData.linkUrl}`] : []),
      `Posted by: ${rep.name} (${repCohortBadge} Rep)`,
      ...(appUrl ? [`View Tasks: ${appUrl}/tasks`] : []),
    ].join("\n");

    let pushSentCount = 0;
    let pushWarning = "";

    const allowPush = d.sendPush && resolveRepPermissions(rep).canSendPush;
    if (allowPush) {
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
                  body: `Due ${duePretty} · ${taskData.instructions.slice(0, 110)}`,
                  url: "/tasks",
                  tag: `cs100l-task-${taskRef.id}`,
                  urgent: true,
                }
              );
              if (res.ok) {
                pushSentCount += 1;
              } else if (res.statusCode === 404 || res.statusCode === 410) {
                staleIds.push(sub.id);
              }
            })
          );

          if (staleIds.length > 0) {
            const batch = db.batch();
            staleIds.forEach((id) => batch.delete(db.collection("pushSubscriptions").doc(id)));
            await batch.commit();
          }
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
      type: "task",
      headline,
      details,
      ...(taskData.linkUrl ? { linkUrl: taskData.linkUrl } : {}),
      ...(taskData.linkLabel
        ? { linkLabel: taskData.linkLabel }
        : taskData.linkUrl
        ? { linkLabel: "Open Portal" }
        : {}),
      whatsappText,
      createdByUid: rep.uid,
      createdByName: rep.name,
      createdByRole: rep.role,
      createdByCohortLabel: repCohortBadge,
      createdAt: nowISO,
      pushSentCount,
    };

    await db.collection("alerts").add(alertData);

    return NextResponse.json({
      ok: true,
      task: { id: taskRef.id, ...taskData },
      pushSentCount,
      pushWarning: pushWarning || undefined,
      whatsappText,
    });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/tasks error:", err);
    return NextResponse.json({ error: "Failed to publish task." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { rep, db } = await verifyRepFromRequest(req);
    const body = await req.json();
    const parsed = PatchTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid task update payload.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const existingSnap = await db.collection("tasks").doc(d.id).get();
    if (!existingSnap.exists) {
      return NextResponse.json({ error: "Task not found." }, { status: 404 });
    }
    if (
      !rep.isSuperAdmin &&
      !doesCohortItemBelongToCohort(existingSnap.data() as { cohortId?: string }, getEffectiveRepCohortId(rep))
    ) {
      return NextResponse.json(
        { error: "This task belongs to another department." },
        { status: 403 }
      );
    }
    const updates: Record<string, unknown> = {};

    if (d.courseId !== undefined) {
      const courseSnap = await db.collection("courses").doc(d.courseId).get();
      const course = courseSnap.exists ? (courseSnap.data() as Course) : null;
      updates.courseId = d.courseId;
      updates.courseCode = course?.code || d.courseId.toUpperCase();
    }
    if (d.title !== undefined) updates.title = d.title.trim();
    if (d.kind !== undefined) updates.kind = d.kind;
    if (d.dueDate !== undefined) updates.dueDate = d.dueDate;
    if (d.dueTime !== undefined) updates.dueTime = d.dueTime;
    if (d.instructions !== undefined) updates.instructions = d.instructions.trim();
    if (d.pinned !== undefined) updates.pinned = d.pinned;
    if (d.linkUrl !== undefined) {
      updates.linkUrl = d.linkUrl.trim() ? d.linkUrl.trim() : FieldValue.delete();
    }
    if (d.linkLabel !== undefined) {
      updates.linkLabel = d.linkLabel.trim() ? d.linkLabel.trim() : FieldValue.delete();
    }

    await db.collection("tasks").doc(d.id).update(updates);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("PATCH /api/tasks error:", err);
    return NextResponse.json({ error: "Failed to update task." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { rep, db } = await verifyRepFromRequest(req);
    if (!resolveRepPermissions(rep).canDeleteContent) {
      return NextResponse.json({ error: "Unable to delete this task." }, { status: 403 });
    }
    const body = await req.json();
    const parsed = DeleteTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid task id." }, { status: 400 });
    }
    const snap = await db.collection("tasks").doc(parsed.data.id).get();
    if (
      snap.exists &&
      !rep.isSuperAdmin &&
      !doesCohortItemBelongToCohort(snap.data() as { cohortId?: string }, getEffectiveRepCohortId(rep))
    ) {
      return NextResponse.json(
        { error: "You cannot delete a task from another department." },
        { status: 403 }
      );
    }
    await db.collection("tasks").doc(parsed.data.id).delete();
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to delete task." }, { status: 500 });
  }
}
