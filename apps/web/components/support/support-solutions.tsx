"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Plus, Search } from "lucide-react";
import type { SupportSolution } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { listSupportSolutions, saveSupportSolution } from "@/lib/api";
import { errorText } from "./support-ui";

export function SupportSolutions() {
  const [solutions, setSolutions] = useState<SupportSolution[]>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<{ item?: SupportSolution }>();

  useEffect(() => {
    const controller = new AbortController();
    listSupportSolutions(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setSolutions(data); },
      (cause) => { if (!controller.signal.aborted) setError(errorText(cause)); },
    );
    return () => controller.abort();
  }, [attempt]);

  const term = search.trim().toLowerCase();
  const filtered = solutions?.filter((item) => [item.title, item.category, item.body].some((value) => value.toLowerCase().includes(term)));

  return <div className="space-y-5">
    <PageHeader eyebrow="Support" title="Solutions" description="Find and maintain answers for recurring support cases."
      actions={<button type="button" className="btn-primary" onClick={() => setEditing({})}><Plus className="size-4" /> New solution</button>} />
    <label className="relative block max-w-sm">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input className="input pl-9" aria-label="Search solutions" placeholder="Search solutions" value={search} onChange={(event) => setSearch(event.target.value)} />
    </label>
    {error ? <div className="card flex flex-wrap items-center gap-3 p-4">
      <p role="alert" className="text-sm text-clay">{error}</p>
      <button type="button" className="btn-secondary" onClick={() => { setError(""); retry((value) => value + 1); }}>Retry</button>
    </div> : !filtered ? <p className="text-sm text-muted" role="status">Loading solutions...</p> : filtered.length ? <div className="space-y-3">
      {filtered.map((item) => <details key={item.id} className="card p-4">
        <summary className="cursor-pointer font-semibold text-ink">{item.title} <span className="ml-2 text-xs font-normal text-muted">{item.category}</span></summary>
        <p className="my-4 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">{item.body}</p>
        <button type="button" className="btn-secondary" onClick={() => setEditing({ item })}>Edit solution</button>
      </details>)}
    </div> : <EmptyState title={solutions?.length ? "No matching solutions" : "No solutions yet"} />}
    {editing && <SolutionForm item={editing.item} onClose={() => setEditing(undefined)} onSaved={(item) => {
      setSolutions((items) => [item, ...(items ?? []).filter(({ id }) => id !== item.id)]);
      setEditing(undefined);
    }} />}
  </div>;
}

function SolutionForm({ item, onClose, onSaved }: { item?: SupportSolution; onClose: () => void; onSaved: (item: SupportSolution) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    setBusy(true);
    setError("");
    try { onSaved(await saveSupportSolution({ title: value("title"), category: value("category"), body: value("body") }, item?.id)); }
    catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  }

  return <Modal open title={item ? "Edit solution" : "New solution"} onClose={() => { if (!busy) onClose(); }}>
    <form className="space-y-4" onSubmit={submit}>
      <fieldset disabled={busy} className="space-y-3">
        <label className="block text-xs font-semibold">Title<input name="title" className="input mt-1" defaultValue={item?.title} maxLength={200} required /></label>
        <label className="block text-xs font-semibold">Category<input name="category" className="input mt-1" defaultValue={item?.category} maxLength={100} required /></label>
        <label className="block text-xs font-semibold">Solution<textarea name="body" className="input mt-1" rows={6} maxLength={10000} defaultValue={item?.body} required /></label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={busy}>Save solution</button>
      </div>
    </form>
  </Modal>;
}
