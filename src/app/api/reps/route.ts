import { NextResponse } from "next/server";
import { z } from "zod";
import { RepAuthError, verifyRepFromRequest } from "@/lib/firebase-admin";
import type {
  AlertItem,
  OpenDeskSubmission,
  PushSubscriptionRecord,
  RepProfile,
} from "@/lib/types";

export const maxDuration = 30;

const CreateRepSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(80),
  password: z.string().min(6).max(128).optional(),
});

const PatchRepSchema = z.object({
  uid: z.string().min(1),
  active: z.boolean().optional(),
  name: z.string().min(2).max(80).optional(),
});

export async function GET(req: Request) {
  try {
    const { rep, db } = await verifyRepFromRequest(req);
    const [snap, subsSnap, deskSnap, recentAlertsSnap] = await Promise.all([
      db.collection("reps").orderBy("createdAt", "asc").get(),
      db.collection("pushSubscriptions").get(),
      db.collection("openDeskSubmissions").get(),
      db.collection("alerts").orderBy("createdAt", "desc").limit(100).get(),
    ]);
    const reps: RepProfile[] = snap.docs.map((d) => ({
      uid: d.id,
      ...(d.data() as Omit<RepProfile, "uid">),
    }));

    const subs = subsSnap.docs.map((d) => d.data() as PushSubscriptionRecord);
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

    const deskItems = deskSnap.docs.map((d) => d.data() as OpenDeskSubmission);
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
      return sum + (typeof alert.pushSentCount === "number" ? alert.pushSentCount : 0);
    }, 0);

    return NextResponse.json({
      currentRep: rep,
      reps,
      subscriberCount: subs.length,
      pendingOpenDeskCount: deskPending,
      analytics: {
        totalSubscribers: subs.length,
        allCoursesSubscribers,
        customCourseSubscribers,
        openDesk: {
          total: deskItems.length,
          pending: deskPending,
          replied: deskReplied,
          published: deskPublished,
        },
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
        { error: "Only the Lead Class Rep can add Assistant Reps." },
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

    let userRecord;
    try {
      userRecord = await auth.getUserByEmail(email);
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

    const newRepData: Omit<RepProfile, "uid"> = {
      name,
      email,
      role: "assistant_rep",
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
    const { rep, db } = await verifyRepFromRequest(req);
    if (rep.role !== "lead_rep") {
      return NextResponse.json(
        { error: "Only the Lead Class Rep can update Assistant Reps." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = PatchRepSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
    }

    if (parsed.data.uid === rep.uid && parsed.data.active === false) {
      return NextResponse.json(
        { error: "You cannot deactivate your own Lead Rep account." },
        { status: 400 }
      );
    }

    const updates: Partial<RepProfile> = {};
    if (typeof parsed.data.active === "boolean") updates.active = parsed.data.active;
    if (parsed.data.name) updates.name = parsed.data.name.trim();

    await db.collection("reps").doc(parsed.data.uid).update(updates);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("PATCH /api/reps error:", err);
    return NextResponse.json({ error: "Failed to update rep." }, { status: 500 });
  }
}
