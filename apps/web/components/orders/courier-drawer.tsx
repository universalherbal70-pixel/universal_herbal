"use client";

import { useOptions } from "@/components/ui/api-options";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Truck, X } from "lucide-react";
import type { Order } from "@herbal/types";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { salesOrdersHref } from "@/lib/orders";



type CourierDrawerProps = { onClose: () => void } & (
  | { order: Order; onAssigned?: () => void; dispatchSample?: never }
  | { order: {
      number: string; customerName: string; city: string; courierPartner?: string | null;
      items: { productId: string; name: string; quantity: string }[];
    }; dispatchSample: (partner: string) => Promise<void>; onAssigned?: never }
);

export function CourierDrawer(props: CourierDrawerProps) {
  const couriers = useOptions("courier").map(row => row.value);
  const { order, onClose, onAssigned } = props;
  const { editOrder } = useCrm();
  const { toast } = useToast();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [choice, setSelected] = useState<string>();
  const selected = choice ?? (order.courierPartner && couriers.length
    ? (couriers.includes(order.courierPartner) ? order.courierPartner : "other") : "");

  useEffect(() => {
    const panel = dialog.current;
    panel?.showModal();
    return () => panel?.close();
  }, []);

  function close() {
    if (!pending.current) onClose();
  }

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !selected) return;
    const custom = new FormData(event.currentTarget).get("courier");
    const courierPartner = selected === "other" ? String(custom ?? "").trim() : selected;
    if (!courierPartner) {
      setError("Enter the courier name.");
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (props.dispatchSample) {
        await props.dispatchSample(courierPartner);
        onClose();
        return;
      }
      await editOrder(props.order.id, { courierPartner, status: "shipped" });
      toast({ title: "Order shipped", description: `${order.number} · ${courierPartner}` });
      onClose();
      const href = salesOrdersHref("shipped");
      if (onAssigned) {
        onAssigned();
      } else if (window.location.pathname === "/orders") {
        if (href !== window.location.pathname + window.location.search) window.history.pushState(null, "", href);
      } else {
        router.push(href);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the courier.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="courier-drawer-title" onCancel={(event) => { event.preventDefault(); close(); }}
    className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-surface p-0 text-ink shadow-lift backdrop:bg-forest-deep/35 sm:inset-y-3 sm:right-3 sm:h-[calc(100dvh-1.5rem)] sm:w-[min(30rem,90vw)] sm:rounded-[26px] sm:border sm:border-line">
    <form className="flex h-full flex-col" onSubmit={assign}>
      <header className="flex items-center justify-between gap-4 border-b border-line p-5">
        <div className="flex items-center gap-3">
          <Truck aria-hidden="true" className="size-6 text-forest" />
          <div>
            <h2 id="courier-drawer-title" className="display text-2xl">Assign courier</h2>
            <p className="text-xs text-muted">{order.number} · {order.customerName} · {order.city}</p>
          </div>
        </div>
        <button type="button" className="icon-btn shrink-0" aria-label="Close courier assignment" disabled={busy} onClick={close}>
          <X aria-hidden="true" className="size-4" />
        </button>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-paper/40 p-5">
        <ul className="space-y-1 text-sm text-muted" aria-label="Order items">
          {order.items.map((item, index) => <li key={`${item.productId}-${index}`}>{item.name} × {item.quantity}</li>)}
        </ul>
        <fieldset disabled={busy} className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">Courier partner</legend>
          <div className="grid grid-cols-2 gap-2">
            {[...couriers, "Other courier"].map((name) => {
              const value = name === "Other courier" ? "other" : name;
              return <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm has-checked:border-forest has-checked:bg-mint/40">
                <input type="radio" name="partner" className="accent-forest" required value={value} checked={selected === value}
                  onChange={() => setSelected(value)} />
                {name}
              </label>;
            })}
          </div>
          {selected === "other" && <label className="grid gap-1 text-sm">Courier name
            <input name="courier" className="input" required maxLength={100}
              defaultValue={order.courierPartner && !couriers.includes(order.courierPartner) ? order.courierPartner : ""} />
          </label>}
        </fieldset>
        <p className="text-sm text-muted">{props.dispatchSample ? "Saving the courier moves this sample to Shipped." : "Saving the courier moves this order to Shipped."}</p>
        {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      </div>
      <footer className="flex flex-wrap justify-end gap-2 border-t border-line p-5">
        <button type="button" className="btn-secondary" onClick={close} disabled={busy}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={busy || !selected}>{busy ? "Saving..." : "Save courier"}</button>
      </footer>
    </form>
  </dialog>;
}
