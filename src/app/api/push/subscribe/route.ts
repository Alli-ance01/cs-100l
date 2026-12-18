import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase-admin";
import { DEFAULT_COHORT_ID, DEFAULT_FACULTY_ID } from "@/lib/platform";

export const maxDuration = 30;

const SubscribeSchema = z.object({
  subscription: z.object({
    endpoint: z.string().url(),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }),
  }),
  cohortId: z.string().min(1).max(60).optional(),
  facultyId: z.string().min(1).max(60).optional(),
  courseIds: z.array(z.string()).nullable().optional(),
});

const UnsubscribeSchema = z.object({
  endpoint: z.string().url(),
});

function hashEndpoint(endpoint: string): string {
  return crypto.createHash("sha256").update(endpoint).digest("hex");
}

export async function POST(req: Request) {
  try {
    if (!isFirebaseAdminConfigured()) {
      return NextResponse.json(
        { error: "Firebase Admin is not configured on the server." },
        { status: 503 }
      );
    }

    const body = await req.json();
    const parsed = SubscribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid push subscription payload.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { subscription, courseIds, cohortId, facultyId } = parsed.data;
    const id = hashEndpoint(subscription.endpoint);
    const { db } = getFirebaseAdmin();

    await db
      .collection("pushSubscriptions")
      .doc(id)
      .set(
        {
          id,
          endpoint: subscription.endpoint,
          keys: subscription.keys,
          cohortId: cohortId || DEFAULT_COHORT_ID,
          facultyId: facultyId || DEFAULT_FACULTY_ID,
          courseIds: courseIds ?? null,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("POST /api/push/subscribe error:", err);
    return NextResponse.json({ error: "Failed to save subscription." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    if (!isFirebaseAdminConfigured()) {
      return NextResponse.json({ ok: true });
    }

    const body = await req.json();
    const parsed = UnsubscribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid endpoint." }, { status: 400 });
    }

    const id = hashEndpoint(parsed.data.endpoint);
    const { db } = getFirebaseAdmin();
    await db.collection("pushSubscriptions").doc(id).delete();

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/push/subscribe error:", err);
    return NextResponse.json({ error: "Failed to remove subscription." }, { status: 500 });
  }
}
