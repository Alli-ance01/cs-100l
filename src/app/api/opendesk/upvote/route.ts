import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase-admin";

export const maxDuration = 30;

const UpvoteSchema = z.object({
  id: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    if (!isFirebaseAdminConfigured()) {
      return NextResponse.json({ error: "Server not configured." }, { status: 503 });
    }

    const body = await req.json();
    const parsed = UpvoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid item id." }, { status: 400 });
    }

    const { db } = getFirebaseAdmin();
    const publicRef = db.collection("openDeskPublic").doc(parsed.data.id);
    const snap = await publicRef.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Item not found." }, { status: 404 });
    }

    const submissionId = snap.data()?.submissionId as string | undefined;

    await Promise.all([
      publicRef.update({ upvotes: FieldValue.increment(1) }),
      submissionId
        ? db
            .collection("openDeskSubmissions")
            .doc(submissionId)
            .update({ upvotes: FieldValue.increment(1) })
            .catch(() => undefined)
        : Promise.resolve(),
    ]);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/opendesk/upvote error:", err);
    return NextResponse.json({ error: "Failed to upvote." }, { status: 500 });
  }
}
