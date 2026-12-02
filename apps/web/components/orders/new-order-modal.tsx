"use client";

import { useMemo, useState } from "react";
import { Check, Loader2, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import type { OrderStatus, PaymentMethod } from "@herbal/types";
import { currency, freeShippingThreshold, standardShipping, taxRate } from "@herbal/shared";
import { orderSchema } from "@herbal/validations";
import { useCrm } from "@/lib/crm-store";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

interface NewOrderModalProps {
  open: boolean;
  onClose: () => void;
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

export function NewOrderModal({ open, onClose }: NewOrderModalProps) {
  const { state, addOrder } = useCrm();
  const { toast } = useToast();
  const [customerId, setCustomerId] = useState(state.customers[0]?.id ?? "");
  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState<OrderStatus>("pending");
  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [discount, setDiscount] = useState("0");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const totals = useMemo(() => {
    const subtotal = lines.reduce((sum, line) => {
      const product = state.products.find((item) => item.id === line.productId);
      return sum + (product?.price ?? 0) * line.quantity;
    }, 0);
    const tax = Math.round(subtotal * taxRate);
    const shipping = subtotal === 0 || subtotal >= freeShippingThreshold ? 0 : standardShipping;
    const discountValue = Math.max(0, Math.min(Number(discount) || 0, subtotal));
    return {
      subtotal,
      tax,
      shipping,
      discount: discountValue,
      total: Math.max(0, subtotal + tax + shipping - discountValue),
    };
  }, [lines, discount, state.products]);

  const addLine = (productId: string) => {
    setLines((current) => {
      const existing = current.find((line) => line.productId === productId);
      if (existing) {
        return current.map((line) =>
          line.productId === productId ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      return [...current, { productId, quantity: 1 }];
    });
  };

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
    if (saving) return;
    const parsed = orderSchema.safeParse({
      customerId,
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
      title="New order"
      description="Pick a customer, gather the herbs and send them on their way."
      size="lg"
      footer={
        <>
          <button type="button" onClick={close} className="btn-ghost">
            Cancel
          </button>
          <button type="button" onClick={() => void submit()} disabled={saving || lines.length === 0} className="btn-primary">
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
            {saving ? "Placing…" : `Place order · ${currency(totals.total)}`}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {errors.form ? <p role="alert" className="text-sm text-clay">{errors.form}</p> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label">Customer</span>
            <select
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              className="select"
            >
              {state.customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name} · {customer.city}
                </option>
              ))}
            </select>
            {errors.customerId ? <span className="mt-1 block text-[10.5px] text-clay">{errors.customerId}</span> : null}
          </label>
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
        </div>

        <div>
          <div className="flex items-center justify-between">
            <span className="label mb-0">Products</span>
            <span className="text-[10.5px] text-muted">{lines.length} line{lines.length === 1 ? "" : "s"}</span>
          </div>
          {errors.items ? <p className="mt-1 text-[10.5px] font-medium text-clay">{errors.items}</p> : null}

          <div className="mt-2 max-h-[210px] overflow-y-auto rounded-2xl border border-line/70 scroll-thin">
            {state.products.filter((product) => product.status !== "archived").map((product) => {
              const line = lines.find((item) => item.productId === product.id);
              const outOfStock = product.stock === 0;
              return (
                <div
                  key={product.id}
                  className={cn(
                    "flex items-center gap-3 border-b border-line/50 px-3 py-2.5 last:border-b-0",
                    outOfStock && "opacity-50",
                  )}
                >
                  <span
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[9px] font-bold text-white"
                    style={{
                      background: `linear-gradient(140deg, ${product.accent[0]}, ${product.accent[1]})`,
                    }}
                  >
                    {product.name.slice(0, 2)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-semibold text-ink">{product.name}</p>
                    <p className="text-[10px] text-muted">
                      {currency(product.price)} · {product.stock} in stock
                    </p>
                  </div>
                  {line ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => changeQuantity(product.id, -1)}
                        className="flex size-6 items-center justify-center rounded-full border border-line text-muted transition hover:border-emerald/30 hover:text-forest"
                        aria-label={`Remove one ${product.name}`}
                      >
                        <Minus className="size-3" />
                      </button>
                      <span className="w-6 text-center text-[11.5px] font-bold text-ink tabular">
                        {line.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => changeQuantity(product.id, 1)}
                        className="flex size-6 items-center justify-center rounded-full border border-line text-muted transition hover:border-emerald/30 hover:text-forest"
                        aria-label={`Add one ${product.name}`}
                      >
                        <Plus className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setLines((current) => current.filter((item) => item.productId !== product.id))}
                        className="ml-1 text-muted transition hover:text-rose"
                        aria-label={`Remove ${product.name}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => addLine(product.id)}
                      disabled={outOfStock}
                      className="btn-secondary px-2.5 py-1.5 text-[10.5px]"
                    >
                      <Plus className="size-3" /> Add
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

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

        <div className="rounded-2xl border border-emerald/15 bg-mint/25 p-3.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11.5px] font-bold text-forest">
              <ShoppingBag className="size-3.5" /> Order summary
            </span>
            <span className="text-[10.5px] text-forest/60">
              {lines.reduce((sum, line) => sum + line.quantity, 0)} items
            </span>
          </div>
          <dl className="mt-2 space-y-1 text-[11px] text-forest/70">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd className="font-semibold tabular">{currency(totals.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Tax (5%)</dt>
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
            <div className="flex justify-between border-t border-emerald/15 pt-1.5 text-[13px] font-bold text-forest">
              <dt>Total</dt>
              <dd className="tabular">{currency(totals.total)}</dd>
            </div>
          </dl>
        </div>
      </div>
    </Modal>
  );
}
