"use client";
import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { useCrm } from "@/lib/crm-store";
import { channels, type Row, type Plan, type Catalogue, type Named } from "./model";

function Choices({
  title,
  options,
  value,
  change,
}: {
  title: string;
  options: Named[];
  value: string[];
  change: (ids: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const matches = options.filter((o) => o.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <fieldset className="space-y-2 rounded-xl border border-line p-3">
      <legend className="px-1 font-semibold">
        {title} · {value.length}
      </legend>
      <input
        className="input"
        aria-label={"Search " + title}
        placeholder="Search…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="flex gap-3 text-xs text-forest">
        <button type="button" onClick={() => change([...new Set([...value, ...matches.map((m) => m.id)])])}>
          Select all {matches.length}
        </button>
        <button type="button" onClick={() => change([])}>
          Clear
        </button>
      </div>
      <div className="max-h-40 space-y-2 overflow-y-auto">
        {matches.map((o) => (
          <label key={o.id} className="flex items-start gap-2 text-xs">
            <input
              type="checkbox"
              checked={value.includes(o.id)}
              onChange={(e) =>
                change(e.target.checked ? [...value, o.id] : value.filter((id) => id !== o.id))
              }
            />
            {o.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
function local(iso: string) {
  const d = new Date(iso);
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function Editor({
  row,
  data,
  channel,
  close,
  save,
  busy,
  error,
}: {
  row?: Row;
  data: Catalogue;
  channel: string;
  close: () => void;
  save: (plan: Plan) => void;
  busy: boolean;
  error: string;
}) {
  const { user } = useCrm();
  const [p, set] = useState<Plan>(
    () =>
      row?.plan ?? {
        name: "",
        ownerId: user!.id,
        channel,
        objective: "",
        venue: "",
        startAt: new Date(Date.now() + 3600000).toISOString(),
        endAt: new Date(Date.now() + 604800000).toISOString(),
        products: [],
        audience: [],
        documents: [],
        accounts: [],
        segment: "",
        budget: 0,
        expected: 0,
        target: 0,
        conversion: 0,
        subject: "",
        body: "",
      },
  );
  const segments = [
    ...new Set(data.customers.flatMap((c) => [c.city, c.type, ...c.tags]).filter(Boolean)),
  ].sort();
  const audience = data.customers.filter(
    (c) => !p.segment || [c.city, c.type, ...c.tags].includes(p.segment),
  );
  return (
    <Modal
      open
      title={row ? "Edit campaign" : "Create campaign"}
      size="lg"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form
        className="space-y-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          save(p);
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Campaign name
            <input
              className="input"
              required
              minLength={2}
              maxLength={150}
              value={p.name}
              onChange={(e) => set({ ...p, name: e.target.value })}
            />
          </label>
          <label>
            Campaign type
            <select
              className="select w-full"
              value={p.channel}
              onChange={(e) => set({ ...p, channel: e.target.value })}
            >
              {channels.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Owner
            <select
              className="select w-full"
              required
              value={p.ownerId}
              onChange={(e) => set({ ...p, ownerId: e.target.value })}
            >
              {data.owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Objective
            <input
              className="input"
              required
              value={p.objective}
              onChange={(e) => set({ ...p, objective: e.target.value })}
            />
          </label>
          {(["startAt", "endAt"] as const).map((k) => (
            <label key={k}>
              {k === "startAt" ? "Start" : "End"} · local time
              <input
                className="input"
                type="datetime-local"
                required
                defaultValue={local(p[k])}
                onChange={(e) => {
                  if (e.target.value) set({ ...p, [k]: new Date(e.target.value).toISOString() });
                }}
              />
            </label>
          ))}
          {p.channel === "Exhibition" && (
            <label>
              Venue / booth
              <input
                className="input"
                required
                value={p.venue}
                onChange={(e) => set({ ...p, venue: e.target.value })}
              />
            </label>
          )}
          {(
            [
              ["budget", "Planned budget ₹"],
              ["expected", "Expected revenue ₹"],
              ["target", "Lead target"],
              ["conversion", "Customer target"],
            ] as const
          ).map(([k, label]) => (
            <label key={k}>
              {label}
              <input
                className="input"
                type="number"
                required
                min={0}
                max={2000000000}
                defaultValue={p[k]}
                onChange={(e) => set({ ...p, [k]: Number(e.target.value) })}
              />
            </label>
          ))}
        </div>
        <label className="block">
          Filter contacts by city, type or tag
          <select
            className="select w-full"
            value={p.segment}
            onChange={(e) => set({ ...p, segment: e.target.value })}
          >
            <option value="">All contacts</option>
            {segments.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <p className="text-xs text-muted">
          Changing filters keeps selected contacts. Only selected contacts with current consent can receive
          messages.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Choices
            title="Products"
            options={data.products.map((o) => ({
              ...o,
              name: [o.name, o.sku, o.inciName, o.category].filter(Boolean).join(" · "),
            }))}
            value={p.products}
            change={(products) => set({ ...p, products })}
          />
          <Choices
            title="Contacts"
            options={audience.map((c) => ({
              ...c,
              name: [c.name, c.company, c.email].filter(Boolean).join(" · "),
            }))}
            value={p.audience}
            change={(audience) => set({ ...p, audience })}
          />
          <Choices
            title="Accounts"
            options={data.accounts}
            value={p.accounts}
            change={(accounts) => set({ ...p, accounts })}
          />
          <Choices
            title="Technical documents & brochures"
            options={data.documents}
            value={p.documents}
            change={(documents) => set({ ...p, documents })}
          />
        </div>
        <label className="block">
          {p.channel === "WhatsApp" ? "Template label" : "Subject / headline"}
          <input
            className="input"
            maxLength={180}
            value={p.subject}
            onChange={(e) => set({ ...p, subject: e.target.value })}
          />
        </label>
        <label className="block">
          Campaign content
          <textarea
            className="input min-h-32"
            maxLength={12000}
            value={p.body}
            onChange={(e) => set({ ...p, body: e.target.value })}
          />
        </label>
        <p className="text-xs text-muted">
          {p.channel === "WhatsApp"
            ? "Uses the configured approved template with your content and unsubscribe URL."
            : p.channel === "Email"
              ? "Plain text email with an unsubscribe link. Selected documents stay internal."
              : "This campaign schedules team activity without sending customer messages."}
        </p>
        {error && (
          <p role="alert" className="text-clay">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button type="button" className="btn-secondary" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="btn-primary" disabled={busy}>
            Save draft
          </button>
        </div>
      </form>
    </Modal>
  );
}
