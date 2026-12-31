"use client";
import { ApiSelect, ApiOptions } from "@/components/ui/api-options";
import { SearchFilters } from "@/components/ui/search-filters";
import { useState } from "react";
import { Pagination, usePagination } from "@/components/ui/pagination";
import type { Catalogue } from "./model";
export function Audiences({
  data,
  admin,
  busy,
  change,
}: {
  data: Catalogue;
  admin: boolean;
  busy: boolean;
  change: (body: unknown) => void;
}) {
  const [q, search] = useState(""),
    [channel, select] = useState("Email"),
    [state, filter] = useState("");
  const consent = new Map(data.consents.filter((c) => c.channel === channel).map((c) => [c.address, c]));
  const rows = data.customers
    .map((c) => {
      const address = channel === "Email" ? c.email?.trim().toLowerCase() : c.phone?.replace(/[\s()-]/g, "");
      const record = consent.get(address);
      return { ...c, address, state: record?.state ?? "Unknown", evidence: record?.evidence };
    })
    .filter(
      (c) =>
        (!state || c.state === state) &&
        [c.name, c.company, c.city, c.type, c.address, ...c.tags]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
    );
  const pages = usePagination(rows, q + channel + state);
  return (
    <section className="card overflow-hidden">
      <div className="border-b border-line/70 bg-paper/40 p-4">
        <SearchFilters
          label="Search contacts"
          placeholder="Search contacts, tags, city or type"
          search={q}
          onSearch={search}
        >
          <select
            aria-label="Marketing channel"
            className="select w-auto py-2 text-[11.5px]"
            value={channel}
            onChange={(e) => select(e.target.value)}
          >
            <option>Email</option>
            <option>WhatsApp</option>
          </select>
          <select
            aria-label="Consent filter"
            className="select w-auto py-2 text-[11.5px]"
            value={state}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All contacts</option>
            <option>Granted</option>
            <option>Unknown</option>
            <option>Suppressed</option>
          </select>
        </SearchFilters>
      </div>
      <p className="px-4 py-3 text-xs text-muted">
        Consent applies to the displayed address and channel. Unknown and suppressed contacts are excluded.
        Record fresh permission before restoring consent.
      </p>
      {pages.items.map((c) => (
        <div
          key={channel + c.id + c.state}
          className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3 text-sm"
        >
          <div className="min-w-52 flex-1 break-words">
            <strong>
              {c.name} · {c.company}
            </strong>
            <p>
              {c.address || "No address"} · {c.city}
            </p>
            <p className="text-xs text-muted">
              {c.tags.join(", ")} {c.evidence}
            </p>
          </div>
          <span className="chip">{c.state}</span>
          {admin && c.address && (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                change({
                  channel,
                  customerId: c.id,
                  state: form.get("state"),
                  evidence: form.get("evidence"),
                });
              }}
            >
              <ApiSelect
                className="select w-auto py-2 text-[11.5px]"
                aria-label="Update consent"
                name="state"
                required
                defaultValue=""
              >
                <option disabled value="">
                  Choose action
                </option>
                <ApiOptions group="consent" />
              </ApiSelect>
              <input
                className="input max-w-52"
                aria-label="Source, date or reason" placeholder="Source, date or reason"
                required
                minLength={4}
                maxLength={500}
                name="evidence"
              />
              <button className="btn-secondary" disabled={busy}>
                Save
              </button>
            </form>
          )}
        </div>
      ))}
      {!pages.total && <p>No matching contacts.</p>}
      <Pagination label="Contacts" {...pages} />
      <details>
        <summary className="cursor-pointer font-semibold">Suppression list · {channel}</summary>
        {[...consent.values()]
          .filter((c) => c.state === "Suppressed")
          .map((c) => (
            <p key={c.address} className="mt-2 text-sm">
              {c.address} · {new Date(c.updatedAt).toLocaleDateString()}
            </p>
          ))}
      </details>
    </section>
  );
}
