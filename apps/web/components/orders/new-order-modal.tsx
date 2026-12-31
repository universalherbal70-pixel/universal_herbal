"use client";

import { ApiOptions } from "@/components/ui/api-options";
import { useEffect, useRef, useState } from "react";
import { OrderItemFields } from "./order-item-fields";
import { currency } from "@herbal/shared";
import type { BusinessAccount, Customer, Order, PaymentMethod } from "@herbal/types";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { RecordFormDrawer } from "@/components/ui/record-form-drawer";
import { listBusinessAccounts, quoteOrder } from "@/lib/api";


export function NewOrderModal({ onClose, onCreated, initialCustomerId, customerIds, companyId: fixedCompany, related }: {
  companyId?: string; customerIds?: string[]; related?: import("@/components/ui/modal").RelatedRow[];
  onClose: () => void; onCreated: (order: Order) => void; initialCustomerId?: string;
}) {

  const { state, addOrder, hydrated, user } = useCrm();
  const { toast } = useToast();
  const fixedContact = initialCustomerId || (customerIds?.length === 1 ? customerIds[0] : "");
  const [contact, setContact] = useState(fixedContact);
  const [name, setName] = useState("");
  const [configure, setConfigure] = useState(false);
  const [showNote, setShowNote] = useState(true);

  const nameField = useRef<HTMLInputElement>(null);

  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const [companies, setCompanies] = useState<BusinessAccount[]>([]);
  const [company, setCompany] = useState(fixedCompany ?? "");
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [items, setItems] = useState([{ productId: "", quantity: 1 }]);
  const [price, setPrice] = useState<{ items: typeof items; total?: number; error?: string }>();
  useEffect(() => {
    let active = true;
    listBusinessAccounts().then(rows => { if (active) setCompanies(rows.data); },
      () => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [retry]);
  const contacts = state.customers.filter(row => (!customerIds || customerIds.includes(row.id)) &&
    (!initialCustomerId || row.id === initialCustomerId));
  function linked(row: Customer, account: BusinessAccount) {
    const ids = row.contactDetails?.linkedCompanyIds;
    return ids?.length ? ids.includes(account.id) :
      row.company?.trim().toLowerCase() === account.name.trim().toLowerCase();
  }
  const selectedContact = contacts.find(row => row.id === contact);
  const options = companies.filter(row => (!fixedCompany || row.id === fixedCompany) &&
    (!selectedContact || linked(selectedContact, row)));
  const account = options.find(row => row.id === company) ?? (selectedContact && options.length === 1 ? options[0] : undefined);
  const choices = account ? contacts.filter(row => linked(row, account)) : contacts;
  const customerId = choices.find(row => row.id === contact)?.id ?? (account && choices.length === 1 ? choices[0].id : "");
  const complete = items.every(item => item.productId && Number.isInteger(item.quantity) && item.quantity > 0);
  useEffect(() => {
    if (!complete) return;
    let active = true;
    const timer = setTimeout(() => {
      quoteOrder({ items, discount: 0 }).then(
        result => { if (active) setPrice({ items, total: result.total }); },
        cause => { if (active) setPrice({ items, error: cause instanceof Error ? cause.message : "Could not calculate total." }); },
      );
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [items, complete, retry]);
  const pricing = price?.items === items ? price : undefined;
  const amount = pricing?.total != null ? currency(pricing.total) : "";
  const ready = hydrated && account && customerId && amount && name.trim();
  const close = () => { if (!saving) onClose(); };

  async function submit(another: boolean) {
    if (!ready || !account || saving) return;
    setSaving(true);
    setFailure("");
    try {
      const order = await addOrder({
        name: name.trim(), companyId: account.id, customerId, paymentMethod: method, status: "pending",
        items, discount: 0, note: note.trim(),
      });
      toast({ title: "Pending order created", description: order.number });
      if (!another) onCreated(order);
      else {
        setName("");
        setNote("");
        setContact(fixedContact);
        setCompany(fixedCompany ?? "");
        setItems([{ productId: "", quantity: 1 }]);
        setMethod("upi");
        requestAnimationFrame(() => nameField.current?.focus());
      }
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Could not create the order.");
    } finally {
      setSaving(false);
    }
  }

  return <RecordFormDrawer titleText="Create Order" existingText="Existing Sales Orders"
    related={related} busy={saving} onClose={close} disabled={!ready}
    error={failure} allowAnother
    onSubmit={event => {
      event.preventDefault();
      const another = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "another";
      if (ready) void submit(another);
    }}>
    <div className="text-right">
      <button type="button" className="font-semibold text-blue-700 hover:underline" aria-expanded={configure}
        onClick={() => setConfigure(!configure)}>{configure ? "Done" : "Edit this form"}</button>
      {configure && <div className="mt-3 grid gap-2 rounded-xl bg-slate-50 p-4 text-left">
        <label><input type="checkbox" checked={showNote} disabled={!!note} onChange={e => setShowNote(e.target.checked)} /> Show order note</label>
      </div>}
    </div>
    <fieldset disabled={saving} className="grid gap-4 [&_input]:font-normal [&_select]:font-normal">
      <label className="grid gap-1.5">Name *
        <input className="input w-full" ref={nameField} required maxLength={160} value={name} onChange={e => setName(e.target.value)} />
      </label>
      <label className="grid gap-1.5">Pipeline *
        <select className="select w-full" disabled><option>Order Pipeline</option></select>
      </label>
      <label className="grid gap-1.5">Stage *
        <span className="flex min-h-12 items-center rounded-lg border border-neutral-500 px-4">
          <input aria-label="Stage" readOnly value="Open" className="w-16 rounded-md bg-blue-600 py-0.5 text-center text-sm text-white" />
        </span>
      </label>
      <label className="grid gap-1.5">Total Amount
        <input className="input w-full" readOnly value={amount} placeholder="Calculated from products" />
      </label>
      <label className="grid gap-1.5">Owner
        <select className="select w-full" disabled><option>{user?.name || "Current user"}</option></select>
      </label>
      <h3 className="mt-3 border-t border-line pt-7 text-lg font-semibold">Associate Order with</h3>
      <label className="grid gap-1.5">Company *
        <select className="select w-full" required disabled={!!fixedCompany} value={account?.id ?? ""}
          onChange={e => { setCompany(e.target.value); setContact(fixedContact); setFailure(""); }}>
          <option value="">Select company</option>
          {(fixedContact ? options : companies).map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5">Contact *
        <select className="select w-full" required disabled={!!fixedContact} value={customerId}
          onChange={e => { setContact(e.target.value); setFailure(""); }}>
          <option value="">Select contact</option>
          {choices.map(row => <option key={row.id} value={row.id}>{row.name} {row.email}</option>)}
        </select>
      </label>
      {loadError ? <p role="alert">Could not load companies. <button type="button" onClick={() => { setLoadError(false); setRetry(n => n+1); }}>Retry</button></p>
        : account && !choices.length ? <p>Link a contact to this company before creating an order.</p>
        : selectedContact && companies.length > 0 && !options.length ? <p>Link this contact to a company before creating an order.</p> : null}
      <h3 className="border-t border-line pt-5 text-lg font-semibold">Line items</h3>
      <OrderItemFields items={items} setItems={setItems} />
      {pricing?.error ? <p role="alert" className="text-clay">{pricing.error} <button type="button" onClick={() => { setPrice(undefined); setRetry(n => n+1); }}>Retry</button></p>
        : complete && <p aria-live="polite">{amount ? "Total including tax and shipping: " + amount : "Calculating total..."}</p>}
      <label className="grid gap-1.5">Payment method
        <select className="select w-full" value={method} onChange={e => setMethod(e.target.value as PaymentMethod)}>
          <ApiOptions group="orderMethod" />
        </select>
      </label>
      {showNote && <label className="grid gap-1.5">Note
        <textarea className="textarea w-full font-normal" value={note} onChange={e => setNote(e.target.value)} />
      </label>}
    </fieldset>
  </RecordFormDrawer>;
}

export function AddRelatedOrder({ orders, customerIds, companyId }: { companyId?: string; orders: Order[]; customerIds: string[] }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" aria-label="Add sales order" className="text-sm font-semibold text-forest" onClick={() => setOpen(true)}>+ Add</button>
    {open && <NewOrderModal companyId={companyId} customerIds={customerIds} onClose={() => setOpen(false)} onCreated={() => setOpen(false)}
      related={orders.map(row => ({ id: row.id, name: row.number, detail: row.customerName + " \u00b7 " + row.status }))} />}
  </>;
}
