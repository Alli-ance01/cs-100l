import * as webpush from "web-push";

function cleanEnv(raw?: string): string {
  if (!raw) return "";
  let s = raw.trim();
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

export function normalizeVapidSubject(raw?: string): string {
  const cleaned = cleanEnv(raw);
  if (!cleaned) return "mailto:cs100l-rep@example.com";
  if (cleaned.startsWith("mailto:") || cleaned.startsWith("https://")) {
    return cleaned;
  }
  if (cleaned.includes("@")) {
    return `mailto:${cleaned}`;
  }
  return `https://${cleaned}`;
}

export function configureVapid(): { ok: true } | { ok: false; reason: string } {
  const publicKey = cleanEnv(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY);
  const privateKey = cleanEnv(process.env.VAPID_PRIVATE_KEY);
  const subject = normalizeVapidSubject(process.env.VAPID_SUBJECT);

  if (!publicKey || !privateKey) {
    return {
      ok: false,
      reason: "VAPID keys (NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY) are missing on server.",
    };
  }

  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : "Invalid VAPID configuration.",
    };
  }
}

export interface PushPayloadData {
  title: string;
  body: string;
  url: string;
  tag: string;
  urgent?: boolean;
}

export async function sendHighUrgencyPush(
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  payload: PushPayloadData
): Promise<{ ok: true } | { ok: false; statusCode?: number; message: string }> {
  try {
    await webpush.sendNotification(subscription, JSON.stringify(payload), {
      TTL: 3600,
      urgency: "high",
    });
    return { ok: true };
  } catch (err: unknown) {
    const statusCode =
      typeof err === "object" && err !== null && "statusCode" in err
        ? (err as { statusCode?: number }).statusCode
        : undefined;
    const body =
      typeof err === "object" && err !== null && "body" in err
        ? String((err as { body?: unknown }).body || "")
        : "";
    const message = err instanceof Error ? err.message : "Web Push delivery failed.";
    console.error("webpush.sendNotification failed:", { statusCode, message, body });
    return { ok: false, statusCode, message: body ? `${message}: ${body}` : message };
  }
}
