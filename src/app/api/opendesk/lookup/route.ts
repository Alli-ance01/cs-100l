import { NextResponse } from "next/server";
import { z } from "zod";
import { getFirebaseAdmin, isFirebaseAdminConfigured } from "@/lib/firebase-admin";
import type { OpenDeskSubmission } from "@/lib/types";

export const maxDuration = 30;

const LookupSchema = z.object({
  trackingCodes: z.array(z.string().min(4).max(16)).min(1).max(20),
});

export async function POST(req: Request) {
  try {
    if (!isFirebaseAdminConfigured()) {
      return NextResponse.json({ items: [] });
    }

    const body = await req.json();
    const parsed = LookupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid tracking codes." }, { status: 400 });
    }

    const codes = Array.from(
      new Set(parsed.data.trackingCodes.map((c) => c.trim().toUpperCase()))
    ).slice(0, 10);

    const { db } = getFirebaseAdmin();
    const snap = await db
      .collection("openDeskSubmissions")
      .where("trackingCode", "in", codes)
      .get();

    // Return sanitized private view (no internal fields)
    const items = snap.docs
      .map((d) => {
        const data = d.data() as Omit<OpenDeskSubmission, "id">;
        return {
          id: d.id,
          trackingCode: data.trackingCode,
          category: data.category,
          subject: data.subject,
          message: data.message,
          status: data.status,
          isPublic: data.isPublic,
          repReply: data.repReply,
          repliedByName: data.repliedByName,
          repliedAt: data.repliedAt,
          createdAt: data.createdAt,
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return NextResponse.json({ items });
  } catch (err) {
    console.error("POST /api/opendesk/lookup error:", err);
    return NextResponse.json({ error: "Failed to lookup submissions." }, { status: 500 });
  }
}
