"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Download, FilePlus2, FileText, MoreHorizontal, Search, Upload } from "lucide-react";
import { formatDate } from "@herbal/shared";
import type { BusinessAccount, CrmDocument, DocumentLink, Paginated } from "@herbal/types";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { documentFileUrl, listBusinessAccounts, listDocuments } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { documentCategories, documentRecordHref, recordKinds } from "@/lib/documents";
import { CategoryOptions, RecordFields, type RecordChoice, type RecordOptions } from "./document-fields";
import { DocumentForm, type DocumentAction } from "./document-form";
import { DocumentPreview } from "./document-preview";

const noRecord: RecordChoice = { kind: "", id: "" };
const tabs = ["All Documents", "Templates"] as const;

export function DocumentsWorkspace({ scope }: { scope?: DocumentLink }) {
  const { user, state } = useCrm();
  const [tab, setTab] = useState<(typeof tabs)[number]>("All Documents");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [record, setRecord] = useState<RecordChoice>(noRecord);
  const [uploadedOn, setUploadedOn] = useState("");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: Paginated<CrmDocument>; error?: string }>();
  const [companies, setCompanies] = useState<BusinessAccount[]>();
  const [companyError, setCompanyError] = useState("");
  const [companyAttempt, setCompanyAttempt] = useState(0);
  const [preview, setPreview] = useState<CrmDocument>();
  const [form, setForm] = useState<{ action: DocumentAction; document?: CrmDocument }>();
  const [notice, setNotice] = useState("");
  const template = tab === "Templates";

  const params = new URLSearchParams({ page: String(page), template: String(template) });
  if (search.trim()) params.set("search", search.trim());
  if (category) params.set("category", category);
  if (uploadedOn) params.set("uploadedOn", uploadedOn);
  const selectedRecord = scope ?? (!template ? record : noRecord);
  if (selectedRecord.kind) params.set("recordKind", selectedRecord.kind);
  if (selectedRecord.id) params.set("recordId", selectedRecord.id);
  const query = params.toString();
  const key = `${version}:${query}`;
  const current = result?.key === key ? result : undefined;
  const needsCompanies = record.kind === "company" || ((form?.action === "upload" || form?.action === "generate") && !scope && !template) || form?.action === "link";

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      listDocuments(new URLSearchParams(query)).then(
        (data) => {
          if (!active) return;
          const lastPage = Math.max(1, Math.ceil(data.total / data.pageSize));
          if (data.page > lastPage) setPage(lastPage);
          else setResult({ key, data });
        },
        (error: Error) => { if (active) setResult({ key, error: error.message }); },
      );
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [key, query]);

  useEffect(() => {
    if (!needsCompanies || companies) return;
    let active = true;
    listBusinessAccounts().then(
      (data) => { if (active) { setCompanies(data.data); setCompanyError(""); } },
      (error: Error) => { if (active) setCompanyError(error.message); },
    );
    return () => { active = false; };
  }, [needsCompanies, companies, companyAttempt]);

  const records: RecordOptions = {
    deal: state.deals
      .map(({ id, name, company, details }) => ({ id, name: details?.deal ? name : company?.trim() || name })),
    company: companies ?? [],
    contact: state.customers,
  };
  const upload = (
    <button type="button" className="btn-primary" onClick={() => { setNotice(""); setForm({ action: "upload" }); }}>
      <Upload aria-hidden="true" className="size-4" /> {template ? "Upload template" : "Upload document"}
    </button>
  );
  const generate = (
    <button type="button" className="btn-secondary" onClick={() => { setNotice(""); setForm({ action: "generate" }); }}>
      <FilePlus2 aria-hidden="true" className="size-4" /> {template ? "Generate template" : "Generate document"}
    </button>
  );
  const canUpload = !!user && (!template || user.role === "admin");
  const filtered = Boolean(search || category || record.kind || uploadedOn);
  const data = current?.data;

  return (
    <div className="space-y-4">
      {scope ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="section-title">Documents</h2>
          {canUpload && <div className="flex flex-wrap gap-2">{generate}{upload}</div>}
        </div>
      ) : (
        <PageHeader eyebrow="Sales" title="Documents" description="Manage files linked to deals, companies, and contacts."
          actions={<><Link href="/finance/invoices/saved" className="btn-secondary">Order invoices</Link>{canUpload && <>{generate}{upload}</>}</>}
        />
      )}
      {!scope && (
        <div className="flex gap-4 border-b border-line" aria-label="Document views">
          {tabs.map((item) => (
            <button key={item} type="button" aria-pressed={tab === item}
              className={`border-b-2 px-1 pb-2.5 text-sm font-semibold focus-visible:outline-emerald ${tab === item ? "border-emerald text-forest" : "border-transparent text-muted hover:text-ink"}`}
              onClick={() => { setTab(item); setRecord(noRecord); setPage(1); setNotice(""); }}
            >{item}</button>
          ))}
        </div>
      )}
      <div className="card flex flex-wrap items-end gap-3 p-3 sm:p-4">
        <label className="grid w-full gap-1 text-xs font-medium text-ink sm:w-auto sm:min-w-52 sm:flex-1">
          Search documents
          <span className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input type="search" className="input pl-9" placeholder="File or record name" maxLength={180} value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
          </span>
        </label>
        <label className="grid gap-1 text-xs font-medium text-ink">
          Document type
          <select className="select" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
            <option value="">All types</option>
            <CategoryOptions />
          </select>
        </label>
        {!scope && !template && <RecordFields filter value={record} onChange={(value) => { setRecord(value); setPage(1); }} records={records} loadingCompanies={!companies && !companyError} />}
        <label className="grid gap-1 text-xs font-medium text-ink">
          Upload date
          <input type="date" className="input" value={uploadedOn} onChange={(event) => {
            setUploadedOn(event.target.validity.valid ? event.target.value : ""); setPage(1);
          }} />
        </label>
        {filtered && <button type="button" className="btn-ghost" onClick={() => { setSearch(""); setCategory(""); setRecord(noRecord); setUploadedOn(""); setPage(1); }}>Clear filters</button>}
      </div>
      {companyError && needsCompanies && (
        <p role="alert" className="text-sm text-clay">{companyError} <button type="button" className="font-semibold underline" onClick={() => { setCompanyError(""); setCompanyAttempt(companyAttempt + 1); }}>Retry companies</button></p>
      )}
      {notice && <p role="status" className="text-sm text-forest">{notice}</p>}
      {!current ? (
        <p role="status" className="card p-5 text-sm text-muted">Loading documents...</p>
      ) : current.error ? (
        <div role="alert" className="card flex flex-wrap items-center justify-between gap-2 p-4 text-sm text-clay">
          <p>{current.error}</p>
          <button type="button" className="btn-secondary" onClick={() => setVersion(version + 1)}>Retry</button>
        </div>
      ) : !data?.data.length ? (
        <EmptyState title={filtered ? "No files match these filters" : template ? "No templates yet" : "No documents yet"}
          description={filtered ? "Try a different search or clear the filters." : undefined}
        />
      ) : (
        <section className="card" aria-label={template ? "Templates" : "Documents"}>
          <table role="table" className="block w-full text-left text-sm md:table md:table-fixed">
            <thead role="rowgroup" className="sr-only bg-paper/60 text-xs text-muted md:not-sr-only md:table-header-group">
              <tr role="row">
                <th scope="col" className="w-[30%] px-4 py-3">File name</th>
                <th scope="col" className="w-[19%] px-2 py-3">Document type</th>
                <th scope="col" className="w-[20%] px-2 py-3">Linked record</th>
                <th scope="col" className="w-[13%] px-2 py-3">Uploaded by</th>
                <th scope="col" className="w-[13%] px-2 py-3">Last updated</th>
                <th scope="col" className="w-14"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="block divide-y divide-line md:table-row-group">
              {data.data.map((file) => (
                <tr role="row" key={file.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 px-4 py-3 hover:bg-mint/15 md:table-row md:p-0">
                  <td role="cell" className="min-w-0 pb-1 md:p-4">
                    <button type="button" className="flex max-w-full items-center gap-2 text-left font-semibold text-forest hover:underline focus-visible:outline-emerald" onClick={() => setPreview(file)}>
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-mint/65"><FileText aria-hidden="true" className="size-4" /></span>
                      <span className="break-all">{file.name}</span>
                    </button>
                  </td>
                  <td role="cell" className="col-start-1 py-1 md:px-2"><span className="inline-block rounded-full bg-mint/55 px-2 py-1 text-[10px] font-semibold text-forest">{documentCategories[file.category]}</span></td>
                  <td role="cell" className="col-start-1 break-words py-1 text-xs text-muted md:px-2">
                    {file.link ? <Link href={documentRecordHref(file.link.kind, file.link.id)} className="text-forest hover:underline">{file.link.name}<span className="block text-[10px] text-muted">{recordKinds[file.link.kind]}</span></Link> : "Unlinked"}
                  </td>
                  <td role="cell" className="col-start-1 break-words py-1 text-xs text-muted md:px-2"><span className="md:sr-only">Uploaded by </span>{file.uploadedBy ?? "Unknown user"}</td>
                  <td role="cell" className="col-start-1 py-1 text-xs text-muted md:px-2"><span className="md:sr-only">Updated </span><time dateTime={file.updatedAt}>{formatDate(file.updatedAt)}</time></td>
                  <td role="cell" className="col-start-2 row-start-1 md:px-2">
                    <details className="relative" onKeyDown={(event) => {
                      if (event.key === "Escape" && event.currentTarget.open) {
                        event.currentTarget.open = false;
                        event.currentTarget.querySelector("summary")?.focus();
                      }
                    }}>
                      <summary aria-label={`Actions for ${file.name}`} className="icon-btn cursor-pointer list-none [&::-webkit-details-marker]:hidden"><MoreHorizontal aria-hidden="true" className="size-4" /></summary>
                      <div className="absolute right-0 z-20 mt-1 grid w-40 rounded-xl border border-line bg-surface p-1 shadow-lift">
                        {file.canEdit && <>
                          <MenuAction action="rename" file={file} open={setForm}>Rename</MenuAction>
                          <MenuAction action="category" file={file} open={setForm}>Change type</MenuAction>
                          {!file.template && <MenuAction action="link" file={file} open={setForm}>Link to record</MenuAction>}
                        </>}
                        <a className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs hover:bg-paper" href={documentFileUrl(file.id)}><Download aria-hidden="true" className="size-3.5" /> Download</a>
                        {file.canEdit && <MenuAction action="delete" file={file} open={setForm}>Delete</MenuAction>}
                      </div>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination label="Document pages" page={data.page} pageCount={Math.ceil(data.total / data.pageSize)} total={data.total}
            start={(data.page - 1) * data.pageSize + 1} end={(data.page - 1) * data.pageSize + data.data.length} onPageChange={setPage} />
        </section>
      )}
      {preview && <DocumentPreview key={preview.id} document={preview} onClose={() => setPreview(undefined)} />}
      {form && <DocumentForm action={form.action} document={form.document} scope={form.action === "upload" || form.action === "generate" ? scope : undefined}
        organization={state.settings.businessName || state.settings.name || "Chemical Sample CRM"}
        records={records} template={template} loadingCompanies={!companies && !companyError}
        onClose={() => setForm(undefined)} onSaved={() => {
          setNotice(form.action === "generate" ? (template ? "Template generated." : "Document generated.") : form.action === "upload" ? (template ? "Template uploaded." : "Document uploaded.") : form.action === "delete" ? "Document deleted." : "Document updated.");
          setForm(undefined);
          setVersion(version + 1);
          if (form.action === "upload" || form.action === "generate") setPage(1);
        }} />}
    </div>
  );
}

function MenuAction({ action, file, open, children }: {
  action: DocumentAction;
  file: CrmDocument;
  open: (action: { action: DocumentAction; document: CrmDocument }) => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className={`rounded-lg px-2 py-2 text-left text-xs hover:bg-paper ${action === "delete" ? "text-clay" : ""}`}
      onClick={(event) => { event.currentTarget.closest("details")?.removeAttribute("open"); open({ action, document: file }); }}
    >{children}</button>
  );
}

