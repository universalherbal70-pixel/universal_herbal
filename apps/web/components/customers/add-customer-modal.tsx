"use client";

import { useState, type FormEvent } from "react";
import { Check, Loader2 } from "lucide-react";
import { customerTypeLabels, customerTypes, type Customer, type CustomerStatus, type CustomerType } from "@herbal/types";
import type { AddCustomerInput } from "@/lib/crm-store";
import { customerSchema } from "@herbal/validations";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";

interface AddCustomerModalProps {
  open: boolean;
  onClose: () => void;
  customer?: Customer;
  onCreateOrder?: (customerId: string) => void;
  accountMode?: boolean;
}

const editableCustomerSchema = customerSchema.partial();

export function AddCustomerModal({ open, onClose, customer, onCreateOrder, accountMode = false }: AddCustomerModalProps) {
  const { addCustomer, updateCustomer } = useCrm();
  const { toast } = useToast();
  const [type, setType] = useState<CustomerType>(customer?.type ?? "retail");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const close = () => {
    if (saving) return;
    setErrors({});
    onClose();
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const createOrder = submitter instanceof HTMLButtonElement && submitter.value === "create-order";
    const formData = new FormData(event.currentTarget);
    const company = String(formData.get("company") ?? "");
    const website = String(formData.get("website") ?? "").trim();
    const input: AddCustomerInput = {
      name: String(formData.get("name") ?? ""),
      company: accountMode ? company.trim() : company,
      ...(website || customer?.website ? { website } : {}),
      email: String(formData.get("email") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      type,
      status: String(formData.get("status") ?? "new") as CustomerStatus,
      city: String(formData.get("city") ?? ""),
      state: String(formData.get("state") ?? ""),
      tags: String(formData.get("tags") ?? "")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      notes: String(formData.get("notes") ?? ""),
    };

    if (accountMode && !input.company) {
      setErrors({ company: "Enter the account name." });
      return;
    }

    const changed = customer
      ? Object.fromEntries(Object.entries(input).filter(([key, value]) =>
          JSON.stringify(value) !== JSON.stringify(customer[key as keyof Customer] ?? ""),
        ))
      : input;
    const parsed = (customer ? editableCustomerSchema : customerSchema).safeParse(changed);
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
    setErrors({});
    try {
      let createdId: string | undefined;
      if (customer) {
        const patch: Partial<AddCustomerInput> = Object.fromEntries(
          Object.entries(parsed.data).filter(([key]) => Object.hasOwn(changed, key)),
        );
        for (const key of ["line1", "postalCode", "country"] as const) {
          const value = String(formData.get(key) ?? "").trim();
          if (value !== customer.address[key]) patch[key] = value;
        }
        if (Object.keys(patch).length) await updateCustomer(customer.id, patch);
      } else {
        createdId = (await addCustomer(input)).id;
      }
      setErrors({});
      setType("retail");
      toast({
        title: customer ? "Customer updated" : accountMode ? "Account created" : "Customer added",
        description: input.name,
      });
      onClose();
      if (createdId && createOrder) onCreateOrder?.(createdId);
    } catch (caught) {
      setErrors({ form: caught instanceof Error ? caught.message : "Could not save the customer." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={customer ? "Edit customer" : accountMode ? "Create account" : "Add a customer"}
      description={customer?.name}
      size="md"
      footer={
        <>
          <button type="button" onClick={close} className="btn-ghost">
            Cancel
          </button>
          <button type="submit" form="add-customer-form" disabled={saving} className="btn-primary">
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            {saving ? "Saving…" : accountMode ? "Save account" : "Save customer"}
          </button>
          {!customer && onCreateOrder ? (
            <button type="submit" form="add-customer-form" value="create-order" disabled={saving} className="btn-secondary">
              Save and create order
            </button>
          ) : null}
        </>
      }
    >
      <form id="add-customer-form" onSubmit={(event) => void submit(event)} className="space-y-4">
        {errors.form ? <p role="alert" className="text-sm text-clay">{errors.form}</p> : null}
        <Field label="Customer type" error={errors.type}>
          <select className="select" value={type} onChange={(event) => setType(event.target.value as CustomerType)}>
            {customerTypes.map((id) => <option key={id} value={id}>{customerTypeLabels[id]}</option>)}
          </select>
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={accountMode ? "Contact name" : "Full name"} error={errors.name}>
            <input name="name" className="input" placeholder="Full name" defaultValue={customer?.name} autoFocus />
          </Field>
          <Field label={accountMode ? "Account name" : "Company / clinic"} error={errors.company}>
            <input name="company" className="input" placeholder="Company or clinic" defaultValue={customer?.company} required={accountMode} />
          </Field>
          <Field label="Website" error={errors.website}>
            <input name="website" type="url" className="input" placeholder="https://example.com" defaultValue={customer?.website} />
          </Field>
          <Field label="Email" error={errors.email}>
            <input name="email" type="email" className="input" placeholder="name@company.com" defaultValue={customer?.email} />
          </Field>
          <Field label="Phone" error={errors.phone}>
            <input name="phone" className="input" placeholder="Phone number" defaultValue={customer?.phone} />
          </Field>
          <Field label="City" error={errors.city}>
            <input name="city" className="input" placeholder="City" defaultValue={customer?.city} />
          </Field>
          <Field label="State" error={errors.state}>
            <input name="state" className="input" placeholder="State" defaultValue={customer?.state} />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Status" error={errors.status}>
            <select name="status" className="select" defaultValue={customer?.status ?? "new"}>
              <option value="new">New</option>
              <option value="active">Active</option>
              <option value="vip">VIP</option>
              <option value="at-risk">At risk</option>
              <option value="inactive">Inactive</option>
            </select>
          </Field>
          <Field label="Tags" error={errors.tags}>
            <input name="tags" className="input" placeholder="Separate tags with commas" defaultValue={customer?.tags.join(", ")} />
          </Field>
        </div>

        {customer ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Street address">
              <input name="line1" className="input" defaultValue={customer.address.line1} />
            </Field>
            <Field label="Postal code">
              <input name="postalCode" className="input" defaultValue={customer.address.postalCode} />
            </Field>
            <Field label="Country">
              <input name="country" className="input" defaultValue={customer.address.country} />
            </Field>
          </div>
        ) : null}
        <Field label="Notes" error={errors.notes}>
          <textarea name="notes" className="textarea" placeholder="Customer notes" defaultValue={customer?.notes} />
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
