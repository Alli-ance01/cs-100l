import { NextResponse } from "next/server";
import { z } from "zod";
import { RepAuthError, verifyRepFromRequest } from "@/lib/firebase-admin";
import type { RepProfile } from "@/lib/types";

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
    const [snap, subsSnap, newDeskSnap] = await Promise.all([
      db.collection("reps").orderBy("createdAt", "asc").get(),
      db.collection("pushSubscriptions").count().get(),
      db.collection("openDeskSubmissions").where("status", "==", "new").count().get(),
    ]);
    const reps: RepProfile[] = snap.docs.map((d) => ({
      uid: d.id,
      ...(d.data() as Omit<RepProfile, "uid">),
    }));

    return NextResponse.json({
      currentRep: rep,
      reps,
      subscriberCount: subsSnap.data().count,
      pendingOpenDeskCount: newDeskSnap.data().count,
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
