"use client";

import { useCallback, useEffect, useState } from "react";
import { callAdmin as callAdminApi } from "@/lib/adminApi";
import AdminUserWorkouts from "./AdminUserWorkouts";

const callAdmin = (body: Record<string, unknown>) =>
  callAdminApi<{ users?: User[]; user?: User; deletedUser?: string }>(body);

type User = {
  id: string;
  email: string;
  createdAt: string;
  lastSignInAt: string | null;
  confirmed: boolean;
  isAdmin: boolean;
  paused: boolean;
};

type Mode = "create" | "invite";

const input =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-ink focus:ring-2 focus:ring-ink/15 dark:border-zinc-700 dark:bg-zinc-900";

function when(iso: string | null) {
  return iso
    ? new Date(iso).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Never";
}

/**
 * Admin-only "Users" view: lists every account, adds new ones, resets passwords, pauses and
 * deletes, through the admin-users Edge Function (the service-role key stays on the server).
 * The function refuses to delete an account with workouts or PT bookings.
 */
export default function AdminUsers({ myId }: { myId: string }) {
  const [users, setUsers] = useState<User[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [mode, setMode] = useState<Mode>("create");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [viewing, setViewing] = useState<User | null>(null);
  const [roleBusy, setRoleBusy] = useState<string | null>(null); // user id being changed
  const [roleMessage, setRoleMessage] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<string | null>(null); // user id
  const [resetting, setResetting] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState("");

  function openReset(u: User | null) {
    setResetting(u);
    setNewPassword("");
    setRoleMessage(null);
  }

  async function resetPassword(e: React.FormEvent) {
    e.preventDefault();
    const u = resetting;
    if (!u) return;
    setRoleBusy(u.id);
    setRoleMessage(null);
    try {
      const data = await callAdmin({
        action: "reset-password",
        userId: u.id,
        password: newPassword,
      });
      setUsers(
        (list) =>
          list?.map((x) => (x.id === u.id && data.user ? data.user : x)) ??
          list,
      );
      openReset(null);
      setRoleMessage({
        ok: true,
        text: `New password set for ${u.email}. They were signed out everywhere. Share it with them privately.`,
      });
    } catch (e) {
      setRoleMessage({
        ok: false,
        text: `Couldn't reset the password of ${u.email}: ${(e as Error).message}`,
      });
    } finally {
      setRoleBusy(null);
    }
  }

  async function setPaused(u: User, paused: boolean) {
    setRoleBusy(u.id);
    setRoleMessage(null);
    try {
      const data = await callAdmin({
        action: "set-paused",
        userId: u.id,
        paused,
      });
      setUsers(
        (list) =>
          list?.map((x) => (x.id === u.id && data.user ? data.user : x)) ??
          list,
      );
      setRoleMessage({
        ok: true,
        text: paused
          ? `Paused ${u.email}. They can't sign in until you resume them.`
          : `Resumed ${u.email}. They can sign in again.`,
      });
    } catch (e) {
      setRoleMessage({
        ok: false,
        text: `Couldn't ${paused ? "pause" : "resume"} ${u.email}: ${(e as Error).message}`,
      });
    } finally {
      setRoleBusy(null);
    }
  }

  async function deleteUser(u: User) {
    setRoleBusy(u.id);
    setRoleMessage(null);
    try {
      await callAdmin({ action: "delete-user", userId: u.id });
      setUsers((list) => list?.filter((x) => x.id !== u.id) ?? list);
      if (viewing?.id === u.id) setViewing(null);
      if (resetting?.id === u.id) openReset(null);
      setRoleMessage({ ok: true, text: `Deleted ${u.email}.` });
    } catch (e) {
      setRoleMessage({
        ok: false,
        text: `Couldn't delete ${u.email}: ${(e as Error).message}`,
      });
    } finally {
      setConfirmDelete(null);
      setRoleBusy(null);
    }
  }

  async function changeRole(u: User, role: "admin" | "user") {
    setRoleBusy(u.id);
    setRoleMessage(null);
    try {
      const data = await callAdmin({ action: "set-role", userId: u.id, role });
      setUsers(
        (list) =>
          list?.map((x) => (x.id === u.id && data.user ? data.user : x)) ??
          list,
      );
      setRoleMessage({
        ok: true,
        text: `${u.email} is now ${role === "admin" ? "an Admin" : "a User"}.`,
      });
    } catch (e) {
      setRoleMessage({
        ok: false,
        text: `Couldn't change the role: ${(e as Error).message}`,
      });
    } finally {
      setRoleBusy(null);
    }
  }

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const data = await callAdmin({ action: "list" });
      setUsers(data.users ?? []);
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    // Fetching on mount is the point of this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await callAdmin(
        mode === "create"
          ? { action: "create", email, password }
          : { action: "invite", email },
      );
      setNotice(
        mode === "create"
          ? `Added ${data.user?.email}. They can sign in now.`
          : `Invitation sent to ${data.user?.email}.`,
      );
      setEmail("");
      setPassword("");
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-[320px_minmax(0,1fr)]">
        <section
          aria-labelledby="add-user-heading"
          className="min-w-0 space-y-3 self-start rounded-lg border border-line bg-surface p-4"
        >
          <h2
            id="add-user-heading"
            className="font-display text-xl uppercase tracking-wide"
          >
            Add a user
          </h2>
          <div
            role="group"
            aria-label="How to add"
            className="inline-flex overflow-hidden rounded-md border border-zinc-300 text-xs dark:border-zinc-700"
          >
            {(
              [
                ["create", "Set a password"],
                ["invite", "Email an invite"],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => {
                  setMode(m);
                  setError("");
                  setNotice("");
                }}
                className={`px-3 py-1.5 ${
                  mode === m
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={add} className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-zinc-500">Email</span>
              <input
                type="email"
                required
                autoComplete="off"
                className={input}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            {mode === "create" && (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-zinc-500">
                  Password (at least 6 characters)
                </span>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  className={input}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            )}
            <p className="text-xs text-zinc-500">
              {mode === "create"
                ? "The account is ready at once. Share the password with them privately."
                : "Supabase emails them a link to finish signing up."}
            </p>

            {error && (
              <p
                role="alert"
                className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
              >
                {error}
              </p>
            )}
            {notice && (
              <p
                role="status"
                className="rounded-md border border-line bg-surface px-3 py-2 text-sm"
              >
                {notice}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-md bg-ink px-4 py-2 text-sm font-medium text-on-ink hover:bg-ink/80 disabled:opacity-50"
            >
              {busy
                ? "Please wait…"
                : mode === "create"
                  ? "Add user"
                  : "Send invite"}
            </button>
          </form>
        </section>

        <section aria-labelledby="users-heading" className="min-w-0 space-y-3">
          <div className="flex items-center justify-between">
            <h2
              id="users-heading"
              className="font-display text-xl uppercase tracking-wide"
            >
              Users{users ? ` (${users.length})` : ""}
            </h2>
            <button
              type="button"
              onClick={load}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              ↻ Refresh
            </button>
          </div>

          {loadError && (
            <p
              role="alert"
              className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
            >
              Couldn&apos;t load users: {loadError}
            </p>
          )}
          {!users && !loadError && (
            <p className="text-sm text-zinc-500">Loading users…</p>
          )}
          {roleMessage && (
            <p
              role={roleMessage.ok ? "status" : "alert"}
              className={
                roleMessage.ok
                  ? "rounded-md border border-line px-3 py-2 text-sm"
                  : "rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
              }
            >
              {roleMessage.text}
            </p>
          )}

          {resetting && (
            <form
              onSubmit={resetPassword}
              className="space-y-3 rounded-lg border border-line bg-surface p-4"
            >
              <label className="block space-y-1">
                <span className="text-sm font-medium">
                  New password for {resetting.email}
                </span>
                {/* Shown as typed: the admin has to pass it on. */}
                <input
                  key={resetting.id}
                  type="text"
                  required
                  minLength={6}
                  autoFocus
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className={input}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </label>
              <p className="text-xs text-zinc-500">
                At least 6 characters. Their old password stops working and they
                are signed out everywhere.
              </p>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={roleBusy === resetting.id}
                  className="rounded-md bg-ink px-4 py-2 text-sm font-medium text-on-ink hover:bg-ink/80 disabled:opacity-50"
                >
                  {roleBusy === resetting.id ? "Saving…" : "Set password"}
                </button>
                <button
                  type="button"
                  disabled={roleBusy === resetting.id}
                  onClick={() => openReset(null)}
                  className="rounded-md border border-zinc-300 px-4 py-2 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {users && (
            <div className="relative overflow-x-auto rounded-lg border border-line bg-surface">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-zinc-500">
                  <tr className="border-b border-line">
                    <th className="px-3 py-2 font-medium">Email</th>
                    <th className="px-3 py-2 font-medium">Role</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Joined</th>
                    <th className="px-3 py-2 font-medium">Last sign-in</th>
                    <th className="px-3 py-2 font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr
                      key={u.id}
                      className="border-b border-line last:border-0"
                    >
                      <td className="px-3 py-2">{u.email}</td>
                      <td className="px-3 py-2">
                        <select
                          aria-label={`Role of ${u.email}`}
                          value={u.isAdmin ? "admin" : "user"}
                          disabled={u.id === myId || roleBusy === u.id}
                          title={
                            u.id === myId
                              ? "You can't change your own role"
                              : "Choose this account's role"
                          }
                          onChange={(e) =>
                            changeRole(u, e.target.value as "admin" | "user")
                          }
                          className={`rounded-md border px-2 py-1 text-xs disabled:opacity-60 ${
                            u.isAdmin
                              ? "border-ink bg-ink font-medium text-on-ink"
                              : "border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-900"
                          }`}
                        >
                          <option value="admin">Admin</option>
                          <option value="user">User</option>
                        </select>
                        {u.id === myId && (
                          <span className="ml-1 text-[11px] text-zinc-500">
                            (you)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-zinc-500">
                        {u.paused ? (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                            Paused
                          </span>
                        ) : u.confirmed ? (
                          "Active"
                        ) : (
                          "Invited"
                        )}
                      </td>
                      <td className="px-3 py-2 text-zinc-500">
                        {when(u.createdAt)}
                      </td>
                      <td className="px-3 py-2 text-zinc-500">
                        {when(u.lastSignInAt)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <button
                          type="button"
                          aria-pressed={viewing?.id === u.id}
                          onClick={() =>
                            setViewing(viewing?.id === u.id ? null : u)
                          }
                          className="rounded-md border border-zinc-300 px-2.5 py-1 text-xs hover:bg-zinc-100 aria-pressed:bg-ink aria-pressed:text-on-ink dark:border-zinc-700 dark:hover:bg-zinc-800"
                        >
                          Workouts
                        </button>
                        {u.id !== myId && !u.isAdmin && (
                          <button
                            type="button"
                            disabled={roleBusy === u.id}
                            onClick={() => openReset(u)}
                            title="Set a new password for this account"
                            className="ml-1 rounded-md border border-zinc-300 px-2.5 py-1 text-xs hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800 disabled:opacity-40"
                          >
                            Reset password
                          </button>
                        )}
                        {u.id !== myId && (!u.isAdmin || u.paused) && (
                          <button
                            type="button"
                            disabled={roleBusy === u.id}
                            onClick={() => setPaused(u, !u.paused)}
                            title={
                              u.paused
                                ? "Let this account sign in again"
                                : "Stop this account from signing in. Their data stays."
                            }
                            className="ml-1 rounded-md border border-amber-400 px-2.5 py-1 text-xs text-amber-800 hover:bg-amber-50 disabled:opacity-40 dark:border-amber-700 dark:text-amber-300 dark:hover:bg-amber-950/40"
                          >
                            {u.paused ? "Resume" : "Pause"}
                          </button>
                        )}
                        {u.id !== myId && !u.isAdmin && (
                          <span className="ml-1 inline-flex gap-1">
                            {confirmDelete === u.id ? (
                              <>
                                <button
                                  type="button"
                                  disabled={roleBusy === u.id}
                                  onClick={() => deleteUser(u)}
                                  className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-40"
                                >
                                  {roleBusy === u.id
                                    ? "Deleting…"
                                    : "Yes, delete user"}
                                </button>
                                <button
                                  type="button"
                                  disabled={roleBusy === u.id}
                                  onClick={() => setConfirmDelete(null)}
                                  className="rounded-md border border-zinc-300 px-2.5 py-1 text-xs hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                                >
                                  Keep
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(u.id)}
                                title="Delete this account. Only accounts with no workouts and no PT bookings can be deleted."
                                className="rounded-md border border-red-300 px-2.5 py-1 text-xs text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                              >
                                Delete
                              </button>
                            )}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
      {viewing && (
        <AdminUserWorkouts
          key={viewing.id}
          userId={viewing.id}
          email={viewing.email}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}
