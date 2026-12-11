"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Plus, Search } from "lucide-react";
import type { Vendor } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { useToast } from "@/components/ui/toast";
import { createVendor, listVendors } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

export default function VendorsPage() {
  const { user } = useCrm();
  const { toast } = useToast();
  const [vendors, setVendors] = useState<Vendor[]>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    listVendors(controller.signal).then(
      (result) => { if (!controller.signal.aborted) setVendors(result); },
      (cause) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load vendors."); },
    );
    return () => controller.abort();
  }, [userId, attempt]);

  const term = search.trim().toLowerCase();
  const filtered = (vendors ?? []).filter((vendor) =>
    [vendor.name, vendor.contactName, vendor.email, vendor.phone, vendor.address]
      .some((value) => value?.toLowerCase().includes(term)),
  );
  const pagination = usePagination(filtered, term);
  const canAdd = user?.role === "admin";

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Finance" title="Vendors" description="Manage supplier contact details."
        actions={canAdd && <button type="button" className="btn-primary" disabled={!vendors} onClick={() => setAdding(true)}>
          <Plus className="size-3.5" /> Add Vendor
        </button>} />
      <section aria-label="Vendor directory" className="card overflow-hidden">
        <div className="border-b border-line/70 bg-paper/40 p-4">
          <div className="relative w-full sm:w-72">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <input aria-label="Search vendors" className="input pl-9 text-xs" value={search}
              onChange={(event) => setSearch(event.target.value)} placeholder="Search vendors…" />
          </div>
        </div>
        {error ? (
          <div className="space-y-3 p-4">
            <p role="alert" className="text-sm text-rose">{error}</p>
            <button type="button" className="btn-secondary" onClick={() => { setError(""); setAttempt((current) => current + 1); }}>Retry</button>
          </div>
        ) : !vendors ? (
          <p role="status" className="p-4 text-sm text-muted">Loading vendors…</p>
        ) : filtered.length === 0 ? (
          <div className="p-4"><EmptyState title={vendors.length ? "No matching vendors" : "No vendors yet"} /></div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="data-table min-w-[620px]">
                <thead><tr><th>Vendor</th><th>Contact</th><th>Email</th><th>Phone</th><th>Address</th></tr></thead>
                <tbody>{pagination.items.map((vendor) => (
                  <tr key={vendor.id}>
                    <td className="break-words font-bold text-ink">{vendor.name}</td>
                    <td>{vendor.contactName ?? "—"}</td>
                    <td className="break-all">{vendor.email ?? "—"}</td>
                    <td>{vendor.phone ?? "—"}</td>
                    <td className="max-w-72 whitespace-pre-wrap break-words">{vendor.address ?? "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </>
        )}
      </section>
      {!error && vendors && pagination.total > 0 && <Pagination label="Vendor pages" {...pagination}
        summary={`Showing ${pagination.start}–${pagination.end} of ${pagination.total} vendors`} />}
      {canAdd && adding && <VendorForm onClose={() => setAdding(false)} onCreated={(vendor) => {
        setVendors((current) => [...(current ?? []), vendor].sort((a, b) => a.name.localeCompare(b.name)));
        setSearch("");
        setAdding(false);
        toast({ title: "Vendor added", description: vendor.name });
      }} />}
    </div>
  );
}

function VendorForm({ onClose, onCreated }: { onClose: () => void; onCreated: (vendor: Vendor) => void }) {
  const saving = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const data = new FormData(event.currentTarget);
    const value = (field: string) => String(data.get(field) ?? "").trim() || undefined;
    const name = value("name");
    if (!name) {
      setError("Enter a vendor name.");
      return;
    }
    saving.current = true;
    setPending(true);
    setError("");
    try {
      const vendor = await createVendor({
        name, contactName: value("contactName"), email: value("email"), phone: value("phone"), address: value("address"),
      });
      onCreated(vendor);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add the vendor.");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  return (
    <Modal open title="Add Vendor" onClose={() => { if (!saving.current) onClose(); }}
      footer={<>
        <button type="button" className="btn-secondary" disabled={pending} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn-primary" form="vendor-form" disabled={pending}>{pending ? "Saving…" : "Add Vendor"}</button>
      </>}>
      <form id="vendor-form" onSubmit={submit}>
        <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold">Vendor name
            <input className="input mt-1" name="name" required maxLength={200} autoFocus />
          </label>
          <label className="text-xs font-semibold">Contact name
            <input className="input mt-1" name="contactName" maxLength={200} />
          </label>
          <label className="text-xs font-semibold">Email
            <input className="input mt-1" name="email" type="email" maxLength={254} />
          </label>
          <label className="text-xs font-semibold">Phone
            <input className="input mt-1" name="phone" type="tel" maxLength={40} />
          </label>
          <label className="text-xs font-semibold sm:col-span-2">Address
            <textarea className="input mt-1" name="address" rows={3} maxLength={1000} />
          </label>
          {error && <p role="alert" className="text-sm text-rose sm:col-span-2">{error}</p>}
        </fieldset>
      </form>
    </Modal>
  );
}
