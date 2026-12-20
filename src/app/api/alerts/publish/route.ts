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
  DEFAULT_COHORT_ID,
  DEFAULT_FACULTY_ID,
  doesCohortItemBelongToCohort,
  getEffectiveRepCohortId,
  getRepCohortBadge,
} from "@/lib/platform";
import { getPlatformLabel } from "@/lib/platforms";
import { filterMatchingSubscriptions } from "@/lib/push-filter";
import { resolveRepPermissions } from "@/lib/rep-permissions";
import { getLagosTodayISO } from "@/lib/time";
import type {
  AlertItem,
  AlertScope,
  AlertType,
  Course,
  PushSubscriptionRecord,
  ScheduleSlot,
  Venue,
  VirtualPlatform,
} from "@/lib/types";
import { configureVapid, sendHighUrgencyPush } from "@/lib/web-push-server";
import { formatWhatsAppAlert } from "@/lib/whatsapp";

export const maxDuration = 30;

const PlatformEnum = z.enum([
  "zoom",
  "google_meet",
  "ui_lms",
  "telegram",
  "teams",
  "other",
]);

const PublishSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("override"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    targetCohortId: z.string().min(1).max(60).optional(),
    slotId: z.string().min(1),
    status: z.enum([
      "normal",
      "venue_changed",
      "virtual_link",
      "cancelled",
      "delayed",
      "lecturer_in_class",
    ]),
    newVenueId: z.string().optional(),
    customVenueName: z.string().max(120).optional(),
    deliveryMode: z.enum(["virtual", "physical"]).optional(),
    platform: PlatformEnum.optional(),
    meetingUrl: z.string().url().optional(),
    meetingCode: z.string().max(120).optional(),
    newStartTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    newEndTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    reason: z.string().max(240).optional(),
    sendPush: z.boolean().default(true),
  }),
  z.object({
    mode: z.literal("impromptu"),
    impromptuId: z.string().min(1).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    targetCohortId: z.string().min(1).max(60).optional(),
    courseId: z.string().min(1),
    title: z.string().min(2).max(120),
    kind: z.enum(["class", "test", "tutorial"]),
    isImpromptu: z.boolean().default(false),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    endTime: z.string().regex(/^\d{2}:\d{2}$/),
    deliveryMode: z.enum(["virtual", "physical"]).optional(),
    platform: PlatformEnum.optional(),
    meetingUrl: z.string().url().optional(),
    meetingCode: z.string().max(120).optional(),
    venueId: z.string().optional(),
    customVenueName: z.string().max(120).optional(),
    note: z.string().max(240).optional(),
    sendPush: z.boolean().default(true),
  }),
  z.object({
    mode: z.literal("general"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    headline: z.string().min(3).max(120),
    details: z.string().min(3).max(1200),
    courseId: z.string().optional(),
    scope: z.enum(["cohort", "faculty", "course"]).optional(),
    targetCohortId: z.string().min(1).max(60).optional(),
    targetCohortIds: z.array(z.string().min(1).max(60)).min(1).max(30).optional(),
    targetFacultyId: z.string().min(1).max(60).optional(),
    pinned: z.boolean().optional(),
    linkUrl: z.string().url().optional(),
    linkLabel: z.string().max(60).optional(),
    sendPush: z.boolean().default(true),
  }),
]);

const PatchAlertSchema = z.object({
  id: z.string().min(1),
  pinned: z.boolean().optional(),
  headline: z.string().min(3).max(120).optional(),
  details: z.string().min(3).max(1200).optional(),
  courseId: z.string().optional(),
  linkUrl: z.union([z.string().url(), z.literal("")]).optional(),
  linkLabel: z.string().max(60).optional(),
});

