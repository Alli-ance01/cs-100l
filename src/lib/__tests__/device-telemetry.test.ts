import { describe, expect, it } from "vitest";
import { parseDeviceInfoFromUA } from "../device-telemetry";

describe("device telemetry UA & model parsing", () => {
  it("uses high-entropy Android model when available", () => {
    const info = parseDeviceInfoFromUA(
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36",
      { model: "SM-A546E", platform: "Android" }
    );
    expect(info).toEqual({
      deviceName: "SM-A546E · Chrome",
      deviceType: "mobile",
      os: "Android",
      browser: "Chrome",
    });
  });

  it("ignores Chrome reduced UA placeholder K when high-entropy model is unavailable", () => {
    const info = parseDeviceInfoFromUA(
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36"
    );
    expect(info.deviceName).toBe("Android Phone · Chrome");
    expect(info.os).toBe("Android");
    expect(info.deviceType).toBe("mobile");
  });

  it("parses iPhone Safari and Samsung Internet cleanly", () => {
    const ios = parseDeviceInfoFromUA(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1"
    );
    expect(ios.deviceName).toBe("iPhone (iOS 18) · Safari");
    expect(ios.os).toBe("iOS");
    expect(ios.deviceType).toBe("mobile");

    const samsung = parseDeviceInfoFromUA(
      "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36"
    );
    expect(samsung.deviceName).toBe("SM-S918B · Samsung Internet");
    expect(samsung.browser).toBe("Samsung Internet");
  });
});
