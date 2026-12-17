import type { RepPermissions, RepProfile } from "./types";

export const DEFAULT_ASSISTANT_PERMISSIONS: RepPermissions = {
  canManageSetup: true,
  canSendPush: true,
  canManageOpenDesk: true,
  canDeleteContent: true,
};

/**
 * Resolves effective permissions for a Course Rep.
 * Lead Class Reps always have every capability enabled.
 * Assistant Reps default to `true` for any unset flag for backwards compatibility.
 */
export function resolveRepPermissions(
  rep: Pick<RepProfile, "role" | "permissions"> | null | undefined
): RepPermissions {
  if (!rep || rep.role === "lead_rep") {
    return {
      canManageSetup: true,
      canSendPush: true,
      canManageOpenDesk: true,
      canDeleteContent: true,
    };
  }

  const p = rep.permissions;
  return {
    canManageSetup: p?.canManageSetup ?? DEFAULT_ASSISTANT_PERMISSIONS.canManageSetup,
    canSendPush: p?.canSendPush ?? DEFAULT_ASSISTANT_PERMISSIONS.canSendPush,
    canManageOpenDesk:
      p?.canManageOpenDesk ?? DEFAULT_ASSISTANT_PERMISSIONS.canManageOpenDesk,
    canDeleteContent:
      p?.canDeleteContent ?? DEFAULT_ASSISTANT_PERMISSIONS.canDeleteContent,
  };
}
