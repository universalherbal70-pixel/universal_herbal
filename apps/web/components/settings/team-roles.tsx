"use client";
import { hasAdminAccess } from "@herbal/types";

import { managedRoleLabels } from "@/lib/managed-roles";

import { useEffect, useState } from "react";
import type { User } from "@herbal/types";
import { Pencil, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { useCrm } from "@/lib/crm-store";
import { deleteManagedAccount, renameManagedAccount, listManagedAccounts } from "@/lib/api";

const roleLabel = { admin: "Admin", ...managedRoleLabels };

export function TeamRoles({ onChanged }: { onChanged?: () => Promise<void> }) {
  const { user } = useCrm();
  const canManage = hasAdminAccess(user?.role) && !!onChanged;
  const [action, setAction] = useState<{ account: User; kind: "rename" | "delete" }>();
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const [accounts, setAccounts] = useState<User[]>();
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    listManagedAccounts().then(
      (result) => { if (mounted) setAccounts(result); },
      (cause) => { if (mounted) setError(cause instanceof Error ? cause.message : "Could not load team accounts."); },
    );
    return () => { mounted = false; };
  }, []);

  async function submit(form: FormData) {
    if (!action || !canManage || saving) return;
    const { account, kind } = action;
    const name = String(form.get("name") ?? "").trim();
    if (kind === "rename" && name.length < 2) {
      setFailure("Enter at least two characters.");
      return;
    }
    setSaving(true);
    setFailure("");
    try {
      if (kind === "rename") {
        const updated = await renameManagedAccount(account.id, name);
        setAccounts(rows => rows?.map(row => row.id === account.id ? updated : row)
          .sort((a, b) => a.name.localeCompare(b.name)));
      } else {
        await deleteManagedAccount(account.id);
        setAccounts(rows => rows?.filter(row => row.id !== account.id));
      }
      setAction(undefined);
      void onChanged?.();
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Could not update this account.");
    } finally {
      setSaving(false);
    }
  }

  return <div className="space-y-3">
    {error && <p role="alert" className="text-sm text-rose">{error}</p>}
    {!accounts && !error && <p role="status" className="text-sm text-muted">Loading team accounts...</p>}
    {accounts?.length === 0 && <p className="text-sm text-muted">No workspace accounts yet.</p>}
    <ul className="divide-y divide-line">
      {accounts?.map((account) => (
        <li key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0 flex-1 break-words"><p className="text-sm font-semibold">{account.name}</p><p className="text-xs text-muted">{account.email}</p></div>
          <span className="chip bg-mint text-forest">{roleLabel[account.role] ?? account.role}</span>
          {canManage && account.id !== user?.id && account.role !== "admin" && (
            <div className="flex items-center gap-1">
              <button type="button" title="Edit name" aria-label={`Edit name for ${account.name}`}
                className="rounded-lg p-2 text-forest hover:bg-mint"
                onClick={() => { setFailure(""); setAction({ account, kind: "rename" }); }}>
                <Pencil className="size-4" />
              </button>
              <button type="button" title="Delete account" aria-label={`Delete account for ${account.name}`}
                className="rounded-lg p-2 text-red-700 hover:bg-red-50"
                onClick={() => { setFailure(""); setAction({ account, kind: "delete" }); }}>
                <Trash2 className="size-4" />
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
    {canManage && action && (
      <Modal open size="sm" onClose={() => { if (!saving) setAction(undefined); }}
        title={action.kind === "rename" ? "Edit account name" : "Delete account?"}>
        <form className="space-y-4" onSubmit={event => {
          event.preventDefault();
          void submit(new FormData(event.currentTarget));
        }}>
          <p className="break-words text-sm text-muted">{action.account.email}</p>
          {action.kind === "rename" ? (
            <label className="block text-sm font-semibold">Account name
              <input className="input mt-1 w-full" name="name" required minLength={2} maxLength={80}
                defaultValue={action.account.name} disabled={saving} />
            </label>
          ) : (
            <p className="text-sm">Permanently delete <strong>{action.account.name}</strong>? They will lose access. Their email campaigns, signatures and data jobs will transfer to you. Other assigned records will become unassigned. This cannot be undone.</p>
          )}
          {failure && <p role="alert" className="text-sm text-red-700">{failure}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" disabled={saving} onClick={() => setAction(undefined)}>Cancel</button>
            <button type="submit" disabled={saving} className={action.kind === "rename" ? "btn-primary" : "rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white"}>
              {saving ? "Please wait?" : action.kind === "rename" ? "Save name" : "Delete account"}
            </button>
          </div>
        </form>
      </Modal>
    )}
  </div>;
}