const DeleteAlertSchema = z.object({
  id: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const { rep, db } = await verifyRepFromRequest(req);
    const body = await req.json();
    const parsed = PublishSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const { cohorts, faculties } = await loadPlatformRegistry(db);
    const repCohortId = getEffectiveRepCohortId(rep);
    const canBroadcastFaculty = Boolean(rep.isSuperAdmin || rep.isFacultyAssistant);
    const effectiveCohortId =
      canBroadcastFaculty && data.mode === "general" && data.targetCohortId
        ? data.targetCohortId
        : rep.isSuperAdmin && data.targetCohortId
        ? data.targetCohortId
        : repCohortId;
    const effectiveCohortObj = cohorts.find((c) => c.id === effectiveCohortId);
    let repCohortBadge =
      effectiveCohortObj?.shortLabel || getRepCohortBadge(rep, cohorts);

    const dateISO = data.date || getLagosTodayISO();
    const nowISO = new Date().toISOString();
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim();

    let isSilentEdit = false;
    let alertScope: AlertScope = "cohort";
    let alertCohortId = effectiveCohortId;
    let alertTargetCohortIds: string[] | undefined;
    let alertFacultyId = effectiveCohortObj?.facultyId || rep.facultyId || DEFAULT_FACULTY_ID;
    let courseId = "";
    let courseCode = "";
    let courseTitle = "";
    let alertType: AlertType = "general";
    let headline = "";
    let details = "";
    let venueName = "";
    let oldVenueName = "";
    let venueLandmark = "";
    let mapsUrl = "";
    let startTime = "";
    let endTime = "";
    let reason = "";
    let impromptuTitle = "";
    let platform: VirtualPlatform | undefined;
    let meetingUrl = "";
    let meetingCode = "";
    let pinned = false;
    let linkUrl = "";
    let linkLabel = "";

    if (data.mode === "override") {
      const slotSnap = await db.collection("scheduleSlots").doc(data.slotId).get();
      if (!slotSnap.exists) {
        return NextResponse.json({ error: "Schedule slot not found." }, { status: 404 });
      }
      const slot = { id: slotSnap.id, ...(slotSnap.data() as Omit<ScheduleSlot, "id">) };
      const slotCohortId = slot.cohortId || DEFAULT_COHORT_ID;
      if (!rep.isSuperAdmin && slotCohortId !== repCohortId) {
        return NextResponse.json(
          { error: "This timetable slot belongs to another department." },
          { status: 403 }
        );
      }
      courseId = slot.courseId;

      const [courseSnap, defaultVenueSnap, newVenueSnap] = await Promise.all([
        db.collection("courses").doc(slot.courseId).get(),
        slot.defaultVenueId
          ? db.collection("venues").doc(slot.defaultVenueId).get()
          : Promise.resolve(null),
        data.newVenueId
          ? db.collection("venues").doc(data.newVenueId).get()
          : Promise.resolve(null),
      ]);

      const course = courseSnap.exists ? (courseSnap.data() as Course) : null;
      if (course && !canRepCollaborateOnCourse(rep, course, cohorts)) {
        return NextResponse.json(
          { error: "This course does not belong to your department curriculum." },
          { status: 403 }
        );
      }
      alertScope = "cohort";
      alertCohortId = slotCohortId;
      const defaultVenue = defaultVenueSnap?.exists
        ? (defaultVenueSnap.data() as Venue)
        : null;
      const newVenue = newVenueSnap?.exists ? (newVenueSnap.data() as Venue) : null;

      courseCode = course?.code || slot.courseId.toUpperCase();
      courseTitle = course?.title || "";
      oldVenueName = defaultVenue?.name || slot.defaultVenueId || "";
      startTime = data.newStartTime || slot.startTime;
      endTime = data.newEndTime || slot.endTime;
      reason = data.reason?.trim() || "";
      platform = data.platform || slot.platform;
      meetingUrl = data.meetingUrl?.trim() || slot.meetingUrl || "";
      meetingCode = data.meetingCode?.trim() || slot.meetingCode || "";

      const overrideId = `${dateISO}_${slot.id}`;
      const overrideRef = db.collection("dayOverrides").doc(overrideId);

      if (data.status === "normal") {
        await overrideRef.delete();
        alertType = "reverted";
        venueName = oldVenueName;
        venueLandmark = defaultVenue?.landmarkNote || "";
        mapsUrl = defaultVenue?.mapsUrl || "";
        headline = `${courseCode} restored to normal schedule`;
        details = `${startTime}–${endTime}${oldVenueName ? ` at ${oldVenueName}` : ""}`;
      } else {
        await overrideRef.set({
          cohortId: slotCohortId,
          date: dateISO,
          slotId: slot.id,
          courseId: slot.courseId,
          status: data.status,
          newVenueId: data.newVenueId || null,
          customVenueName: data.customVenueName?.trim() || null,
          deliveryMode:
            data.status === "virtual_link"
              ? "virtual"
              : data.deliveryMode || slot.deliveryMode || "physical",
          platform: platform || null,
          meetingUrl: meetingUrl || null,
          meetingCode: meetingCode || null,
          newStartTime: data.newStartTime || null,
          newEndTime: data.newEndTime || null,
          reason: reason || null,
          updatedByUid: rep.uid,
          updatedByName: rep.name,
          updatedByRole: rep.role,
          updatedByCohortLabel: repCohortBadge,
          updatedAt: nowISO,
        });

        alertType = data.status;

        if (data.status === "virtual_link") {
          const pLabel = getPlatformLabel(platform);
          linkUrl = meetingUrl;
          linkLabel = `Join ${pLabel}`;
          headline = `Virtual Link Live: ${courseCode} (${pLabel})`;
          details = `${pLabel} link posted for ${startTime}–${endTime}${
            meetingCode ? ` · ${meetingCode}` : ""
          }${reason ? ` · ${reason}` : ""}`;
        } else if (data.status === "venue_changed") {
          venueName = data.customVenueName?.trim() || newVenue?.name || oldVenueName;
          venueLandmark = newVenue?.landmarkNote || "";
          mapsUrl = newVenue?.mapsUrl || "";
          headline = `Venue Changed: ${courseCode} → ${newVenue?.shortCode || venueName}`;
          details = `Moved from ${oldVenueName} to ${venueName}${reason ? ` · ${reason}` : ""}`;
        } else if (data.status === "cancelled") {
          headline = `Class Cancelled: ${courseCode}`;
          details = reason || `${courseCode} (${startTime}–${endTime}) will not hold today.`;
        } else if (data.status === "delayed") {
          venueName = data.customVenueName?.trim() || newVenue?.name || oldVenueName;
          venueLandmark = (newVenue || defaultVenue)?.landmarkNote || "";
          mapsUrl = (newVenue || defaultVenue)?.mapsUrl || "";
          headline = `Time Rescheduled: ${courseCode} (${startTime}–${endTime})`;
          details = `Updated time: ${startTime}–${endTime}${
            meetingUrl ? ` (${getPlatformLabel(platform)})` : venueName ? ` at ${venueName}` : ""
          }${reason ? ` · ${reason}` : ""}`;
        } else if (data.status === "lecturer_in_class") {
          venueName = data.customVenueName?.trim() || newVenue?.name || oldVenueName;
          venueLandmark = (newVenue || defaultVenue)?.landmarkNote || "";
          mapsUrl = (newVenue || defaultVenue)?.mapsUrl || "";
          linkUrl = meetingUrl;
          linkLabel = meetingUrl ? `Join ${getPlatformLabel(platform)}` : "";
          headline = `Lecturer in Class: ${courseCode}`;
          details = meetingUrl
            ? `Live now on ${getPlatformLabel(platform)}. Tap to join!`
            : `Class is starting now at ${venueName}.`;
        }
      }
    } else if (data.mode === "impromptu") {
      courseId = data.courseId;
      const [courseSnap, venueSnap] = await Promise.all([
        db.collection("courses").doc(data.courseId).get(),
        data.venueId ? db.collection("venues").doc(data.venueId).get() : Promise.resolve(null),
      ]);

      const course = courseSnap.exists ? (courseSnap.data() as Course) : null;
      if (course && !canRepCollaborateOnCourse(rep, course, cohorts)) {
        return NextResponse.json(
          { error: "This course does not belong to your department curriculum." },
          { status: 403 }
        );
      }
      alertScope = "cohort";
      alertCohortId = effectiveCohortId;
      const venue = venueSnap?.exists ? (venueSnap.data() as Venue) : null;

      courseCode = course?.code || data.courseId.toUpperCase();
      courseTitle = course?.title || "";
      startTime = data.startTime;
      endTime = data.endTime;
      reason = data.note?.trim() || "";
      impromptuTitle = data.title.trim();
      platform = data.platform;
      meetingUrl = data.meetingUrl?.trim() || "";
      meetingCode = data.meetingCode?.trim() || "";
      const isVirtual = data.deliveryMode === "virtual" || Boolean(meetingUrl);

      venueName = isVirtual
        ? getPlatformLabel(platform)
        : data.customVenueName?.trim() || venue?.name || "TBA";
      venueLandmark = isVirtual ? "" : venue?.landmarkNote || "";
      mapsUrl = isVirtual ? "" : venue?.mapsUrl || "";
      linkUrl = meetingUrl;
      linkLabel = meetingUrl ? `Join ${getPlatformLabel(platform)}` : "";

      const isImpromptu = Boolean(data.isImpromptu);
      const sessionPayload = {
        cohortId: effectiveCohortId,
        date: dateISO,
        courseId: data.courseId,
        title: impromptuTitle,
        kind: data.kind,
        isImpromptu,
        startTime,
        endTime,
        deliveryMode: isVirtual ? "virtual" : "physical",
        platform: isVirtual ? platform || null : null,
        meetingUrl: isVirtual ? meetingUrl || null : null,
        meetingCode: isVirtual ? meetingCode || null : null,
        venueId: isVirtual ? null : data.venueId || null,
        customVenueName: isVirtual ? null : data.customVenueName?.trim() || null,
        note: reason || null,
        updatedByUid: rep.uid,
        updatedByName: rep.name,
        updatedByRole: rep.role,
        updatedByCohortLabel: repCohortBadge,
        updatedAt: nowISO,
      };

      const isEditingImpromptu = Boolean(data.impromptuId);
      if (data.impromptuId) {
        const existingRef = db.collection("impromptuSessions").doc(data.impromptuId);
        const existingSnap = await existingRef.get();
        if (!existingSnap.exists) {
          return NextResponse.json(
            { error: "Posted class session no longer exists." },
            { status: 404 }
          );
        }
        const existingData = existingSnap.data() as { cohortId?: string };
        if (!rep.isSuperAdmin && !doesCohortItemBelongToCohort(existingData, repCohortId)) {
          return NextResponse.json(
            { error: "This posted class belongs to another department." },
            { status: 403 }
          );
        }
        await existingRef.set(sessionPayload, { merge: true });
        if (!data.sendPush) {
          isSilentEdit = true;
        }
      } else {
        await db.collection("impromptuSessions").add(sessionPayload);
      }

      alertType = isImpromptu ? "impromptu" : isVirtual ? "virtual_link" : "general";
      const kindWord =
        data.kind === "test"
          ? "Test"
          : data.kind === "tutorial"
          ? "Tutorial"
          : "Class";
      const editPrefix = isEditingImpromptu ? "Updated " : "";
      headline = isImpromptu
        ? `${editPrefix}Impromptu ${isVirtual ? "Virtual " : ""}${kindWord}: ${courseCode} — ${impromptuTitle}`
        : `${editPrefix}${isVirtual ? "Virtual " : ""}${kindWord}: ${courseCode} — ${impromptuTitle}`;
      details = `${startTime}–${endTime} · ${venueName}${meetingCode ? ` (${meetingCode})` : ""}${
        reason ? ` · ${reason}` : ""
      }`;
    } else {
      // General announcement broadcast
      alertType = "general";
      headline = data.headline.trim();
      details = data.details.trim();
      pinned = Boolean(data.pinned);
      linkUrl = data.linkUrl?.trim() || "";
      linkLabel = data.linkLabel?.trim() || (linkUrl ? "Open Link" : "");
      courseId = data.courseId || "";

      if (data.scope === "faculty") {
        if (!canBroadcastFaculty) {
          return NextResponse.json(
            { error: "Only the Faculty Rep or Assistant Faculty Rep can send faculty-wide notices." },
            { status: 403 }
          );
        }
        alertScope = "faculty";
        alertFacultyId =
          rep.isSuperAdmin && data.targetFacultyId ? data.targetFacultyId : alertFacultyId;
        const facObj = faculties.find((f) => f.id === alertFacultyId);
        courseId = "";
        courseCode = facObj?.shortName ? `${facObj.shortName} Faculty` : "Faculty";
        repCohortBadge = rep.isSuperAdmin ? "Faculty Rep" : "Asst Faculty Rep";
      } else if (data.targetCohortIds && data.targetCohortIds.length > 0) {
        if (!canBroadcastFaculty) {
          return NextResponse.json(
            { error: "Only the Faculty Rep or Assistant Faculty Rep can target other departments." },
            { status: 403 }
          );
        }
        const uniqueIds = Array.from(new Set(data.targetCohortIds));
        alertScope = "cohort";
        alertTargetCohortIds = uniqueIds;
        alertCohortId = uniqueIds[0] || effectiveCohortId;
        const labels = uniqueIds.map(
          (id) => cohorts.find((c) => c.id === id)?.shortLabel || id
        );
        courseId = "";
        courseCode =
          labels.length <= 3 ? labels.join(" · ") : `${labels.length} Departments`;
        repCohortBadge = rep.isSuperAdmin ? "Faculty Rep" : "Asst Faculty Rep";
      } else if (courseId) {
        const courseSnap = await db.collection("courses").doc(courseId).get();
        const course = courseSnap.exists ? (courseSnap.data() as Course) : null;
        if (course && !canRepCollaborateOnCourse(rep, course, cohorts)) {
          return NextResponse.json(
            { error: "This course does not belong to your department curriculum." },
            { status: 403 }
          );
        }
        // Department-specific course notice: only goes to students in this rep's cohort
        alertScope = "cohort";
        alertCohortId = effectiveCohortId;
        courseCode = course?.code || courseId.toUpperCase();
      } else {
        alertScope = "cohort";
        alertCohortId = effectiveCohortId;
        const targetCoh = cohorts.find((c) => c.id === alertCohortId);
        alertFacultyId = targetCoh?.facultyId || alertFacultyId;
        courseCode = targetCoh?.shortLabel || repCohortBadge;
      }
    }

    const whatsappText =
      data.mode === "general"
        ? [
            `📣 *${headline.toUpperCase()}*`,
            details,
            ...(linkUrl ? [`Link: ${linkUrl}`] : []),
            `Updated by: ${rep.name} (${repCohortBadge} Rep)`,
            ...(appUrl ? [`Live tracker: ${appUrl}`] : []),
          ].join("\n")
        : formatWhatsAppAlert({
            type: alertType,
            courseCode,
            courseTitle,
            dateISO,
            startTime,
            endTime,
            oldVenueName: oldVenueName || undefined,
            newVenueName: venueName || undefined,
            venueLandmark: venueLandmark || undefined,
            mapsUrl: mapsUrl || undefined,
            platform,
            meetingUrl: meetingUrl || undefined,
            meetingCode: meetingCode || undefined,
            reason: reason || undefined,
            impromptuTitle: impromptuTitle || undefined,
            repName: rep.name,
            repCohortLabel: repCohortBadge,
            appUrl: appUrl || undefined,
          });

    // Fan out high-urgency Web Push notifications to matching subscribers
    let pushSentCount = 0;
    let pushFailedCount = 0;
    let pushWarning = "";

    const allowPush = data.sendPush && resolveRepPermissions(rep).canSendPush;
    if (allowPush) {
      const vapid = configureVapid();
      if (!vapid.ok) {
        pushWarning = vapid.reason;
      } else {
        const subsSnap = await db.collection("pushSubscriptions").get();
        const allSubs = subsSnap.docs.map((d) => d.data() as PushSubscriptionRecord);
        const targets = filterMatchingSubscriptions(allSubs, {
          scope: alertScope,
          courseId: courseId || undefined,
          cohortId: alertCohortId,
          targetCohortIds: alertTargetCohortIds,
          facultyId: alertFacultyId,
        });

        if (targets.length === 0) {
          pushWarning =
            "No subscribed phones matched this update yet. Remind classmates to tap 'Enable Alerts'.";
        } else {
          const pushPayload = {
            title: headline,
            body: details,
            url: data.mode === "general" ? "/updates" : `/?date=${dateISO}`,
            tag: `cs100l-${courseId || "all"}-${alertType}-${Date.now()}`,
            urgent:
              alertType === "venue_changed" ||
              alertType === "virtual_link" ||
              alertType === "cancelled" ||
              alertType === "impromptu" ||
              alertType === "general",
          };

          const staleIds: string[] = [];
          let lastError = "";

          await Promise.all(
            targets.map(async (sub) => {
              const res = await sendHighUrgencyPush(
                { endpoint: sub.endpoint, keys: sub.keys },
                pushPayload
              );
              if (res.ok) {
                pushSentCount += 1;
              } else {
                pushFailedCount += 1;
                lastError = res.message;
                if (res.statusCode === 404 || res.statusCode === 410) {
                  staleIds.push(sub.id);
                }
              }
            })
          );

          if (staleIds.length > 0) {
            const batch = db.batch();
            staleIds.forEach((id) => batch.delete(db.collection("pushSubscriptions").doc(id)));
            await batch.commit();
          }

          if (pushSentCount === 0 && pushFailedCount > 0) {
            pushWarning = `Push delivery failed (${lastError}). Check VAPID keys on Vercel.`;
          }
        }
      }
    }

    if (isSilentEdit) {
      return NextResponse.json({
        ok: true,
        silentEdit: true,
        pushSentCount: 0,
        whatsappText,
      });
    }

    const alertData: Omit<AlertItem, "id"> = {
      date: dateISO,
      scope: alertScope,
      ...(alertScope === "cohort" ? { cohortId: alertCohortId } : {}),
      ...(alertTargetCohortIds?.length ? { targetCohortIds: alertTargetCohortIds } : {}),
      facultyId: alertFacultyId,
      ...(courseId ? { courseId } : {}),
      ...(courseCode ? { courseCode } : {}),
      type: alertType,
      headline,
      details,
      ...(pinned ? { pinned: true } : {}),
      ...(linkUrl ? { linkUrl } : {}),
      ...(linkLabel ? { linkLabel } : {}),
      ...(venueName ? { venueName } : {}),
      ...(venueLandmark ? { venueLandmark } : {}),
      ...(mapsUrl ? { mapsUrl } : {}),
      whatsappText,
      createdByUid: rep.uid,
      createdByName: rep.name,
      createdByRole: rep.role,
      createdByCohortLabel: repCohortBadge,
      createdAt: nowISO,
      pushSentCount,
    };

    const alertRef = await db.collection("alerts").add(alertData);

    return NextResponse.json({
      ok: true,
      alert: { id: alertRef.id, ...alertData },
      pushSentCount,
      pushFailedCount,
      pushWarning: pushWarning || undefined,
      whatsappText,
    });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/alerts/publish error:", err);
    const message = err instanceof Error ? err.message : "Failed to publish update.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { rep, db } = await verifyRepFromRequest(req);
    const body = await req.json();
    const parsed = PatchAlertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid announcement update.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const existingSnap = await db.collection("alerts").doc(d.id).get();
    if (!existingSnap.exists) {
      return NextResponse.json({ error: "Announcement not found." }, { status: 404 });
    }
    const existingAlert = existingSnap.data() as AlertItem;
    if (!rep.isSuperAdmin) {
      const isOwnFacultyNotice =
        Boolean(rep.isFacultyAssistant) && existingAlert.createdByUid === rep.uid;
      if (
        (existingAlert.scope === "faculty" ||
          (existingAlert.targetCohortIds && existingAlert.targetCohortIds.length > 0)) &&
        !isOwnFacultyNotice
      ) {
        return NextResponse.json(
          { error: "Only the Faculty Rep or the notice author can edit this notice." },
          { status: 403 }
        );
      }
      if (
        !isOwnFacultyNotice &&
        (existingAlert.cohortId || DEFAULT_COHORT_ID) !== getEffectiveRepCohortId(rep)
      ) {
        return NextResponse.json(
          { error: "This notice belongs to another department." },
          { status: 403 }
        );
      }
    }

    const { cohorts } = await loadPlatformRegistry(db);
    const repCohortBadge = getRepCohortBadge(rep, cohorts);
    const updates: Record<string, unknown> = {};

    if (typeof d.pinned === "boolean") updates.pinned = d.pinned;
    if (d.headline !== undefined) updates.headline = d.headline.trim();
    if (d.details !== undefined) updates.details = d.details.trim();

    if (d.courseId !== undefined && existingAlert.scope !== "faculty") {
      if (d.courseId.trim()) {
        const courseSnap = await db.collection("courses").doc(d.courseId).get();
        const courseCode = courseSnap.exists
          ? (courseSnap.data() as Course).code
          : d.courseId.toUpperCase();
        updates.scope = "cohort";
        updates.cohortId = existingAlert.cohortId || getEffectiveRepCohortId(rep);
        updates.courseId = d.courseId;
        updates.courseCode = courseCode;
      } else {
        updates.scope = "cohort";
        updates.cohortId = existingAlert.cohortId || getEffectiveRepCohortId(rep);
        updates.courseId = FieldValue.delete();
        updates.courseCode = repCohortBadge;
      }
    }

    if (d.linkUrl !== undefined) {
      updates.linkUrl = d.linkUrl.trim() ? d.linkUrl.trim() : FieldValue.delete();
    }
    if (d.linkLabel !== undefined) {
      updates.linkLabel = d.linkLabel.trim() ? d.linkLabel.trim() : FieldValue.delete();
    }

    // Regenerate WhatsApp share message when content fields change
    if (d.headline !== undefined || d.details !== undefined || d.linkUrl !== undefined) {
      const prev = existingAlert;
      const nextHeadline = d.headline !== undefined ? d.headline.trim() : prev.headline;
      const nextDetails = d.details !== undefined ? d.details.trim() : prev.details;
      const nextLink =
        d.linkUrl !== undefined ? d.linkUrl.trim() : prev.linkUrl || "";
      const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim();
      updates.whatsappText = [
        `📣 *${nextHeadline.toUpperCase()}*`,
        nextDetails,
        ...(nextLink ? [`Link: ${nextLink}`] : []),
        `Updated by: ${rep.name} (${repCohortBadge} Rep)`,
        ...(appUrl ? [`Live tracker: ${appUrl}`] : []),
      ].join("\n");
    }

    await db.collection("alerts").doc(d.id).update(updates);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("PATCH /api/alerts/publish error:", err);
    return NextResponse.json({ error: "Failed to update announcement." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { rep, db } = await verifyRepFromRequest(req);
    if (!resolveRepPermissions(rep).canDeleteContent) {
      return NextResponse.json({ error: "Unable to delete this notice." }, { status: 403 });
    }
    const body = await req.json();
    const parsed = DeleteAlertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    const snap = await db.collection("alerts").doc(parsed.data.id).get();
    if (snap.exists && !rep.isSuperAdmin) {
      const existingAlert = snap.data() as AlertItem;
      const isOwnFacultyNotice =
        Boolean(rep.isFacultyAssistant) && existingAlert.createdByUid === rep.uid;
      if (
        !isOwnFacultyNotice &&
        (existingAlert.scope === "faculty" ||
          (existingAlert.targetCohortIds && existingAlert.targetCohortIds.length > 0) ||
          (existingAlert.cohortId || DEFAULT_COHORT_ID) !== getEffectiveRepCohortId(rep))
      ) {
        return NextResponse.json(
          { error: "You cannot delete a notice from another department or HQ." },
          { status: 403 }
        );
      }
    }
    await db.collection("alerts").doc(parsed.data.id).delete();
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to delete announcement." }, { status: 500 });
  }
}
