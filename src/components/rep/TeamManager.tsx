"use client";

import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from "firebase/auth";
import {
  KeyRound,
  Loader2,
  Phone,
  Save,
  SlidersHorizontal,
  Trash2,
  UserCog,
  UserPlus,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Toggle } from "@/components/ui/Toggle";
import { getFriendlyErrorMessage } from "@/lib/errors";
import { getFirebaseClient } from "@/lib/firebase-client";
import {
  DEFAULT_ASSISTANT_PERMISSIONS,
  resolveRepPermissions,
} from "@/lib/rep-permissions";
import type { RepPermissions, RepProfile } from "@/lib/types";

interface TeamManagerProps {
  currentRep: RepProfile;
  reps: RepProfile[];
  getIdToken: () => Promise<string>;
  onRefresh: () => Promise<void>;
}

const INPUT_CLS =
  "w-full rounded-xl border border-slate-300/90 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function TeamManager({
  currentRep,
  reps,
  getIdToken,
  onRefresh,
}: TeamManagerProps) {
  const toast = useToast();
  const isLead = currentRep.role === "lead_rep";

  // Self-profile state
  const [myName, setMyName] = useState(currentRep.name);
  const [myTitle, setMyTitle] = useState(currentRep.title || "");
  const [myPhone, setMyPhone] = useState(currentRep.phone || "");
  const [myBio, setMyBio] = useState(currentRep.bio || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");

  // Self password change (collapsible)
  const [showPasswordBox, setShowPasswordBox] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newSelfPassword, setNewSelfPassword] = useState("");
  const [changingPass, setChangingPass] = useState(false);
  const [passError, setPassError] = useState("");

  // Lead-only: Add Assistant Rep modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addName, setAddName] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addTitle, setAddTitle] = useState("Assistant Course Rep");
  const [addPassword, setAddPassword] = useState("");
  const [addPerms, setAddPerms] = useState<RepPermissions>({
    ...DEFAULT_ASSISTANT_PERMISSIONS,
  });
  const [addingBusy, setAddingBusy] = useState(false);
  const [addError, setAddError] = useState("");

  // Lead-only: Manage Assistant Rep modal
  const [managingRep, setManagingRep] = useState<RepProfile | null>(null);
  const [mName, setMName] = useState("");
  const [mTitle, setMTitle] = useState("");
  const [mPhone, setMPhone] = useState("");
  const [mBio, setMBio] = useState("");
  const [mActive, setMActive] = useState(true);
  const [mPerms, setMPerms] = useState<RepPermissions>({
    ...DEFAULT_ASSISTANT_PERMISSIONS,
  });
  const [mResetPassword, setMResetPassword] = useState("");
  const [savingManage, setSavingManage] = useState(false);
  const [manageError, setManageError] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removingBusy, setRemovingBusy] = useState(false);

  const [togglingUid, setTogglingUid] = useState<string | null>(null);

  useEffect(() => {
    if (!addModalOpen && !managingRep) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (addModalOpen && !addingBusy) setAddModalOpen(false);
        if (managingRep && !savingManage && !removingBusy) setManagingRep(null);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [addModalOpen, addingBusy, managingRep, savingManage, removingBusy]);

  const handleSaveMyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError("");
    setSavingProfile(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/reps", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          uid: currentRep.uid,
          name: myName.trim(),
          title: myTitle.trim(),
          phone: myPhone.trim(),
          bio: myBio.trim(),
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Could not update profile.");
      toast.success("Your profile has been updated!");
      await onRefresh();
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Failed to update profile.");
      setProfileError(msg);
      toast.error(msg);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangeMyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getFirebaseClient();
    const user = client?.auth.currentUser;
    if (!user || !user.email) {
      setPassError("Please sign in again to change your password.");
      return;
    }
    if (newSelfPassword.length < 6) {
      setPassError("New password must be at least 6 characters.");
      return;
    }

    setPassError("");
    setChangingPass(true);
    try {
      const cred = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, cred);
      await updatePassword(user, newSelfPassword);
      setCurrentPassword("");
      setNewSelfPassword("");
      setShowPasswordBox(false);
      toast.success("Password changed successfully!");
    } catch (err) {
      const msg = getFriendlyErrorMessage(
        err,
        "Check your current password and try again."
      );
      setPassError(msg);
      toast.error(msg);
    } finally {
      setChangingPass(false);
    }
  };

  const handleAddRep = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError("");
    setAddingBusy(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/reps", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: addName.trim(),
          email: addEmail.trim(),
          title: addTitle.trim() || undefined,
          password: addPassword || undefined,
          permissions: addPerms,
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Could not add rep.");
      toast.success(`Added ${addName.trim()} to the team!`);
      setAddName("");
      setAddEmail("");
      setAddTitle("Assistant Course Rep");
      setAddPassword("");
      setAddPerms({ ...DEFAULT_ASSISTANT_PERMISSIONS });
      setAddModalOpen(false);
      await onRefresh();
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Failed to add rep.");
      setAddError(msg);
      toast.error(msg);
    } finally {
      setAddingBusy(false);
    }
  };

  const openManageModal = (target: RepProfile) => {
    setManagingRep(target);
    setMName(target.name);
    setMTitle(target.title || "");
    setMPhone(target.phone || "");
    setMBio(target.bio || "");
    setMActive(target.active);
    setMPerms(resolveRepPermissions(target));
    setMResetPassword("");
    setManageError("");
    setConfirmRemove(false);
  };

  const handleSaveManage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingRep) return;
    setManageError("");
    setSavingManage(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/reps", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          uid: managingRep.uid,
          name: mName.trim(),
          title: mTitle.trim(),
          phone: mPhone.trim(),
          bio: mBio.trim(),
          active: mActive,
          permissions: mPerms,
          ...(mResetPassword.trim() ? { newPassword: mResetPassword.trim() } : {}),
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Could not update rep.");
      toast.success(
        mResetPassword.trim()
          ? `Updated ${mName.trim()} & reset their password.`
          : `Updated ${mName.trim()}'s account.`
      );
      setManagingRep(null);
      await onRefresh();
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Failed to save changes.");
      setManageError(msg);
      toast.error(msg);
    } finally {
      setSavingManage(false);
    }
  };

  const handleRemoveRep = async () => {
    if (!managingRep) return;
    if (!confirmRemove) {
      setConfirmRemove(true);
      setTimeout(() => setConfirmRemove(false), 3500);
      return;
    }
    setRemovingBusy(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/reps", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ uid: managingRep.uid }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Could not remove rep.");
      toast.success(`Removed ${managingRep.name} from Course Reps.`);
      setManagingRep(null);
      await onRefresh();
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Failed to remove rep.");
      setManageError(msg);
      toast.error(msg);
    } finally {
      setRemovingBusy(false);
    }
  };

  const handleToggleActive = async (target: RepProfile, nextActive: boolean) => {
    setTogglingUid(target.uid);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/reps", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          uid: target.uid,
          active: nextActive,
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Could not update rep.");
      toast.success(
        nextActive ? `Reactivated ${target.name}.` : `Paused access for ${target.name}.`
      );
      await onRefresh();
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Failed to update access."));
    } finally {
      setTogglingUid(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* MY PROFILE CARD — Clean & identical experience for both Lead Rep & Assistant Rep */}
      <section className="cs-surface rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 font-mono text-xs font-bold text-amber-400 dark:bg-amber-400/15 dark:text-amber-300">
              {getInitials(myName || currentRep.name)}
            </div>
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                <UserCog className="h-4 w-4 text-amber-500" />
                My Profile
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Shown on your class updates, notices, library uploads, and OpenDesk replies.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowPasswordBox((v) => !v);
              setPassError("");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]"
          >
            <KeyRound className="h-3.5 w-3.5 text-amber-500" />
            {showPasswordBox ? "Hide Password" : "Change Password"}
          </button>
        </div>

        <form onSubmit={handleSaveMyProfile} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Display Name
              </label>
              <input
                type="text"
                value={myName}
                onChange={(e) => setMyName(e.target.value)}
                placeholder="Your full name"
                className={INPUT_CLS}
                required
                minLength={2}
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Role Title (optional)
              </label>
              <input
                type="text"
                value={myTitle}
                onChange={(e) => setMyTitle(e.target.value)}
                placeholder={isLead ? "e.g. Lead Class Rep" : "e.g. Assistant Class Rep"}
                className={INPUT_CLS}
                maxLength={60}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                WhatsApp / Phone (optional)
              </label>
              <input
                type="tel"
                value={myPhone}
                onChange={(e) => setMyPhone(e.target.value)}
                placeholder="e.g. 0801 234 5678"
                className={INPUT_CLS}
                maxLength={30}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Short Note (optional)
              </label>
              <input
                type="text"
                value={myBio}
                onChange={(e) => setMyBio(e.target.value)}
                placeholder="e.g. Reach out for LMS issues or course materials"
                className={INPUT_CLS}
                maxLength={200}
              />
            </div>
          </div>

          {profileError ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
              {profileError}
            </p>
          ) : null}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="truncate font-mono text-[11px] text-slate-400 dark:text-slate-500">
              {currentRep.email}
            </span>
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
            >
              {savingProfile ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {savingProfile ? "Saving..." : "Save Profile"}
            </button>
          </div>
        </form>

        {/* Collapsible Self Password Change */}
        {showPasswordBox ? (
          <form
            onSubmit={handleChangeMyPassword}
            className="animate-page-enter mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-white/[0.07]"
          >
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Update Your Sign-In Password
            </h4>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <PasswordInput
                value={currentPassword}
                onChange={setCurrentPassword}
                autoComplete="current-password"
                placeholder="Current password"
                required
              />
              <PasswordInput
                value={newSelfPassword}
                onChange={setNewSelfPassword}
                autoComplete="new-password"
                placeholder="New password (min 6 chars)"
                required
              />
            </div>

            {passError ? (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                {passError}
              </p>
            ) : null}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={changingPass}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
              >
                {changingPass ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                {changingPass ? "Updating..." : "Update Password"}
              </button>
            </div>
          </form>
        ) : null}
      </section>

      {/* COURSE REP TEAM DIRECTORY — Clean directory for ACR; discreet full controls for Lead Rep */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Course Rep Team ({reps.length})
          </h3>

          {isLead ? (
            <button
              type="button"
              onClick={() => {
                setAddError("");
                setAddModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-95 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Add Rep
            </button>
          ) : null}
        </div>

        <div className="space-y-2.5">
          {reps.map((r) => {
            const isSelfCard = r.uid === currentRep.uid;
            const roleLabel =
              r.title || (r.role === "lead_rep" ? "Lead Class Rep" : "Assistant Rep");

            return (
              <div
                key={r.uid}
                className={`cs-surface flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 transition ${
                  !r.active ? "opacity-65" : ""
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 font-mono text-xs font-bold text-slate-700 dark:bg-white/[0.06] dark:text-amber-300">
                    {getInitials(r.name)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {r.name}
                      </span>
                      {isSelfCard ? (
                        <span className="rounded-md bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                          You
                        </span>
                      ) : null}
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">
                        {roleLabel}
                      </span>
                      {isLead && !r.active ? (
                        <span className="rounded-md bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                          Paused
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="truncate">{r.email}</span>
                      {r.phone ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                          <Phone className="h-3 w-3" />
                          {r.phone}
                        </span>
                      ) : null}
                    </div>

                    {r.bio ? (
                      <p className="mt-1 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                        {r.bio}
                      </p>
                    ) : null}
                  </div>
                </div>

                {isLead && !isSelfCard && r.role !== "lead_rep" ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openManageModal(r)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]"
                      title="Manage rep profile, access & password"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 text-amber-500" />
                      <span className="hidden sm:inline">Manage</span>
                    </button>

                    <Toggle
                      size="sm"
                      checked={r.active}
                      loading={togglingUid === r.uid}
                      onChange={(next) => handleToggleActive(r, next)}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* LEAD-ONLY MODAL: ADD ASSISTANT REP */}
      {isLead && addModalOpen ? (
        <div
          className="animate-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => !addingBusy && setAddModalOpen(false)}
        >
          <form
            onSubmit={handleAddRep}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-enter cs-surface max-h-[90vh] w-full max-w-lg space-y-3.5 overflow-y-auto rounded-t-3xl p-5 shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <UserPlus className="h-4 w-4 text-amber-500" />
                Add Assistant Course Rep
              </h3>
              <button
                type="button"
                disabled={addingBusy}
                onClick={() => setAddModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                placeholder="Full Name"
                className={INPUT_CLS}
                required
              />
              <input
                type="email"
                value={addEmail}
                onChange={(e) => setAddEmail(e.target.value)}
                placeholder="Email address"
                className={INPUT_CLS}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={addTitle}
                onChange={(e) => setAddTitle(e.target.value)}
                placeholder="Role Title (e.g. Assistant Rep)"
                className={INPUT_CLS}
              />
              <PasswordInput
                value={addPassword}
                onChange={setAddPassword}
                autoComplete="new-password"
                placeholder="Initial password (min 6 chars)"
              />
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/[0.08] dark:bg-slate-950/60">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Access Controls (Lead Rep Only)
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <Toggle
                  size="sm"
                  checked={addPerms.canManageSetup}
                  onChange={(v) => setAddPerms((p) => ({ ...p, canManageSetup: v }))}
                  label="Timetable & Venues Setup"
                />
                <Toggle
                  size="sm"
                  checked={addPerms.canSendPush}
                  onChange={(v) => setAddPerms((p) => ({ ...p, canSendPush: v }))}
                  label="Send Push Alerts"
                />
                <Toggle
                  size="sm"
                  checked={addPerms.canManageOpenDesk}
                  onChange={(v) => setAddPerms((p) => ({ ...p, canManageOpenDesk: v }))}
                  label="OpenDesk Inbox"
                />
                <Toggle
                  size="sm"
                  checked={addPerms.canDeleteContent}
                  onChange={(v) => setAddPerms((p) => ({ ...p, canDeleteContent: v }))}
                  label="Delete Content"
                />
              </div>
            </div>

            {addError ? (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                {addError}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={addingBusy}
                onClick={() => setAddModalOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addingBusy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
              >
                {addingBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                {addingBusy ? "Adding..." : "Add Assistant Rep"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* LEAD-ONLY MODAL: MANAGE ASSISTANT REP */}
      {isLead && managingRep ? (
        <div
          className="animate-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => !savingManage && !removingBusy && setManagingRep(null)}
        >
          <form
            onSubmit={handleSaveManage}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-enter cs-surface max-h-[90vh] w-full max-w-lg space-y-3.5 overflow-y-auto rounded-t-3xl p-5 shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Manage {managingRep.name}
                </h3>
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {managingRep.email}
                </p>
              </div>
              <button
                type="button"
                disabled={savingManage || removingBusy}
                onClick={() => setManagingRep(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={mName}
                onChange={(e) => setMName(e.target.value)}
                placeholder="Display Name"
                className={INPUT_CLS}
                required
                minLength={2}
              />
              <input
                type="text"
                value={mTitle}
                onChange={(e) => setMTitle(e.target.value)}
                placeholder="Role Title"
                className={INPUT_CLS}
                maxLength={60}
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="tel"
                value={mPhone}
                onChange={(e) => setMPhone(e.target.value)}
                placeholder="WhatsApp / Phone"
                className={INPUT_CLS}
                maxLength={30}
              />
              <input
                type="text"
                value={mBio}
                onChange={(e) => setMBio(e.target.value)}
                placeholder="Short bio / note"
                className={INPUT_CLS}
                maxLength={200}
              />
            </div>

            {/* Discreet Access Controls */}
            <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/[0.08] dark:bg-slate-950/60">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Access Controls
                </span>
                <Toggle
                  size="sm"
                  checked={mActive}
                  onChange={setMActive}
                  label={mActive ? "Active" : "Paused"}
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 border-t border-slate-200/60 pt-2.5 dark:border-white/[0.06] sm:grid-cols-2">
                <Toggle
                  size="sm"
                  checked={mPerms.canManageSetup}
                  onChange={(v) => setMPerms((p) => ({ ...p, canManageSetup: v }))}
                  label="Timetable & Venues Setup"
                />
                <Toggle
                  size="sm"
                  checked={mPerms.canSendPush}
                  onChange={(v) => setMPerms((p) => ({ ...p, canSendPush: v }))}
                  label="Send Push Alerts"
                />
                <Toggle
                  size="sm"
                  checked={mPerms.canManageOpenDesk}
                  onChange={(v) => setMPerms((p) => ({ ...p, canManageOpenDesk: v }))}
                  label="OpenDesk Inbox"
                />
                <Toggle
                  size="sm"
                  checked={mPerms.canDeleteContent}
                  onChange={(v) => setMPerms((p) => ({ ...p, canDeleteContent: v }))}
                  label="Delete Content"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Reset Password (optional — leave blank to keep unchanged)
              </label>
              <PasswordInput
                value={mResetPassword}
                onChange={setMResetPassword}
                autoComplete="new-password"
                placeholder="New password (min 6 chars)"
              />
            </div>

            {manageError ? (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                {manageError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-white/[0.07]">
              <button
                type="button"
                disabled={removingBusy || savingManage}
                onClick={handleRemoveRep}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  confirmRemove
                    ? "bg-rose-600 text-white"
                    : "text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                }`}
              >
                {removingBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                {confirmRemove ? "Confirm Remove?" : "Remove Rep"}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingManage || removingBusy}
                  onClick={() => setManagingRep(null)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingManage || removingBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
                >
                  {savingManage ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  {savingManage ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
