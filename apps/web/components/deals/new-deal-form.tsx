"use client";
import { currency } from "@herbal/shared";
import { hasAdminAccess } from "@herbal/types";
import { ApiSelect, ApiOptions } from "@/components/ui/api-options";
import { RelatedTabs, type RelatedRow } from "@/components/ui/modal";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Search, Trash2, X } from "lucide-react";
import type { BusinessAccount, DealDetails, Lead } from "@herbal/types";
import { Field } from "@/components/ui/address-fields";
import { useToast } from "@/components/ui/toast";
import { associateDeal, createDeal, listBusinessAccounts } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { dealStageLabel, pipelineDeal, dealStages } from "@/lib/deals";

type Choice = { id: string; name: string; detail?: string };

function Association({ label, rows, initialId, fixed }: { fixed?: Choice; label: "Contact" | "Company"; rows: Choice[]; initialId?: string | null }) {
  const choices = rows.map(row => ({ ...row, text: row.name + (row.detail ? " - " + row.detail : "") }));
  const counts = new Map<string, number>();
  for (const row of choices) counts.set(row.text, (counts.get(row.text) ?? 0) + 1);
  for (const row of choices) if (counts.get(row.text)! > 1) row.text += " (" + row.id + ")";
  const [query, setQuery] = useState<string>();
  const value = fixed?.name ?? query ?? choices.find(row => row.id === initialId)?.text ?? "";
  const match = fixed ?? choices.find(row => row.text === value);
  const key = label.toLowerCase();
  return <div className="grid gap-2">
    <Field label={label}>
      <input className="input" name={key} readOnly={!!fixed} list={fixed ? undefined : key + "-options"} placeholder="Search" value={value}
        onChange={event => setQuery(event.target.value)} autoComplete="off" />
      <datalist id={key + "-options"}>{choices.map(row => <option key={row.id} value={row.text} />)}</datalist>
    </Field>
    <input type="hidden" name={key + "Id"} value={match?.id ?? ""} />
    <label className="flex items-center gap-2 text-sm text-muted">
      <input key={match?.id ?? "empty"} type="checkbox" name={key + "Timeline"} disabled={!match} />
      Add timeline activity from this {label}
    </label>
  </div>;
}

function monthEnd() {
  const today = new Date();
  const last = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  return [last.getFullYear(), String(last.getMonth() + 1).padStart(2, "0"), last.getDate()].join("-");
}

type DealOrigin = { associations: Choice[]; kind: "company" | "contact"; id: string; name: string };

export function AddRelatedDeal({ origin, related }: { origin: DealOrigin; related?: RelatedRow[] }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" aria-label="Add deal" aria-haspopup="dialog" onClick={() => setOpen(true)}
      className="inline-flex items-center gap-1 text-sm font-semibold text-forest hover:underline">
      <Plus className="size-4" /> Add
    </button>
    {open && <NewDealForm key={origin.id} drawer={{ stage: "new", origin, related, close: () => setOpen(false) }} />}
  </>;
}

type DealDrawer = {
  origin?: DealOrigin;
  related?: RelatedRow[];
  stage: (typeof dealStages)[number]["id"];
  close: () => void;
  saved?: (deal: Lead) => void;
};

