import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase-admin";
import { DEFAULT_COHORT_ID } from "@/lib/platform";

export const maxDuration = 15;

const PingSchema = z.object({
  deviceId: z.string().min(8).max(80).regex(/^[a-zA-Z0-9_-]+$/),
  deviceName: z.string().min(2).max(120),
  deviceType: z.enum(["mobile", "tablet", "desktop"]),
  os: z.string().min(1).max(40),
  browser: z.string().min(1).max(60),
  installed: z.boolean(),
  pushEnabled: z.boolean(),
  cohortId: z.string().min(1).max(60).optional(),
  countVisit: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    if (!isFirebaseAdminConfigured()) {
      return NextResponse.json({ ok: true });
    }

    const body = await req.json();
    const parsed = PingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid telemetry ping." }, { status: 400 });
    }

    const d = parsed.data;
    const { db } = getFirebaseAdmin();
    const docRef = db.collection("deviceTelemetry").doc(d.deviceId);
    const snap = await docRef.get();
    const nowISO = new Date().toISOString();

    if (!snap.exists) {
      await docRef.set({
        deviceId: d.deviceId,
        deviceName: d.deviceName.trim(),
        deviceType: d.deviceType,
        os: d.os.trim(),
        browser: d.browser.trim(),
        installed: d.installed,
        pushEnabled: d.pushEnabled,
        cohortId: d.cohortId || DEFAULT_COHORT_ID,
        visits: 1,
        firstSeenAt: nowISO,
        lastSeenAt: nowISO,
      });
    } else {
      const prev = snap.data() as { installed?: boolean };
      const updates: Record<string, unknown> = {
        deviceName: d.deviceName.trim(),
        deviceType: d.deviceType,
        os: d.os.trim(),
        browser: d.browser.trim(),
        // Once a device has installed the PWA, keep installed=true even if opened in browser later
        installed: Boolean(prev?.installed || d.installed),
        pushEnabled: d.pushEnabled,
        cohortId: d.cohortId || DEFAULT_COHORT_ID,
        lastSeenAt: nowISO,
      };
      if (d.countVisit) {
        updates.visits = FieldValue.increment(1);
      }
      await docRef.set(updates, { merge: true });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/analytics/ping error:", err);
    return NextResponse.json({ error: "Telemetry ping failed." }, { status: 500 });
  }
}
