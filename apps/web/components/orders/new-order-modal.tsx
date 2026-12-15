"use client";

import { useEffect, useId, useState } from "react";
import { ArrowRight, Check, Loader2, Minus, Package, Plus, Search, ShoppingBag, Trash2 } from "lucide-react";
import type { Order, OrderStatus, PaymentMethod } from "@herbal/types";
import { currency } from "@herbal/shared";
import { orderSchema } from "@herbal/validations";
import { quoteOrder } from "@/lib/api";
import { orderChemicalIdentifiers } from "@/lib/orders";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";
import { Avatar } from "@/components/ui/avatar";
import type { OrderDraft } from "@/lib/crm-store-types";

interface NewOrderModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (order: Order) => void;
  initialCustomerId?: string;
  initialDraft?: OrderDraft;
  onBrowseProducts: (draft: OrderDraft) => void;
}

interface Line {
  productId: string;
  quantity: number;
}

const paymentMethods: Array<{ id: PaymentMethod; label: string }> = [
  { id: "upi", label: "UPI" },
  { id: "card", label: "Card" },
  { id: "bank-transfer", label: "Bank transfer" },
  { id: "cash", label: "Cash" },
  { id: "cod", label: "Cash on delivery" },
];

const statuses: Array<{ id: OrderStatus; label: string }> = [
  { id: "pending", label: "Pending" },
  { id: "confirmed", label: "Confirmed" },
  { id: "packed", label: "Packed" },
];

