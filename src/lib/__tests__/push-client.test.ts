import { describe, expect, it } from "vitest";
import {
  detectInAppBrowserFromUA,
  detectInstallPlatformFromUA,
} from "../push-client";

describe("detectInstallPlatformFromUA", () => {
  it("detects iOS, Samsung Internet, Android Chrome, and Desktop accurately", () => {
    expect(
      detectInstallPlatformFromUA(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1"
      )
    ).toBe("ios");

    expect(
      detectInstallPlatformFromUA(
        "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Chrome/120.0 SamsungBrowser/24.0 Mobile Safari/537.36"
      )
    ).toBe("samsung");

    expect(
      detectInstallPlatformFromUA(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36"
      )
    ).toBe("android");

    expect(
      detectInstallPlatformFromUA(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36"
      )
    ).toBe("desktop");
  });
});

describe("detectInAppBrowserFromUA", () => {
  it("detects WhatsApp, Instagram, Facebook, and Android WebViews", () => {
    expect(detectInAppBrowserFromUA("Mozilla/5.0 WhatsApp/2.24.10")).toBe("WhatsApp");
    expect(detectInAppBrowserFromUA("Mozilla/5.0 Instagram 320.0.0")).toBe("Instagram");
    expect(detectInAppBrowserFromUA("Mozilla/5.0 [FBAN/FBIOS;FBAV/450.0]")).toBe(
      "Facebook"
    );
    expect(
      detectInAppBrowserFromUA(
        "Mozilla/5.0 (Linux; Android 13; SM-A536B Build/TP1A; wv) AppleWebKit/537.36"
      )
    ).toBe("an in-app browser");
  });

  it("returns null for regular Chrome and Safari browsers", () => {
    expect(
      detectInAppBrowserFromUA(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36"
      )
    ).toBeNull();
    expect(
      detectInAppBrowserFromUA(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1"
      )
    ).toBeNull();
  });
});
