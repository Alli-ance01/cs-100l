import { NextResponse } from "next/server";
import { z } from "zod";
import { configureVapid, sendHighUrgencyPush } from "@/lib/web-push-server";

export const maxDuration = 30;

const TestPushSchema = z.object({
  subscription: z.object({
    endpoint: z.string().url(),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }),
  }),
});

export async function POST(req: Request) {
  try {
    const vapid = configureVapid();
    if (!vapid.ok) {
      return NextResponse.json({ error: vapid.reason }, { status: 503 });
    }

    const body = await req.json();
    const parsed = TestPushSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid push subscription." }, { status: 400 });
    }

    const result = await sendHighUrgencyPush(parsed.data.subscription, {
      title: "CS 100L Alerts Active",
      body: "Instant venue changes & class cancellation alerts are working on this device!",
      url: "/",
      tag: `cs100l-test-${Date.now()}`,
      urgent: true,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          error: `Push service rejected notification (${result.statusCode || "error"}): ${result.message}`,
          statusCode: result.statusCode,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/push/test error:", err);
    return NextResponse.json({ error: "Failed to send test alert." }, { status: 500 });
  }
}
