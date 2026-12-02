"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { createSalesAccount } from "@/lib/api";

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
    setSaving(true);
    setError("");
    try {
      const account = await createSalesAccount({
        name: String(form.get("name")).trim(),
        email: String(form.get("email")).trim(),
        password: String(form.get("password")),
      });
      onClose();
      toast({ title: "Sales account created", description: account.email });
      void onCreated();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the sales account.");
      setSaving(false);
    }
  };

  return (
    <Modal open title="Add sales account" size="sm" onClose={() => {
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
          Initial password
          <input className="input mt-1 block w-full" name="password" type="password" autoComplete="new-password" required minLength={6} maxLength={72} />
        </label>
        {error ? <p role="alert" className="text-sm text-clay">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={saving} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? "Creating…" : "Create account"}</button>
        </div>
      </form>
    </Modal>
  );
}
