"use client";

import { hasAdminAccess } from "@herbal/types";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ExternalLink, RefreshCw } from "lucide-react";
import type { TransporterInbox, TransporterReceipt } from "@herbal/types";
import { useCrm } from "@/lib/crm-store";
import { connectTransporterForm, listTransporterReceipts, reviewTransporterReceipt } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";

const formUrl = "https://docs.google.com/forms/d/e/1FAIpQLSfsCYRknwgb5PHrdgLQR5aOMsrXGj7Dq99nR8EqJp--0s7lOQ/viewform";
const date = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export default function TransporterInboxPage() {
  return <Suspense fallback={<p>Loading receipts...</p>}><Inbox /></Suspense>;
}

function Inbox() {
  const path = usePathname();
  const id = useSearchParams().get("receipt") ?? "";
  return <ReceiptList key={id} path={path} id={id} />;
}

function ReceiptList({ path, id }: { path: string; id: string }) {
  const { user } = useCrm();
  const [page, setPage] = useState(1);
  const [version, reload] = useState(0);
  const [data, setData] = useState<TransporterInbox>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const result = await listTransporterReceipts(page, id, controller.signal);
        if (!controller.signal.aborted) { setData(result); setError(""); }
      } catch {
        if (!controller.signal.aborted) setError("Could not load receipts. Try refreshing.");
      }
    }
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [id, page, version]);
  const refresh = () => reload(n => n + 1);
  return <div className="space-y-5">
    <PageHeader eyebrow={path.startsWith("/finance") ? "Finance" : "Sales"} title="Transporter Receipts"
      description="Check delivery evidence and share the receipt status with Sales and Finance."
      actions={<>
        <button type="button" className="btn-secondary" onClick={refresh}><RefreshCw className="size-4" />Refresh</button>
        <a className="btn-primary" href={formUrl} target="_blank" rel="noreferrer">Open Google Form <ExternalLink className="size-4" /></a>
      </>} />
    {id && <Link href={path} className="btn-secondary">All receipts</Link>}
    {error && <p role="alert" className="text-clay">{error}</p>}
    {data ? <>
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
        <strong>{data.total} {data.total === 1 ? "submission" : "submissions"}</strong>
        <span role="status" className={data.sync === "Connected" ? "text-emerald-800" : "text-amber-900"}>
          {data.sync === "Disconnected" ? "Google Form disconnected. Submissions stay in Google until an admin connects the form."
            : data.sync === "Failed" ? "Sync failed. Check the Google connection." : "Google Form - " + data.sync}
          {data.lastSync && " | Last sync " + date(data.lastSync)}
        </span>
      </div>
      {hasAdminAccess(user?.role) && <ConnectForm refresh={refresh} connected={data.sync === "Connected"} />}
      {!data.total && <p className="card p-6 text-sm text-muted">{id ? "Receipt not found." : "No transporter receipts have been imported yet."}</p>}
      {data.receipts.map(row => <Receipt key={row.id} row={row} expanded={Boolean(id)} refresh={refresh} />)}
      {(data.total > 25 || page > 1) && <div className="flex items-center justify-end gap-3 text-sm">
        <button className="btn-secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        Page {page} of {Math.ceil(data.total / 25)}
        <button className="btn-secondary" disabled={page * 25 >= data.total} onClick={() => setPage(page + 1)}>Next</button>
      </div>}
    </> : !error && <p>Loading receipts...</p>}
  </div>;
}

