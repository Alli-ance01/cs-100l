import { NextResponse } from "next/server";
import * as webpush from "web-push";
import { z } from "zod";
import { RepAuthError, verifyRepFromRequest } from "@/lib/firebase-admin";
import { filterMatchingSubscriptions } from "@/lib/push-filter";
import { getLagosTodayISO } from "@/lib/time";
import type {
  AlertItem,
  AlertType,
  Course,
  PushSubscriptionRecord,
  ScheduleSlot,
  Venue,
} from "@/lib/types";
import { formatWhatsAppAlert } from "@/lib/whatsapp";

export const maxDuration = 30;

const PublishSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("override"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    slotId: z.string().min(1),
    status: z.enum([
      "normal",
      "venue_changed",
      "cancelled",
      "delayed",
      "lecturer_in_class",
    ]),
    newVenueId: z.string().optional(),
    customVenueName: z.string().max(120).optional(),
    newStartTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    newEndTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    reason: z.string().max(240).optional(),
    sendPush: z.boolean().default(true),
  }),
  z.object({
    mode: z.literal("impromptu"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    courseId: z.string().min(1),
    title: z.string().min(2).max(120),
    kind: z.enum(["class", "test", "tutorial"]),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    endTime: z.string().regex(/^\d{2}:\d{2}$/),
    venueId: z.string().optional(),
    customVenueName: z.string().max(120).optional(),
    note: z.string().max(240).optional(),
    sendPush: z.boolean().default(true),
  }),
]);

