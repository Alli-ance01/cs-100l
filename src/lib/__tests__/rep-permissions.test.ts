import { describe, expect, it } from "vitest";
import { resolveRepPermissions } from "../rep-permissions";

describe("resolveRepPermissions", () => {
  it("always grants full permissions to lead_rep regardless of flags", () => {
    const perms = resolveRepPermissions({
      role: "lead_rep",
      permissions: {
        canManageSetup: false,
        canSendPush: false,
        canManageOpenDesk: false,
        canDeleteContent: false,
      },
    });
    expect(perms).toEqual({
      canManageSetup: true,
      canSendPush: true,
      canManageOpenDesk: true,
      canDeleteContent: true,
    });
  });

  it("defaults unset assistant_rep flags to true for backwards compatibility", () => {
    const perms = resolveRepPermissions({
      role: "assistant_rep",
    });
    expect(perms).toEqual({
      canManageSetup: true,
      canSendPush: true,
      canManageOpenDesk: true,
      canDeleteContent: true,
    });
  });

  it("respects granular restrictions configured for assistant_rep", () => {
    const perms = resolveRepPermissions({
      role: "assistant_rep",
      permissions: {
        canManageSetup: false,
        canDeleteContent: false,
      },
    });
    expect(perms).toEqual({
      canManageSetup: false,
      canSendPush: true,
      canManageOpenDesk: true,
      canDeleteContent: false,
    });
  });
});
