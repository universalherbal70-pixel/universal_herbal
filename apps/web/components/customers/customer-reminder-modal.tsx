"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { createCustomerReminder } from "@/lib/api";

export function CustomerReminderModal({ customerId, customerName, onClose }: {
  customerId: string;
  customerName: string;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [message, setMessage] = useState("");
  const [remindAt, setRemindAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    const due = remindAt ? new Date(remindAt) : null;
    if (due && !(due.getTime() > Date.now())) {
      setError("Choose a reminder time in the future.");
      return;
    }

    setError("");
    setSaving(true);
    try {
      const result = await createCustomerReminder({ customerId, message: message.trim(), remindAt: due?.toISOString() });
      if (result.status === "scheduled") {
        toast({
          title: "Reminder scheduled",
          description: new Date(result.remindAt).toLocaleString(),
        });
      } else {
        toast({ title: "Reminder added to unread notifications" });
      }
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the reminder.");
      setSaving(false);
    }
  };

  return (
    <Modal open size="sm" title="Add customer reminder" description={customerName} onClose={() => {
      if (!saving) onClose();
    }}>
      <form className="space-y-4" onSubmit={submit}>
        <label className="block text-sm font-semibold text-ink">
          Reminder
          <textarea className="textarea mt-1 block w-full" value={message} maxLength={500} required
            onChange={(event) => setMessage(event.target.value)} placeholder="Call about the next order" />
        </label>
        <label className="block text-sm font-semibold text-ink">
          Remind me at
          <input type="datetime-local" className="input mt-1 block w-full" value={remindAt}
            onChange={(event) => setRemindAt(event.target.value)} aria-describedby="reminder-time-help" />
        </label>
        <p id="reminder-time-help" className="text-xs text-muted">Uses your device’s time zone. Leave blank to notify yourself now.</p>
        {error ? <p role="alert" className="text-sm text-clay">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" disabled={saving} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving || !message.trim()}>
            {saving ? "Saving…" : remindAt ? "Schedule reminder" : "Add reminder"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