function configureVapid(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "mailto:cs100l-rep@example.com";
  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return true;
}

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
    const dateISO = data.date || getLagosTodayISO();
    const nowISO = new Date().toISOString();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";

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

    if (data.mode === "override") {
      const slotSnap = await db.collection("scheduleSlots").doc(data.slotId).get();
      if (!slotSnap.exists) {
        return NextResponse.json({ error: "Schedule slot not found." }, { status: 404 });
      }
      const slot = { id: slotSnap.id, ...(slotSnap.data() as Omit<ScheduleSlot, "id">) };
      courseId = slot.courseId;

      const [courseSnap, defaultVenueSnap, newVenueSnap] = await Promise.all([
        db.collection("courses").doc(slot.courseId).get(),
        db.collection("venues").doc(slot.defaultVenueId).get(),
        data.newVenueId ? db.collection("venues").doc(data.newVenueId).get() : Promise.resolve(null),
      ]);

      const course = courseSnap.exists ? (courseSnap.data() as Course) : null;
      const defaultVenue = defaultVenueSnap.exists ? (defaultVenueSnap.data() as Venue) : null;
      const newVenue = newVenueSnap?.exists ? (newVenueSnap.data() as Venue) : null;

      courseCode = course?.code || slot.courseId.toUpperCase();
      courseTitle = course?.title || "";
      oldVenueName = defaultVenue?.name || slot.defaultVenueId;
      startTime = data.newStartTime || slot.startTime;
      endTime = data.newEndTime || slot.endTime;
      reason = data.reason?.trim() || "";

      const overrideId = `${dateISO}_${slot.id}`;
      const overrideRef = db.collection("dayOverrides").doc(overrideId);

      if (data.status === "normal") {
        await overrideRef.delete();
        alertType = "reverted";
        venueName = oldVenueName;
        venueLandmark = defaultVenue?.landmarkNote || "";
        mapsUrl = defaultVenue?.mapsUrl || "";
        headline = `${courseCode} restored to normal schedule`;
        details = `Venue: ${oldVenueName} (${startTime}–${endTime})`;
      } else {
        await overrideRef.set({
          date: dateISO,
          slotId: slot.id,
          courseId: slot.courseId,
          status: data.status,
          newVenueId: data.newVenueId || null,
          customVenueName: data.customVenueName?.trim() || null,
          newStartTime: data.newStartTime || null,
          newEndTime: data.newEndTime || null,
          reason: reason || null,
          updatedByUid: rep.uid,
          updatedByName: rep.name,
          updatedByRole: rep.role,
          updatedAt: nowISO,
        });

        alertType = data.status;

        if (data.status === "venue_changed") {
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
          details = `Updated time: ${startTime}–${endTime} at ${venueName}${reason ? ` · ${reason}` : ""}`;
        } else if (data.status === "lecturer_in_class") {
          venueName = data.customVenueName?.trim() || newVenue?.name || oldVenueName;
          venueLandmark = (newVenue || defaultVenue)?.landmarkNote || "";
          mapsUrl = (newVenue || defaultVenue)?.mapsUrl || "";
          headline = `Lecturer in Class: ${courseCode}`;
          details = `Class is starting now at ${venueName}.`;
        }
      }
    } else {
      courseId = data.courseId;
      const [courseSnap, venueSnap] = await Promise.all([
        db.collection("courses").doc(data.courseId).get(),
        data.venueId ? db.collection("venues").doc(data.venueId).get() : Promise.resolve(null),
      ]);

      const course = courseSnap.exists ? (courseSnap.data() as Course) : null;
      const venue = venueSnap?.exists ? (venueSnap.data() as Venue) : null;

      courseCode = course?.code || data.courseId.toUpperCase();
      courseTitle = course?.title || "";
      startTime = data.startTime;
      endTime = data.endTime;
      reason = data.note?.trim() || "";
      impromptuTitle = data.title.trim();
      venueName = data.customVenueName?.trim() || venue?.name || "TBA";
      venueLandmark = venue?.landmarkNote || "";
      mapsUrl = venue?.mapsUrl || "";

      await db.collection("impromptuSessions").add({
        date: dateISO,
        courseId: data.courseId,
        title: impromptuTitle,
        kind: data.kind,
        startTime,
        endTime,
        venueId: data.venueId || null,
        customVenueName: data.customVenueName?.trim() || null,
        note: reason || null,
        updatedByUid: rep.uid,
        updatedByName: rep.name,
        updatedByRole: rep.role,
        updatedAt: nowISO,
      });

      alertType = "impromptu";
      headline = `Impromptu ${data.kind.toUpperCase()}: ${courseCode} — ${impromptuTitle}`;
      details = `${startTime}–${endTime} at ${venueName}${reason ? ` · ${reason}` : ""}`;
    }

    const whatsappText = formatWhatsAppAlert({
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
      reason: reason || undefined,
      impromptuTitle: impromptuTitle || undefined,
      repName: rep.name,
      appUrl: appUrl || undefined,
    });

    // Fan out Web Push notifications to matching subscribers
    let pushSentCount = 0;
    let pushFailedCount = 0;

    if (data.sendPush && configureVapid()) {
      const subsSnap = await db.collection("pushSubscriptions").get();
      const allSubs = subsSnap.docs.map((d) => d.data() as PushSubscriptionRecord);
      const targets = filterMatchingSubscriptions(allSubs, courseId);

      const pushPayload = JSON.stringify({
        title: headline,
        body: details,
        url: `/?date=${dateISO}`,
        tag: `cs100l-${courseId}-${alertType}`,
        urgent: alertType === "venue_changed" || alertType === "cancelled" || alertType === "impromptu",
      });

      const staleIds: string[] = [];

      await Promise.all(
        targets.map(async (sub) => {
          try {
            await webpush.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: sub.keys,
              },
              pushPayload
            );
            pushSentCount += 1;
          } catch (err: unknown) {
            pushFailedCount += 1;
            const statusCode =
              typeof err === "object" && err !== null && "statusCode" in err
                ? (err as { statusCode?: number }).statusCode
                : undefined;
            if (statusCode === 404 || statusCode === 410) {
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
    }

    const alertData: Omit<AlertItem, "id"> = {
      date: dateISO,
      courseId,
      courseCode,
      type: alertType,
      headline,
      details,
      venueName: venueName || undefined,
      venueLandmark: venueLandmark || undefined,
      mapsUrl: mapsUrl || undefined,
      whatsappText,
      createdByUid: rep.uid,
      createdByName: rep.name,
      createdByRole: rep.role,
      createdAt: nowISO,
      pushSentCount,
    };

    const alertRef = await db.collection("alerts").add(alertData);

    return NextResponse.json({
      ok: true,
      alert: { id: alertRef.id, ...alertData },
      pushSentCount,
      pushFailedCount,
      whatsappText,
    });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/alerts/publish error:", err);
    return NextResponse.json({ error: "Failed to publish update." }, { status: 500 });
  }
}
