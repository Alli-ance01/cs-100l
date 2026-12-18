import { DEFAULT_COHORT_ID } from "./platform";
import { detectInAppBrowserFromUA, isRunningStandalone } from "./push-client";

export type DeviceType = "mobile" | "tablet" | "desktop";

export interface ParsedDeviceInfo {
  deviceName: string;
  deviceType: DeviceType;
  os: string;
  browser: string;
}

interface NavigatorUAData {
  model?: string;
  platform?: string;
  mobile?: boolean;
  getHighEntropyValues?: (hints: string[]) => Promise<{
    model?: string;
    platform?: string;
    platformVersion?: string;
  }>;
}

const DEVICE_ID_KEY = "csdesk_device_id_v1";
const INSTALLED_STICKY_KEY = "csdesk_installed_v1";
const SESSION_COUNTED_KEY = "csdesk_session_pinged_v1";

export function parseDeviceInfoFromUA(
  ua: string,
  highEntropy?: { model?: string; platform?: string }
): ParsedDeviceInfo {
  const inApp = detectInAppBrowserFromUA(ua);

  // Detect browser
  let browser = "Browser";
  if (inApp) {
    browser = inApp === "an in-app browser" ? "In-App WebView" : `${inApp} In-App`;
  } else if (/SamsungBrowser/i.test(ua)) {
    browser = "Samsung Internet";
  } else if (/EdgA?|EdgiOS/i.test(ua)) {
    browser = "Edge";
  } else if (/OPR|Opera/i.test(ua)) {
    browser = "Opera";
  } else if (/FxiOS|Firefox/i.test(ua)) {
    browser = "Firefox";
  } else if (/CriOS|Chrome/i.test(ua)) {
    browser = "Chrome";
  } else if (/Safari/i.test(ua)) {
    browser = "Safari";
  }

  // Detect OS
  let os = "Other";
  if (/iPhone|iPad|iPod/i.test(ua)) {
    os = "iOS";
  } else if (/Android/i.test(ua)) {
    os = "Android";
  } else if (/Windows/i.test(ua) || highEntropy?.platform === "Windows") {
    os = "Windows";
  } else if (/Macintosh|Mac OS X/i.test(ua) || highEntropy?.platform === "macOS") {
    os = "macOS";
  } else if (/Linux/i.test(ua) || highEntropy?.platform === "Linux") {
    os = "Linux";
  }

  // Detect device type
  let deviceType: DeviceType = "desktop";
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    deviceType = "tablet";
  } else if (/iPhone|iPod|Mobile|Android/i.test(ua)) {
    deviceType = "mobile";
  }

  // Best-effort device name / model
  const entropyModel = highEntropy?.model?.trim();
  let model = "";

  if (entropyModel && entropyModel.toLowerCase() !== "k") {
    model = entropyModel;
  } else if (/iPhone/i.test(ua)) {
    const iosMatch = ua.match(/OS (\d+)[_\d]*/i);
    model = iosMatch ? `iPhone (iOS ${iosMatch[1]})` : "iPhone";
  } else if (/iPad/i.test(ua)) {
    model = "iPad";
  } else if (/Android/i.test(ua)) {
    const androidMatch = ua.match(/Android\s+[\d.]+;\s*([^;)]+?)(?:\s+Build\/|\))/i);
    const rawModel = androidMatch?.[1]?.trim() || "";
    // Ignore Chrome's UA-reduced placeholder "K"
    if (rawModel && rawModel !== "K" && !/^wv$/i.test(rawModel)) {
      model = rawModel;
    } else {
      model = deviceType === "tablet" ? "Android Tablet" : "Android Phone";
    }
  } else if (os === "Windows") {
    model = "Windows PC";
  } else if (os === "macOS") {
    model = "Mac";
  } else if (os === "Linux") {
    model = "Linux PC";
  } else {
    model = "Unknown Device";
  }

  const deviceName = `${model} · ${browser}`;
  return { deviceName, deviceType, os, browser };
}

function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.length >= 12) return existing;
    const next =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, next);
    return next;
  } catch {
    return `ephemeral-${Date.now()}`;
  }
}

export async function sendDeviceTelemetryPing(options: {
  cohortId?: string;
  forceInstalled?: boolean;
  isNewVisit?: boolean;
}): Promise<void> {
  if (typeof window === "undefined") return;
  // Don't skew student analytics when visiting /hq
  if (window.location.pathname.startsWith("/hq")) return;

  const deviceId = getOrCreateDeviceId();
  const ua = window.navigator.userAgent || "";

  let highEntropy: { model?: string; platform?: string } | undefined;
  try {
    const uaData = (navigator as Navigator & { userAgentData?: NavigatorUAData })
      .userAgentData;
    if (uaData?.getHighEntropyValues) {
      const vals = await uaData.getHighEntropyValues(["model", "platform"]);
      highEntropy = { model: vals.model, platform: vals.platform };
    }
  } catch {
    // Ignore unsupported high-entropy hints
  }

  const parsed = parseDeviceInfoFromUA(ua, highEntropy);

  let stickyInstalled = false;
  try {
    if (options.forceInstalled || isRunningStandalone()) {
      window.localStorage.setItem(INSTALLED_STICKY_KEY, "1");
      stickyInstalled = true;
    } else {
      stickyInstalled = window.localStorage.getItem(INSTALLED_STICKY_KEY) === "1";
    }
  } catch {
    stickyInstalled = Boolean(options.forceInstalled || isRunningStandalone());
  }

  let pushEnabled = false;
  try {
    if (
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      const reg = await navigator.serviceWorker.getRegistration("/");
      if (reg) {
        const sub = await reg.pushManager.getSubscription();
        pushEnabled = Boolean(sub);
      }
    }
  } catch {
    // ignore push check error
  }

  let countVisit = Boolean(options.isNewVisit);
  if (!countVisit) {
    try {
      if (window.sessionStorage.getItem(SESSION_COUNTED_KEY) !== "1") {
        window.sessionStorage.setItem(SESSION_COUNTED_KEY, "1");
        countVisit = true;
      }
    } catch {
      countVisit = false;
    }
  }

  await fetch("/api/analytics/ping", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      deviceId,
      deviceName: parsed.deviceName,
      deviceType: parsed.deviceType,
      os: parsed.os,
      browser: parsed.browser,
      installed: stickyInstalled,
      pushEnabled,
      cohortId: options.cohortId || DEFAULT_COHORT_ID,
      countVisit,
    }),
    keepalive: true,
  }).catch(() => undefined);
}
