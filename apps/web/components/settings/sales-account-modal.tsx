"use client";

import { managedRoleLabels } from "@/lib/managed-roles";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { createManagedAccount } from "@/lib/api";

const roleOptions = Object.entries(managedRoleLabels).filter(([role]) => role !== "sales_finance");
type RoleSelection = Exclude<keyof typeof managedRoleLabels, "sales_finance">;

export function SalesAccountModal({ onClose, onCreated }: {
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const selection = String(form.get("role") ?? "sales") as RoleSelection;
    setSaving(true);
    setError("");
    try {
      const account = await createManagedAccount({
        name: String(form.get("name")).trim(),
        email: String(form.get("email")).trim(),
        password: String(form.get("password")),
        role: selection,
      });
      onClose();
      toast({ title: "Account created", description: `${account.email} (${managedRoleLabels[selection]})` });
      void onCreated();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the account.");
      setSaving(false);
    }
  };

  return (
    <Modal open title="Add workspace account" size="sm" onClose={() => {
      if (!saving) onClose();
    }}>
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm font-semibold">
          Full name
          <input className="input mt-1 block w-full" name="name" autoComplete="off" required minLength={2} maxLength={80} />
        </label>
        <label className="block text-sm font-semibold">
          Work email
          <input className="input mt-1 block w-full" name="email" type="email" autoComplete="off" required />
        </label>
        <label className="block text-sm font-semibold">
          Role
          <select className="input mt-1 block w-full" name="role" defaultValue="sales">
            {roleOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-muted">Sales Executives can create leads and deals, move stages, update notes and add or import new products. Other listed roles are view-only.</span>
        </label>
        <label className="block text-sm font-semibold">
          Initial password
          <input className="input mt-1 block w-full" name="password" type="password" autoComplete="new-password" required minLength={6} maxLength={72} />
        </label>
        {error ? <p role="alert" className="text-sm text-clay">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={saving} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Creating..." : "Create account"}</button>
        </div>
      </form>
    </Modal>
  );
}
