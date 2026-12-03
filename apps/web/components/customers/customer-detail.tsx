"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  Building2,
  CalendarDays,
  Mail,
  MapPin,
  MessageSquarePlus,
  Phone,
  Plus,
  Receipt,
  Send,
  Sparkles,
  StickyNote,
  UserRound,
} from "lucide-react";
import { currency, formatDate } from "@herbal/shared";
import { customerTypeLabels, type Customer } from "@herbal/types";
import { getCustomer } from "@/lib/api";
import { leadSourceLabels } from "@/lib/lead-sources";
import { useCrm } from "@/lib/crm-store";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { CustomerReminderModal } from "@/components/customers/customer-reminder-modal";
import { CustomerActions } from "@/components/customers/customer-actions";
import {
  cn,
  formatOptionalDateTime,
  timeAgoWithReference,
} from "@/lib/utils";

export function CustomerDetail({ id }: { id: string }) {
  const router = useRouter();
  const { state, hydrated, updateCustomer, user } = useCrm();
  const isAdmin = user?.role === "admin";
  const { team } = state.insights;
  const reference = state.insights.now ? new Date(state.insights.now) : null;
  const now = reference && !Number.isNaN(reference.getTime()) ? reference : null;
  const { toast } = useToast();
  const [tab, setTab] = useState("overview");
  const [note, setNote] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);

  const cachedCustomer = state.customers.find((item) => item.id === id);
  const [lookup, setLookup] = useState<{ id: string; customer: Customer } | { id: string; error: string }>();
  const result = lookup?.id === id ? lookup : undefined;
  const customer = cachedCustomer ?? (result && "customer" in result ? result.customer : undefined);

  useEffect(() => {
    if (!hydrated || cachedCustomer) return;
    let active = true;
    getCustomer(id).then(
      (customer) => { if (active) setLookup({ id, customer }); },
      (error: unknown) => {
        if (active) setLookup({ id, error: error instanceof Error ? error.message : "Unable to load this customer." });
      },
    );
    return () => { active = false; };
  }, [cachedCustomer, hydrated, id]);

  const orders = useMemo(
    () =>
      state.orders
        .filter((order) => order.customerId === id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.orders, id],
  );

  if (!customer) {
    if (!result || !("error" in result)) {
      return <p role="status" className="card p-5 text-sm text-muted">Loading customer details…</p>;
    }

    return (
      <div className="space-y-4">
        <Link href="/customers" className="btn-ghost text-[11.5px]">
          <ArrowLeft className="size-3.5" /> Back to customers
        </Link>
        <EmptyState
          title="Could not load customer"
          description={result.error}
          action={
            <Link href="/customers" className="btn-primary">
              Browse customers
            </Link>
          }
        />
      </div>
    );
  }

  const owner = team.find((member) => member.id === customer.ownerId);
  const ownerName = owner?.name ?? (customer.ownerId ? "Owner unavailable" : "Unassigned");
  const daysSince = customer.lastOrderAt && now
    ? Math.max(0, Math.round((now.getTime() - new Date(customer.lastOrderAt).getTime()) / 86400000))
    : null;
  const noteLines = (customer.notes ?? "").split("\n\n").filter(Boolean);

  const addNote = async () => {
    if (!isAdmin || !note.trim() || savingNote) return;
    const stamped = `${note.trim()} · ${new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date())}`;
    setSavingNote(true);
    try {
      await updateCustomer(customer.id, {
        notes: customer.notes ? `${customer.notes}\n\n${stamped}` : stamped,
      });
      setNote("");
      toast({ title: "Note saved" });
    } catch (caught) {
      toast({ title: "Could not save note", description: caught instanceof Error ? caught.message : undefined, tone: "error" });
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/customers" className="btn-ghost text-[11.5px]">
          <ArrowLeft className="size-3.5" /> Back to customers
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? <CustomerActions customer={customer} onDeleted={() => router.push("/customers")} /> : null}
          <button type="button" onClick={() => setReminderOpen(true)} className="btn-secondary text-[11.5px]">
            <Bell className="size-3.5" /> Add reminder
          </button>
          <button
            type="button"
            onClick={() =>
              toast({ title: "Email drafted", description: `A note to ${customer.email} is ready to send.`, tone: "info" })
            }
            className="btn-secondary text-[11.5px]"
          >
            <Mail className="size-3.5" /> Email
          </button>
          <Link href={{ pathname: "/orders", query: { new: "1", customerId: customer.id } }} className="btn-primary text-[11.5px]">
            <Plus className="size-3.5" /> New order
          </Link>
        </div>
      </div>
      {reminderOpen ? (
        <CustomerReminderModal customerId={customer.id} customerName={customer.name} onClose={() => setReminderOpen(false)} />
      ) : null}

      <section className="relative overflow-hidden rounded-[28px] border border-line/70 bg-surface shadow-card">
        <div
          className="h-24"
          style={{
            background: `linear-gradient(120deg, ${customer.accent}22, ${customer.accent}08 45%, rgba(201,162,75,0.18))`,
          }}
        >
          <div className="leaf-grid h-full opacity-40" />
        </div>
        <div className="px-5 pb-5 sm:px-6">
          <div className="-mt-9 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-end gap-4">
              <Avatar
                initials={customer.initials}
                name={customer.name}
                accent={customer.accent}
                size="xl"
                ring
                className="size-[76px] text-[22px] shadow-lift"
              />
              <div className="pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="display text-[28px] leading-none text-ink">{customer.name}</h1>
                  <StatusBadge kind="customer" value={customer.status} />
                </div>
                <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-muted">
                  <Building2 className="size-3.5" /> {customer.company ?? "Independent customer"} ·{" "}
                  <span>{customerTypeLabels[customer.type]}</span>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 pb-1">
              {customer.tags.map((tag) => (
                <span key={tag} className="chip bg-paper text-muted ring-line">
                  #{tag}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-5 grid gap-3 border-t border-line/60 pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <Detail icon={<Mail className="size-3.5" />} label="Email" value={customer.email} />
            <Detail icon={<Phone className="size-3.5" />} label="Phone" value={customer.phone} />
            <Detail
              icon={<MapPin className="size-3.5" />}
              label="Location"
              value={`${customer.city}, ${customer.state}`}
            />
            <Detail
              icon={<UserRound className="size-3.5" />}
              label="Relationship owner"
              value={ownerName}
            />
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {[
          { label: "Lifetime value", value: currency(customer.lifetimeValue), hint: "Since joining", accent: "#2f7a54" },
          { label: "Orders placed", value: String(customer.ordersCount), hint: "All recorded orders", accent: "#c9a24b" },
          {
            label: "Last order",
            value: timeAgoWithReference(customer.lastOrderAt, state.insights.now),
            hint: daysSince === null ? "No orders yet" : `${daysSince} days since`,
            accent: "#4e7a8a",
          },
          {
            label: "Customer since",
            value: formatDate(customer.createdAt),
            hint: customer.status === "vip" ? "VIP relationship" : "Growing relationship",
            accent: "#8a6bbe",
          },
        ].map((stat) => (
          <div key={stat.label} className="card p-4">
            <p className="eyebrow">{stat.label}</p>
            <p className="display mt-1.5 text-[23px] leading-none text-ink tabular">{stat.value}</p>
            <p className="mt-1.5 text-[10.5px] text-muted">{stat.hint}</p>
          </div>
        ))}
      </section>

      <div className="flex items-center justify-between">
        <Tabs
          items={[
            { id: "overview", label: "Overview" },
            { id: "orders", label: "Orders", count: orders.length },
            { id: "notes", label: "Notes", count: noteLines.length },
          ]}
          value={tab}
          onChange={setTab}
          layoutId="customer-detail-tabs"
        />
        <span className="hidden items-center gap-1.5 text-[10.5px] text-muted sm:flex">
          <CalendarDays className="size-3.5" /> Synced · {formatOptionalDateTime(state.insights.now)}
        </span>
      </div>

      {tab === "overview" ? (
        <div className="grid gap-3.5 lg:grid-cols-3">
          <div className="card overflow-hidden lg:col-span-2">
            <div className="flex items-center justify-between px-5 pt-5">
              <div>
                <p className="eyebrow">Order history</p>
                <h2 className="section-title mt-1">Recent purchases</h2>
              </div>
              <button type="button" onClick={() => setTab("orders")} className="btn-ghost text-[11px]">
                View all
              </button>
            </div>
            {orders.length === 0 ? (
              <div className="p-4">
                <EmptyState title="No orders yet" description="Their first order is waiting to happen." />
              </div>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="data-table min-w-[540px]">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Date</th>
                      <th>Status</th>
                      <th>Payment</th>
                      <th className="text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.slice(0, 5).map((order) => (
                      <tr key={order.id}>
                        <td>
                          <Link href={`/orders/${order.id}`} className="font-bold text-ink hover:text-emerald">
                            {order.number}
                          </Link>
                        </td>
                        <td className="text-[11px] text-muted">{formatDate(order.createdAt)}</td>
                        <td><StatusBadge kind="order" value={order.status} /></td>
                        <td><StatusBadge kind="payment" value={order.paymentStatus} /></td>
                        <td className="text-right font-bold text-ink tabular">{currency(order.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="space-y-3.5">
            <div className="card p-5">
              <div className="flex items-center gap-2">
                <Sparkles className="size-3.5 text-gold" />
                <h3 className="section-title">Relationship notes</h3>
              </div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                {customer.notes ?? "No notes yet. Add the small details that make the next conversation warmer."}
              </p>
              <button
                type="button"
                onClick={() => setTab("notes")}
                className="mt-3 flex items-center gap-1.5 text-[11px] font-bold text-forest hover:underline"
              >
                <StickyNote className="size-3.5" /> Open notes
              </button>
            </div>

            <div className="card p-5">
              <p className="eyebrow">Delivery address</p>
              <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">
                {customer.contactDetails?.mailingBuilding ? <>{customer.contactDetails.mailingBuilding}<br /></> : null}
                {customer.address.line1 || "—"}
                <br />
                {customer.address.city}, {customer.address.state} {customer.address.postalCode}
                <br />
                {customer.address.country}
              </p>
              <div className="mt-3 flex items-center gap-2 text-[10.5px] text-muted">
                <Receipt className="size-3.5" /> {orders.length} orders on record
              </div>
            </div>
            {customer.contactDetails ? <AdditionalContactDetails details={customer.contactDetails} /> : null}
          </div>
        </div>
      ) : null}

      {tab === "orders" ? (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4">
            <h2 className="section-title">All orders</h2>
            <Link href={{ pathname: "/orders", query: { new: "1", customerId: customer.id } }} className="btn-secondary text-[11px]">
              <Plus className="size-3.5" /> New order
            </Link>
          </div>
          {orders.length === 0 ? (
            <div className="p-4">
              <EmptyState title="No orders yet" description="Create their first order to start the story." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table min-w-[640px]">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Placed</th>
                    <th>Items</th>
                    <th>Status</th>
                    <th>Payment</th>
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <Link href={`/orders/${order.id}`} className="font-bold text-ink hover:text-emerald">
                          {order.number}
                        </Link>
                      </td>
                      <td className="text-[11px] text-muted">{formatDate(order.createdAt)}</td>
                      <td className="text-[11.5px]">{order.items.length} products</td>
                      <td><StatusBadge kind="order" value={order.status} /></td>
                      <td><StatusBadge kind="payment" value={order.paymentStatus} /></td>
                      <td className="text-right font-bold text-ink tabular">{currency(order.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {tab === "notes" ? (
        <div className="grid gap-3.5 lg:grid-cols-[1.4fr_0.6fr]">
          <div className="card p-5">
            <div className="flex items-center gap-2">
              <StickyNote className="size-4 text-emerald" />
              <h2 className="section-title">Relationship notes</h2>
            </div>
            <div className="mt-4 space-y-2.5">
              {noteLines.length === 0 ? (
                <EmptyState
                  title="A blank page, for now"
                  description="No notes have been recorded for this customer."
                />
              ) : (
                noteLines.map((line, index) => (
                  <div key={`${line}-${index}`} className="rounded-xl border border-line/60 bg-paper/35 p-3">
                    <p className="text-[12px] leading-relaxed text-ink-soft">{line}</p>
                  </div>
                ))
              )}
            </div>
            {isAdmin ? <div className="mt-4 rounded-2xl border border-line bg-paper/30 p-3">
              <label htmlFor="note" className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
                <MessageSquarePlus className="size-3.5" /> Add a note
              </label>
              <textarea
                id="note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className="textarea bg-surface"
                placeholder="Add context for the next conversation…"
              />
              <div className="mt-2 flex justify-end">
                <button type="button" onClick={() => void addNote()} disabled={savingNote || !note.trim()} className="btn-primary text-[11.5px]">
                  <Send className="size-3" /> {savingNote ? "Saving…" : "Save note"}
                </button>
              </div>
            </div> : null}
          </div>

          <div className="space-y-3.5">
            <div className="card p-5">
              <p className="eyebrow">Contact</p>
              <ul className="mt-3 space-y-3 text-[11.5px]">
                <li className="flex items-center gap-2.5">
                  <Mail className="size-3.5 text-muted" /> {customer.email}
                </li>
                <li className="flex items-center gap-2.5">
                  <Phone className="size-3.5 text-muted" /> {customer.phone}
                </li>
                <li className="flex items-center gap-2.5">
                  <MapPin className="size-3.5 text-muted" /> {customer.city}, {customer.state}
                </li>
              </ul>
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-paper/50 p-2.5">
                {owner ? (
                  <>
                    <Avatar initials={owner.initials} name={owner.name} accent={owner.avatarColor} size="sm" />
                    <div>
                      <p className="text-[11px] font-bold text-ink">{owner.name}</p>
                      <p className="text-[9.5px] capitalize text-muted">
                        {[owner.role, owner.territory].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-muted">{ownerName}</p>
                )}
              </div>
            </div>
            <div className="card p-5">
              <p className="eyebrow">Tags</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {customer.tags.map((tag) => (
                  <span key={tag} className="chip bg-mint/50 text-forest ring-emerald/10">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AdditionalContactDetails({ details }: { details: NonNullable<Customer["contactDetails"]> }) {
  const other = details.otherAddress;
  const fields = [
    ["Title", details.title],
    ["Department", details.department],
    ["Vendor", details.vendorName],
    ["Lead source", details.leadSource ? leadSourceLabels[details.leadSource] : undefined],
    ["Mobile", details.mobile],
    ["Other phone", details.otherPhone],
    ["Home phone", details.homePhone],
    ["Fax", details.fax],
    ["Assistant", details.assistant],
    ["Assistant phone", details.assistantPhone],
    ["Date of birth", details.dateOfBirth],
    ["Mailing coordinates", [details.mailingLatitude, details.mailingLongitude].join(", ").replace(/^, $/, "")],
    ["Other address", other ? [other.building, other.line1, other.city, other.state, other.postalCode, other.country].filter(Boolean).join(", ") : undefined],
    ["Other coordinates", other ? [other.latitude, other.longitude].join(", ").replace(/^, $/, "") : undefined],
  ].filter(([, value]) => value);

  if (!fields.length) return null;
  return (
    <section className="card p-5">
      <h3 className="section-title">Additional contact details</h3>
      <dl className="mt-3 space-y-2 text-sm">
        {fields.map(([label, value]) => (
          <div key={label} className="grid grid-cols-2 gap-2">
            <dt className="text-muted">{label}</dt>
            <dd className="break-words text-ink-soft">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Detail({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-paper text-muted">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
        <p className={cn("mt-0.5 truncate text-[11.5px] font-semibold text-ink-soft")}>{value}</p>
      </div>
    </div>
  );
}
