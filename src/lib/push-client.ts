import type { InstallPlatform } from "@/components/InstallAppModal";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type PushDeviceStatus =
  | "checking"
  | "unsupported"
  | "ios_install"
  | "prompt"
  | "enabled"
  | "denied";

export const PUSH_UPDATED_EVENT = "csdesk:push-updated";

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
let installCaptureInitialized = false;
const installListeners = new Set<(e: BeforeInstallPromptEvent | null) => void>();

function notifyInstallListeners() {
  installListeners.forEach((cb) => cb(deferredInstallPrompt));
}

export function initInstallPromptCapture(): void {
  if (typeof window === "undefined" || installCaptureInitialized) return;
  installCaptureInitialized = true;

  window.addEventListener("beforeinstallprompt", (e: Event) => {
    e.preventDefault();
    deferredInstallPrompt = e as BeforeInstallPromptEvent;
    notifyInstallListeners();
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    notifyInstallListeners();
  });
}

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredInstallPrompt;
}

export function subscribeInstallPrompt(
  cb: (e: BeforeInstallPromptEvent | null) => void
): () => void {
  installListeners.add(cb);
  return () => {
    installListeners.delete(cb);
  };
}

export async function triggerNativeInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (!deferredInstallPrompt) return "unavailable";
  await deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  if (choice.outcome === "accepted") {
    deferredInstallPrompt = null;
    notifyInstallListeners();
  }
  return choice.outcome;
}

export function detectInstallPlatformFromUA(ua: string): InstallPlatform {
  if (/iPad|iPhone|iPod/.test(ua)) return "ios";
  if (/SamsungBrowser/i.test(ua)) return "samsung";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

export function detectInAppBrowserFromUA(ua: string): string | null {
  if (/WhatsApp/i.test(ua)) return "WhatsApp";
  if (/Instagram/i.test(ua)) return "Instagram";
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return "Facebook";
  if (/Telegram/i.test(ua)) return "Telegram";
  if (/Snapchat/i.test(ua)) return "Snapchat";
  if (/Twitter|X-Client/i.test(ua)) return "X";
  // Generic Android WebView (often used by WhatsApp / campus chat apps)
  if (/; wv\)/i.test(ua)) return "an in-app browser";
  return null;
}

export function isRunningStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in window.navigator &&
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true)
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const cleaned = base64String.trim().replace(/^["']|["']$/g, "");
  const padding = "=".repeat((4 - (cleaned.length % 4)) % 4);
  const base64 = (cleaned + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export interface PushSubscriptionScope {
  cohortId?: string;
  facultyId?: string;
}

export async function detectDevicePushStatus(
  courseIds: string[] | null,
  syncExisting = true,
  scope?: PushSubscriptionScope
): Promise<PushDeviceStatus> {
  if (typeof window === "undefined") return "checking";

  const platform = detectInstallPlatformFromUA(window.navigator.userAgent);
  const standalone = isRunningStandalone();

  if (platform === "ios" && !standalone) {
    return "ios_install";
  }

  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    return "unsupported";
  }

  if (Notification.permission === "denied") {
    return "denied";
  }

  try {
    let reg = await navigator.serviceWorker.getRegistration("/");
    if (!reg) {
      reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    }
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      if (syncExisting) {
        await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subscription: sub.toJSON(),
            courseIds,
            ...(scope?.cohortId ? { cohortId: scope.cohortId } : {}),
            ...(scope?.facultyId ? { facultyId: scope.facultyId } : {}),
          }),
        }).catch(() => undefined);
      }
      return "enabled";
    }
    return "prompt";
  } catch {
    return "prompt";
  }
}

export async function subscribeDeviceToPush(
  courseIds: string[] | null,
  scope?: PushSubscriptionScope
): Promise<{ status: "enabled" | "denied" }> {
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!vapidKey) {
    throw new Error("Push alerts are not configured on this server yet.");
  }

  const perm = await Notification.requestPermission();
  if (perm !== "granted") {
    window.dispatchEvent(new Event(PUSH_UPDATED_EVENT));
    return { status: "denied" };
  }

  let reg = await navigator.serviceWorker.getRegistration("/");
  if (!reg) {
    reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  }
  await navigator.serviceWorker.ready;

  const existing = await reg.pushManager.getSubscription();
  if (existing) {
    await existing.unsubscribe().catch(() => undefined);
  }

  const subscription = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
  });

  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      subscription: subscription.toJSON(),
      courseIds,
      ...(scope?.cohortId ? { cohortId: scope.cohortId } : {}),
      ...(scope?.facultyId ? { facultyId: scope.facultyId } : {}),
    }),
  });

  if (!res.ok) {
    await subscription.unsubscribe().catch(() => undefined);
    const raw = await res.text();
    const json = raw ? JSON.parse(raw) : {};
    throw new Error(json.error || "Could not enable alerts on this device.");
  }

  window.dispatchEvent(new Event(PUSH_UPDATED_EVENT));
  return { status: "enabled" };
}

export async function unsubscribeDeviceFromPush(): Promise<void> {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    await fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    });
    await sub.unsubscribe();
  }
  window.dispatchEvent(new Event(PUSH_UPDATED_EVENT));
}