function Receipt({ row, expanded, refresh }: { row: TransporterReceipt; expanded: boolean; refresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function verify(review: "Received" | "Not received") {
    if (!window.confirm(`Confirm "${review}" for ${row.reference || date(row.submittedAt)}? This records your name and locks the review for both teams.`)) return;
    setBusy(true);
    setError("");
    try { await reviewTransporterReceipt(row.id, review); refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save review."); refresh(); }
    finally { setBusy(false); }
  }
  const status = row.review ?? row.reported;
  const receivedDate = row.receivedDate?.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3-$2-$1");
  return <details open={expanded || undefined} className="card p-4 text-sm">
    <summary className="cursor-pointer">
      <span className="break-words font-semibold">{[row.reference, row.supplier].filter(Boolean).join(" / ") || row.carrier || "Transporter submission"}</span>
      <span className="mx-3 text-xs text-muted">Submitted {date(row.submittedAt)}</span>
      <span className={`chip ${status === "Received" ? "bg-emerald-100 text-emerald-900" : status === "Not received" ? "bg-red-100 text-red-900" : "bg-amber-100 text-amber-900"}`}>
        {row.review ? "Checked" : "Form"} - {status === "Received" ? "Goods received" : status === "Needs review" && receivedDate ? "Receipt submitted, check delivery" : status}
      </span>
      <span className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        {row.carrier && <span>Transporter <strong className="text-ink">{row.carrier}</strong></span>}
        {row.vehicle && <span>Vehicle <strong className="text-ink">{row.vehicle}</strong></span>}
        {receivedDate && <span>Received date <strong className="text-ink">{receivedDate}</strong></span>}
      </span>
    </summary>
    <dl className="my-4 grid gap-4 border-y border-line py-4 sm:grid-cols-2 lg:grid-cols-3">
      {row.answers.map(({ question, value, files }, i) => <div key={i} className="min-w-0 break-words">
        <dt className="text-xs font-semibold text-muted">{question}</dt>
        <dd className="mt-1 whitespace-pre-wrap">{value || (!files.length && "-")}
          {files.map((file, index) => <a key={file} className="block text-forest underline" target="_blank" rel="noreferrer"
            href={`https://drive.google.com/open?id=${encodeURIComponent(file)}`}>Open proof {index + 1}</a>)}
        </dd>
      </div>)}
    </dl>
    {row.review ? <p>Checked by {row.reviewedBy} {row.reviewedAt && "on " + date(row.reviewedAt)}</p> :
      <div className="flex flex-wrap items-center gap-3">
        <p className="grow text-muted">Check the proof before confirming. This does not change stock or orders.</p>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void verify("Not received")}>Not received</button>
        <button type="button" className="btn-primary" disabled={busy} onClick={() => void verify("Received")}>Confirm received</button>
      </div>}
    {error && <p role="alert" className="mt-2 text-clay">{error}</p>}
  </details>;
}

function ConnectForm({ refresh, connected }: { refresh: () => void; connected: boolean }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  return <details className="card space-y-4 p-5 text-sm">
    <summary className="cursor-pointer font-semibold text-forest">{connected ? "Update Google Form connection" : "Connect Google Form"}</summary>
    <ol className="list-decimal space-y-3 pl-5 leading-relaxed">
      <li>Open the transporter form in <a className="underline" href="https://forms.google.com" target="_blank" rel="noreferrer">Google Forms</a> as its owner. From the three-dot menu, open <strong>Apps Script</strong>.</li>
      <li><a className="font-semibold underline" href="/api/transporter-script" target="_blank" rel="noreferrer">Open the connection script</a>. Copy it into the form script project and save. Preserve existing code.</li>
      <li>Run <strong>setupWithHistory</strong> to include the last 30 days on first connection, or <strong>setup</strong> for new submissions only. Approve Google access. Imported responses will alert Sales and Finance.</li>
      <li>Choose <strong>Deploy &gt; New deployment &gt; Web app</strong>. Execute as yourself. If your organization permits, allow <strong>Anyone</strong> to call the signed endpoint. Keep the form responses and Drive files private.</li>
      <li>Copy the web app URL and the <strong>key</strong> from Project Settings &gt; Script Properties. Enter them below. Keep the key private.</li>
    </ol>
    <form onSubmit={async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = new FormData(form);
      setBusy(true);
      setError("");
      setNotice("");
      try {
        await connectTransporterForm(String(values.get("deployment")), String(values.get("key")));
        form.reset();
        setNotice("Google verified the connection. Import started. This inbox refreshes automatically.");
        refresh();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not verify the connection.");
      } finally { setBusy(false); }
    }}>
      <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 grow">Web app URL or deployment ID<input name="deployment" className="input mt-1" required minLength={20} autoComplete="off" /></label>
        <label className="min-w-0 grow">Private sync key<input type="password" name="key" autoComplete="new-password" className="input mt-1" required minLength={32} maxLength={256} /></label>
        <button type="submit" className="btn-primary">{busy ? "Verifying..." : "Verify and connect"}</button>
      </fieldset>
      {error && <p role="alert" className="mt-2 text-clay">{error}</p>}
      {notice && <p role="status" className="mt-2 text-forest">{notice}</p>}
    </form>
  </details>;
}