export function NewOrderModal({ open, onClose, onCreated, initialCustomerId, initialDraft, onBrowseProducts }: NewOrderModalProps) {
  const { state, hydrated, addOrder } = useCrm();
  const { toast } = useToast();
  const customerSearchId = useId();
  const [customerId, setCustomerId] = useState(initialDraft?.customerId ?? initialCustomerId ?? "");
  const [customerSearch, setCustomerSearch] = useState("");
  const [lines, setLines] = useState<Line[]>(initialDraft?.items ?? []);
  const selectedCustomer = state.customers.find((customer) => customer.id === customerId);
  const customerTerm = customerSearch.trim().toLowerCase();
  const matchingCustomers = selectedCustomer ? [] : state.customers.filter((customer) =>
    [customer.name, customer.city, customer.company, customer.email].some((value) => value?.toLowerCase().includes(customerTerm)),
  );

  const [status, setStatus] = useState<OrderStatus>(initialDraft?.status ?? "pending");
  const [method, setMethod] = useState<PaymentMethod>(initialDraft?.paymentMethod ?? "upi");
  const [discount, setDiscount] = useState(initialDraft?.discount ?? "0");
  const [note, setNote] = useState(initialDraft?.note ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [quote, setQuote] = useState<{
    lines: Line[];
    discount: string;
    totals?: Awaited<ReturnType<typeof quoteOrder>>;
    error?: string;
  }>();
  const currentQuote = quote?.lines === lines && quote.discount === discount ? quote : undefined;
  const totals = currentQuote?.totals;

  useEffect(() => {
    if (!open || !lines.length) return;
    const discountValue = Number(discount);
    if (!Number.isInteger(discountValue) || discountValue < 0) return;
    let active = true;
    const timeout = window.setTimeout(() => {
      quoteOrder({ items: lines, discount: discountValue }).then(
        (totals) => { if (active) setQuote({ lines, discount, totals }); },
        (error: unknown) => {
          if (active) setQuote({ lines, discount, error: error instanceof Error ? error.message : "Unable to calculate totals." });
        },
      );
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [open, lines, discount]);

  const changeQuantity = (productId: string, delta: number) => {
    setLines((current) =>
      current
        .map((line) =>
          line.productId === productId
            ? { ...line, quantity: Math.max(0, line.quantity + delta) }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
  };

  const close = () => {
    if (saving) return;
    setErrors({});
    onClose();
  };

  const submit = async () => {
    if (saving || !selectedCustomer || !totals) return;
    const parsed = orderSchema.safeParse({
      customerId: selectedCustomer.id,
      items: lines,
      status,
      paymentMethod: method,
      discount: Number(discount) || 0,
      note,
    });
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
    try {
      const order = await addOrder(parsed.data);
      setErrors({});
      setLines([]);
      setDiscount("0");
      setNote("");
      toast({
        title: "Order placed",
        description: `${order.customerName} · ${currency(order.total)}`,
      });
      onClose();
      onCreated?.(order);
    } catch (caught) {
      setErrors({ form: caught instanceof Error ? caught.message : "Could not place the order." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="New Sales Order"
      size="lg"
      footer={
        <>
          <button type="button" onClick={close} className="btn-ghost">
            Cancel
          </button>
          <button type="button" onClick={() => void submit()} disabled={saving || !totals || !selectedCustomer} className="btn-primary">
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            {saving ? "Placing…" : totals ? `Place order · ${currency(totals.total)}` : "Place order"}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {errors.form ? <p role="alert" className="text-sm text-clay">{errors.form}</p> : null}
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4">
              <section className="rounded-2xl border border-line bg-surface p-4">
                <div className="min-w-0">
                  {selectedCustomer ? (
                    <>
                      <span className="label">Customer</span>
                      <div className="flex items-center gap-2.5 rounded-2xl border border-emerald/20 bg-mint/35 px-3 py-2">
                        <Avatar initials={selectedCustomer.initials} name={selectedCustomer.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink">{selectedCustomer.name}</p>
                          <p className="truncate text-xs text-muted">{[selectedCustomer.city, selectedCustomer.company].filter(Boolean).join(" · ")}</p>
                        </div>
                        <button type="button" className="btn-ghost shrink-0 text-xs" disabled={saving}
                          onClick={() => { setCustomerId(""); setCustomerSearch(""); }}>
                          Change
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <label htmlFor={customerSearchId} className="label">Customer</label>
                      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
                        <div className="relative border-b border-line/70">
                          <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                          <input id={customerSearchId} type="search" placeholder="Search by name, city or email"
                            className="w-full bg-transparent py-3 pl-9 pr-3 text-sm text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald"
                            value={customerSearch} onChange={(event) => setCustomerSearch(event.target.value)} />
                        </div>
                        {matchingCustomers.length ? (
                          <ul aria-label="Matching customers" className="scroll-thin max-h-40 divide-y divide-line/60 overflow-y-auto">
                            {matchingCustomers.map((customer) => (
                              <li key={customer.id}>
                                <button type="button" className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-mint/35 focus-visible:bg-mint/35"
                                  onClick={() => setCustomerId(customer.id)}>
                                  <Avatar initials={customer.initials} name={customer.name} size="sm" />
                                  <span className="min-w-0">
                                    <span className="block truncate text-sm font-semibold text-ink">{customer.name}</span>
                                    <span className="block truncate text-xs text-muted">{[customer.city, customer.company || customer.email].filter(Boolean).join(" · ")}</span>
                                  </span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p role="status" className="px-3 py-3 text-xs text-muted">{hydrated ? "No matching customers." : "Loading customers…"}</p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </section>

              <section className="overflow-hidden rounded-2xl border border-line bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 px-4 py-3">
                  <h3 className="text-sm font-bold text-ink">Order items</h3>
                  <button type="button" className="btn-secondary text-xs" disabled={saving}
                    onClick={() => onBrowseProducts({ customerId, items: lines, status, paymentMethod: method, discount, note })}>
                    Browse catalogue <ArrowRight className="size-3.5" />
                  </button>
                </div>
                {lines.length ? (
                  <ul className="divide-y divide-line/70">
                    {lines.map((line) => {
                      const product = state.products.find((item) => item.id === line.productId);
                      const name = product?.name ?? "Unavailable product";
                      const identifiers = orderChemicalIdentifiers(product);
                      return (
                        <li key={line.productId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                          <div className="min-w-0 flex-1">
                            <p className="break-words text-sm font-semibold text-ink">{name}</p>
                            {product ? <p className="text-xs text-muted">{[product.sku, identifiers, `${currency(product.price)} each`].filter(Boolean).join(" ? ")}</p> : null}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button type="button" className="icon-btn size-7" aria-label={`Remove one ${name}`}
                              onClick={() => changeQuantity(line.productId, -1)}><Minus className="size-3" /></button>
                            <span className="min-w-5 text-center text-xs font-bold tabular-nums">{line.quantity}</span>
                            <button type="button" className="icon-btn size-7" aria-label={`Add one ${name}`}
                              disabled={!product || product.status === "archived" || line.quantity >= product.stock}
                              onClick={() => changeQuantity(line.productId, 1)}><Plus className="size-3" /></button>
                            <button type="button" className="icon-btn size-7 text-clay" aria-label={`Remove ${name}`}
                              onClick={() => setLines((current) => current.filter((item) => item.productId !== line.productId))}>
                              <Trash2 className="size-3" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="flex items-center gap-3 px-4 py-5 text-sm text-muted">
                    <Package aria-hidden="true" className="size-5 text-emerald" />
                    No products selected
                  </div>
                )}
              </section>
          </div>

          <aside className="space-y-4 rounded-2xl border border-line/75 bg-paper/35 p-4">
            <h3 className="text-sm font-bold text-ink">Checkout</h3>
            <label className="block">
              <span className="label">Payment method</span>
              <select
                value={method}
                onChange={(event) => setMethod(event.target.value as PaymentMethod)}
                className="select"
              >
                {paymentMethods.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Initial status</span>
                <select
                  value={status}
                  onChange={(event) => setStatus(event.target.value as OrderStatus)}
                  className="select"
                >
                  {statuses.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label">Discount (₹)</span>
                <input
                  value={discount}
                  onChange={(event) => setDiscount(event.target.value.replace(/\D/g, ""))}
                  inputMode="numeric"
                  className="input"
                  placeholder="0"
                />
              </label>
            </div>

            <label className="block">
              <span className="label">Note</span>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className="textarea min-h-[70px]"
                placeholder="Delivery instructions, gift wrap, credit terms…"
              />
            </label>

            <div className="rounded-2xl bg-forest p-4 text-cream">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11.5px] font-bold text-cream">
                  <ShoppingBag className="size-3.5" /> Order summary
                </span>
                <span className="text-[10.5px] text-cream/70">
                  {lines.reduce((sum, line) => sum + line.quantity, 0)} items
                </span>
              </div>
              {totals ? <dl className="mt-2 space-y-1 text-[11px] text-cream/80">
                <div className="flex justify-between">
                  <dt>Subtotal</dt>
                  <dd className="font-semibold tabular">{currency(totals.subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Tax</dt>
                  <dd className="font-semibold tabular">{currency(totals.tax)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Shipping</dt>
                  <dd className="font-semibold tabular">{totals.shipping === 0 ? "Free" : currency(totals.shipping)}</dd>
                </div>
                {totals.discount > 0 ? (
                  <div className="flex justify-between">
                    <dt>Discount</dt>
                    <dd className="font-semibold tabular">-{currency(totals.discount)}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-white/25 pt-1.5 text-[13px] font-bold text-cream">
                  <dt>Total</dt>
                  <dd className="tabular">{currency(totals.total)}</dd>
                </div>
              </dl> : lines.length ? (
                <p role="status" className="mt-2 text-[11px]">
                  {currentQuote?.error ?? (!Number.isInteger(Number(discount)) || Number(discount) < 0
                    ? "Enter a non-negative whole-number discount."
                    : "Calculating order totals…")}
                </p>
              ) : null}
            </div>
          </aside>
        </div>
      </div>
    </Modal>
  );
}