export function NewDealForm({ drawer }: { drawer?: DealDrawer }) {
  const [existing, setExisting] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const inDrawer = !!drawer;
  const fixedCompany = drawer?.origin?.kind === "company" ? drawer.origin : undefined;
  const fixedContact = drawer?.origin?.kind === "contact" ? drawer.origin : undefined;
  useEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.showModal();
    panel.querySelector<HTMLInputElement>('input[name="name"]')?.focus();
    return () => {
      panel.close();
      document.body.style.overflow = overflow;
    };
  }, [inDrawer]);
  const { user, state, hydrated, reloadWorkspace } = useCrm();
  const params = useSearchParams();
  const companyId = drawer ? null : params.get("companyId");
  const contactId = drawer ? null : params.get("customerId");
  const back = companyId ? "/accounts/" + encodeURIComponent(companyId) : contactId ? "/customers/" + encodeURIComponent(contactId) : "/deals";
  const router = useRouter();
  const { toast } = useToast();
  const [accounts, setAccounts] = useState<BusinessAccount[]>();
  const [failed, setFailed] = useState(false);
  const nextKey = useRef(1);
  const [lines, setLines] = useState([{ key: 0, productId: "", quantity: "" }]);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    if (!user?.id || fixedCompany || fixedContact) return;
    let current = true;
    listBusinessAccounts().then(({ data }) => { if (current) setAccounts(data); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [user?.id, fixedCompany, fixedContact]);
  const contactOptions = fixedCompany?.associations ?? (fixedContact ? [] : state.customers.map(row => ({
    id: row.id, name: row.name, detail: row.company || row.email,
  })));
  const companyOptions = fixedContact?.associations ?? (fixedCompany ? [] : accounts ?? []);
  const products = state.products.filter(row => row.status === "active");
  const stage = dealStages.find(row => row.id === (drawer?.stage ?? params.get("stage"))) ?? dealStages[0];
  if (!drawer && (!hydrated || !user || (!accounts && !failed))) return <p role="status">Loading deal form...</p>;
  if ((companyId && !accounts?.some(row => row.id === companyId)) || (contactId && !state.customers.some(row => row.id === contactId)))
    return <p role="alert">Linked record unavailable. <Link href={back} className="underline">Go back</Link></p>;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !hydrated || !user) return;
    const again = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "again";
    const fields = new FormData(event.currentTarget);
    const read = (key: string) => String(fields.get(key) ?? "").trim();
    const contact = fixedContact ?? contactOptions.find(row => row.id === read("contactId"));
    const company = fixedCompany ?? companyOptions.find(row => row.id === read("companyId"));
    const lineItems = lines.filter(line => line.productId).map(line => ({
      productId: line.productId, quantity: Number(line.quantity),
    }));
    const selected = dealStages.find(row => row.id === read("stage"));
    if (read("name").length < 2) return setError("Enter at least two characters for the deal name.");
    if (!selected) return setError("Choose a deal stage.");
    if (read("contact") && !contact) return setError("Choose a contact from the search results or clear the field.");
    if (read("company") && !company) return setError("Choose a company from the search results or clear the field.");
    if (lines.some(line => line.quantity && !line.productId)) return setError("Select a line item for the quantity entered.");
    if (lineItems.some(line => !products.some(product => product.id === line.productId))) return setError("Select an available line item.");
    lock.current = true;
    setSaving(true);
    setError("");
    try {
      const deal = await createDeal({
        name: read("name"), source: "unknown", stage: selected.id, value: Number(read("amount")), probability: null,
        expectedCloseAt: read("close") || monthEnd(), ownerId: read("ownerId") || undefined,
        company: company?.name, companyId: company?.id, contactId: contact?.id,
        lineItems,
        details: {
          deal: {
            type: (read("type") || undefined) as DealDetails["type"],
            priority: (read("priority") || undefined) as DealDetails["priority"],
            contactName: contact?.name, contactTimeline: fields.has("contactTimeline"), companyTimeline: fields.has("companyTimeline"),
          },
        },
      });
      toast({ title: "Deal created", description: deal.name, tone: "success" });
      drawer?.saved?.(deal);
      void reloadWorkspace();
      if (!again) {
        if (drawer) return drawer.close();
        router.replace(companyId ? back + "?deals=all" : back);
        return;
      }
      setLines([{ key: 0, productId: "", quantity: "" }]);
      setRevision(value => value + 1);
      if (!drawer) window.scrollTo(0, 0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create deal.");
    }
    lock.current = false;
    setSaving(false);
  }

  const contactPicker = fixedContact && drawer?.related;
  const form = <form key={revision} onSubmit={submit} className={drawer ? "flex h-full min-h-0 flex-col" : "card mx-auto max-w-2xl"}>
    {!contactPicker && <header className="flex items-center justify-between border-b border-line px-6 py-4">
      <h1 className="text-xl font-bold">Create Deal</h1>
      {drawer ? <button type="button" aria-label="Close" className="icon-btn" disabled={saving} onClick={drawer.close}><X size={18} /></button>
        : <Link href={back} aria-label="Close" className="icon-btn"><X size={18} /></Link>}
    </header>}
    <div className={drawer ? "min-h-0 flex-1 overflow-y-auto overscroll-contain sm:px-5" : undefined}>
    <fieldset disabled={saving || !hydrated || !user} className="grid min-w-0 gap-4 p-6">
      <Field label="Deal name *"><input name="name" className="input" required minLength={2} maxLength={240} autoFocus /></Field>
      <Field label="Pipeline *"><select required className="select" name="pipeline"><option>Sales Pipeline</option></select></Field>
      <Field label="Deal stage *"><ApiSelect required className="select" name="stage" defaultValue={stage.id}>
        <ApiOptions group="dealStage" />
      </ApiSelect></Field>
      <Field label="Amount"><input type="number" min={0} max={2147483647} className="input" name="amount" /></Field>
      <Field label="Close date"><input type="date" className="input" name="close" defaultValue={monthEnd()} /></Field>
      <Field label="Deal owner"><select className="select" name="ownerId" defaultValue={user?.id}>
        <option value={user?.id}>{user?.name}</option>
        {user && hasAdminAccess(user.role) && state.insights.team.filter(row => row.id !== user.id).map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select></Field>
      <Field label="Deal type"><ApiSelect className="select" name="type"><option value="" />
        <ApiOptions group="dealTypeLabels" />
      </ApiSelect></Field>
      <Field label="Priority"><select className="select" name="priority"><option value="" /><option>Low</option><option>Medium</option><option>High</option></select></Field>
      <h2 className="mt-2 border-t border-line pt-5 text-base font-bold">Associate Deal with</h2>
      {(!fixedCompany || contactOptions.length > 0) && <Association label="Contact"
        fixed={fixedContact ?? (fixedCompany && contactOptions.length === 1 ? contactOptions[0] : undefined)}
        initialId={contactId} rows={contactOptions} />}
      {(!fixedContact || companyOptions.length > 0) && <Association label="Company"
        fixed={fixedCompany ?? (fixedContact && companyOptions.length === 1 ? companyOptions[0] : undefined)}
        initialId={companyId} rows={companyOptions} />}
      {failed && <p role="alert">Companies could not be loaded. Refresh to retry.</p>}
      <div className="flex items-center justify-between border-t border-line pt-4">
        <h3 className="font-semibold">Line items</h3>
        <button type="button" className="icon-btn" aria-label="Add another product" title="Add another product"
          disabled={lines.length >= products.length}
          onClick={() => {
            const row = { key: nextKey.current++, productId: "", quantity: "" };
            setLines(current => [...current, row]);
          }}>
          <Plus size={18} />
        </button>
      </div>
      {lines.map(({ key, productId, quantity }, index) => {
        function update(productId: string, quantity: string) {
          setLines(current => current.map(line => line.key === key ? { key, productId, quantity } : line));
          setError("");
        }
        return <div key={key} className="grid grid-cols-[minmax(0,1fr)_5rem_auto] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
          <Field label={"Product " + (index + 1)}>
            <select className="select min-w-0" value={productId} autoFocus={index > 0}
              onChange={event => update(event.target.value, event.target.value ? quantity || "1" : "")}>
              <option value="">Add a line item</option>
              {products.map(row => <option key={row.id} value={row.id}
                disabled={lines.some(line => line.key !== key && line.productId === row.id)}>
                {row.name} ({row.sku})
              </option>)}
            </select>
          </Field>
          <Field label="Quantity">
            <input name={"quantity-" + key} type="number" inputMode="numeric" placeholder="0"
              className="input [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              required={!!productId} min={1} max={2147483647} step={1} value={quantity}
              onChange={event => update(productId, event.target.value)} />
          </Field>
          {lines.length > 1 && <button type="button" className="icon-btn text-clay" aria-label={"Remove product " + (index + 1)}
            onClick={() => { setLines(current => current.filter(line => line.key !== key)); setError(""); }}>
            <Trash2 size={16} />
          </button>}
        </div>;
      })}
    </fieldset>
    </div>
    <footer className="sticky bottom-0 rounded-b-2xl border-t border-line bg-surface px-6 py-4">
      {error && <p role="alert" className="mb-3 text-sm text-clay">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" type="submit" disabled={saving}>Create</button>
        <button className="btn-secondary" type="submit" value="again" disabled={saving}>Create and add another</button>
        {drawer ? <button type="button" disabled={saving} onClick={drawer.close} className="btn-secondary">Cancel</button>
          : <Link href={back} className="btn-secondary">Cancel</Link>}
      </div>
    </footer>
  </form>;
  if (!drawer) return form;
  return <dialog ref={dialog} aria-label={contactPicker && existing ? "Add existing Deal" : "Create Deal"}
    className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-[47rem] overflow-hidden border-l border-line bg-surface p-0 text-ink shadow-lift backdrop:bg-black/10"
    onCancel={event => { event.preventDefault(); if (!lock.current) drawer.close(); }}
    onClick={event => { if (event.target === event.currentTarget && !lock.current) drawer.close(); }}>
    <div className="flex h-full flex-col">
      {contactPicker && <>
        <header className="flex items-center justify-between border-b border-line px-6 py-6 sm:px-12">
          <h2 className="text-2xl font-semibold">{existing ? "Add existing" : "Create"} Deal</h2>
          <button type="button" aria-label="Close" disabled={saving} onClick={drawer.close}><X size={20} /></button>
        </header>
        <div className="mx-6 grid grid-cols-2 border-b border-line sm:mx-12">
          {[false,true].map(tab => <button key={String(tab)} type="button" aria-pressed={existing === tab} disabled={saving}
            onClick={() => setExisting(tab)} className={"border-b-4 py-5 " + (existing === tab ? "border-orange-600 font-semibold" : "border-transparent text-muted")}>
            {tab ? "Add existing" : "Create new"}
          </button>)}
        </div>
        {existing && <ExistingDeals related={contactPicker} saving={saving}
          save={async ids => {
            if (lock.current) return;
            lock.current = true;
            setSaving(true);
            try {
              for (const id of ids) await associateDeal(id, "deal", "contact", fixedContact.id);
              await reloadWorkspace();
              drawer.close();
            } catch (cause) {
              toast({ title: cause instanceof Error ? cause.message : "Could not link deals", tone: "error" });
              void reloadWorkspace();
            } finally {
              lock.current = false;
              setSaving(false);
            }
          }} close={drawer.close} />}
      </>}
      {!contactPicker && drawer.related && <RelatedTabs rows={drawer.related} existing={existing} setExisting={setExisting} busy={saving} />}
      {!contactPicker && existing && <button type="button" className="btn-secondary m-5 self-start" onClick={drawer.close}>Done</button>}
      <div className="min-h-0 flex-1" hidden={existing}>{form}</div>
    </div>
  </dialog>;
}

function ExistingDeals({ related, saving, save, close }: {
  related: RelatedRow[]; saving: boolean; save: (ids: string[]) => Promise<void>; close: () => void;
}) {
  const { state } = useCrm();
  const [query, setQuery] = useState("");
  const [owner, setOwner] = useState("");
  const [since, setSince] = useState("");
  const [order, setOrder] = useState("recent");
  const [selected, setSelected] = useState<string[]>([]);
  const [limit, setLimit] = useState(10);
  const [page, setPage] = useState(0);
  const linked = new Set(related.map(row => row.id));
  const deals = state.deals.map(pipelineDeal);
  const targets = deals.filter(row => selected.includes(row.id) && !linked.has(row.id));
  const term = query.trim().toLowerCase();
  const rows = deals.filter(row => (!owner || row.ownerId === owner) &&
    (!since || Date.parse(row.createdAt) >= Date.parse(since + "T00:00:00")) &&
    [row.name, row.company, dealStageLabel(row.stage), row.ownerName].some(value => value?.toLowerCase().includes(term)))
    .sort((a,b) => order === "name" ? a.name.localeCompare(b.name) : b.createdAt.localeCompare(a.createdAt));
  const start = page * limit;
  return <>
    <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 sm:px-12">
      <fieldset disabled={saving} className="space-y-5">
        <div className="relative">
          <input autoFocus type="search" aria-label="Search Deals" placeholder="Search Deals" value={query}
            onChange={event => { setQuery(event.target.value); setPage(0); }} className="h-12 w-full rounded-full border border-neutral-400 px-5 pr-12" />
          <Search className="pointer-events-none absolute top-3.5 right-5 size-5 text-neutral-500" />
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm font-semibold">
          <select aria-label="Deal owner" value={owner} onChange={event => { setOwner(event.target.value); setPage(0); }}>
            <option value="">Deal owner</option>
            {Array.from(new Map(deals.map(row => [row.ownerId,row.ownerName || row.ownerId])), ([id,name]) =>
              <option key={id} value={id}>{name}</option>)}
          </select>
          <label>Create date <input type="date" value={since} onChange={event => { setSince(event.target.value); setPage(0); }} /></label>
          {(owner || query || since) && <button type="button" onClick={() => { setQuery(""); setOwner(""); setSince(""); setPage(0); }}>Clear filters</button>}
        </div>
        <div className="flex flex-wrap justify-between gap-2 font-semibold">
          <span>{rows.length} {rows.length === 1 ? "Deal" : "Deals"}</span>
          <select aria-label="Sort records" value={order} onChange={event => { setOrder(event.target.value); setPage(0); }}><ApiOptions group="dealSort" /></select>
        </div>
        {!rows.length && <p>No matching deals.</p>}
        {rows.slice(start,start+limit).map(row => <label key={row.id} className="flex items-start gap-3">
          <input type="checkbox" className="mt-1 size-5 shrink-0" disabled={linked.has(row.id)}
            checked={linked.has(row.id) || selected.includes(row.id)}
            onChange={() => setSelected(ids => ids.includes(row.id) ? ids.filter(id => id !== row.id) : [...ids,row.id])} />
          <span className="min-w-0 break-words">{row.name}
            <small className="block text-muted">{[row.company,dealStageLabel(row.stage),currency(row.value),linked.has(row.id) && "Already linked"].filter(Boolean).join(" · ")}</small>
          </span>
        </label>)}
        <div className="flex gap-4 text-sm font-semibold">
          <select aria-label="Items per page" value={limit} onChange={event => { setLimit(Number(event.target.value)); setPage(0); }}>
            {[10,25,50].map(n => <option key={n} value={n}>{n} items</option>)}
          </select>
          {page > 0 && <button type="button" onClick={() => setPage(page-1)}>Previous</button>}
          {start+limit < rows.length && <button type="button" onClick={() => setPage(page+1)}>Next</button>}
        </div>
      </fieldset>
    </div>
    <footer className="mx-6 flex gap-3 border-t border-line py-5 sm:mx-12">
      {!!targets.length && <button type="button" className="btn-primary rounded-full" disabled={saving} onClick={() => void save(targets.map(row => row.recordId))}>
        {saving ? "Saving..." : "Save (" + targets.length + ")"}
      </button>}
      <button type="button" className="rounded-full border border-line px-6 py-3 font-semibold" disabled={saving} onClick={close}>{targets.length ? "Cancel" : "Done"}</button>
    </footer>
  </>;
}