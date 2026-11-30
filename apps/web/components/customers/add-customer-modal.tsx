"use client";

import { useState } from "react";
import { Check, Loader2, Store, Stethoscope, Truck, HeartHandshake } from "lucide-react";
import type { CustomerType } from "@herbal/types";
import { customerSchema } from "@herbal/validations";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

interface AddCustomerModalProps {
  open: boolean;
  onClose: () => void;
}

const types: Array<{ id: CustomerType; label: string; icon: React.ReactNode }> = [
  { id: "retail", label: "Retail", icon: <Store className="size-3.5" /> },
  { id: "clinic", label: "Clinic", icon: <Stethoscope className="size-3.5" /> },
  { id: "distributor", label: "Distributor", icon: <Truck className="size-3.5" /> },
  { id: "wellness", label: "Wellness", icon: <HeartHandshake className="size-3.5" /> },
];

export function AddCustomerModal({ open, onClose }: AddCustomerModalProps) {
  const { addCustomer } = useCrm();
  const { toast } = useToast();
  const [type, setType] = useState<CustomerType>("retail");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const close = () => {
    if (saving) return;
    setErrors({});
    onClose();
  };

  const submit = (formData: FormData) => {
    const input = {
      name: String(formData.get("name") ?? ""),
      company: String(formData.get("company") ?? ""),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      type,
      status: String(formData.get("status") ?? "new") as "active" | "vip" | "at-risk" | "new" | "inactive",
      city: String(formData.get("city") ?? ""),
      state: String(formData.get("state") ?? ""),
      tags: String(formData.get("tags") ?? "")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      notes: String(formData.get("notes") ?? ""),
    };

    const parsed = customerSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    setSaving(true);
    window.setTimeout(() => {
      addCustomer(parsed.data as Parameters<typeof addCustomer>[0]);
      setSaving(false);
      setErrors({});
      setType("retail");
      toast({
        title: "Customer added",
        description: `${parsed.data.name} is now part of your herbal community.`,
      });
      onClose();
    }, 450);
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Add a customer"
      description="A new relationship starts with a name and a little care."
      size="md"
      footer={
        <>
          <button type="button" onClick={close} className="btn-ghost">
            Cancel
          </button>
          <button type="submit" form="add-customer-form" disabled={saving} className="btn-primary">
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            {saving ? "Saving…" : "Save customer"}
          </button>
        </>
      }
    >
      <form id="add-customer-form" action={submit} className="space-y-4">
        <div>
          <span className="label">Customer type</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {types.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setType(item.id)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-[11.5px] font-semibold transition-all",
                  type === item.id
                    ? "border-forest bg-forest text-cream shadow-sm"
                    : "border-line bg-surface text-ink-soft hover:border-emerald/30",
                )}
              >
                {item.icon} {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name" error={errors.name}>
            <input name="name" className="input" placeholder="Full name" autoFocus />
          </Field>
          <Field label="Company / clinic" error={errors.company}>
            <input name="company" className="input" placeholder="Company or clinic" />
          </Field>
          <Field label="Email" error={errors.email}>
            <input name="email" type="email" className="input" placeholder="name@company.com" />
          </Field>
          <Field label="Phone" error={errors.phone}>
            <input name="phone" className="input" placeholder="Phone number" />
          </Field>
          <Field label="City" error={errors.city}>
            <input name="city" className="input" placeholder="City" />
          </Field>
          <Field label="State" error={errors.state}>
            <input name="state" className="input" placeholder="State" />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Status" error={errors.status}>
            <select name="status" className="select" defaultValue="new">
              <option value="new">New</option>
              <option value="active">Active</option>
              <option value="vip">VIP</option>
              <option value="at-risk">At risk</option>
              <option value="inactive">Inactive</option>
            </select>
          </Field>
          <Field label="Tags" error={errors.tags}>
            <input name="tags" className="input" placeholder="Separate tags with commas" />
          </Field>
        </div>

        <Field label="Notes" error={errors.notes}>
          <textarea name="notes" className="textarea" placeholder="Anything worth remembering…" />
        </Field>
      </form>
    </Modal>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-[10.5px] font-medium text-clay">{error}</span> : null}
    </label>
  );
}
