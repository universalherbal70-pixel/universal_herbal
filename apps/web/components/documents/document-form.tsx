"use client";

import { useState, type FormEvent } from "react";
import type { CrmDocument, DocumentCategory, DocumentLink } from "@herbal/types";
import { formatDate } from "@herbal/shared";
import { Modal } from "@/components/ui/modal";
import { deleteDocument, updateDocument, uploadDocument } from "@/lib/api";
import { documentDrafts } from "@/lib/documents";
import { CategoryField, RecordFields, type RecordChoice, type RecordOptions } from "./document-fields";

export type DocumentAction = "upload" | "generate" | "rename" | "category" | "link" | "delete";

const titles: Record<DocumentAction, string> = {
  upload: "Upload document",
  generate: "Generate document",
  rename: "Rename document",
  category: "Change type",
  link: "Link to record",
  delete: "Delete document",
};

export function DocumentForm({ action, document, records, scope, template, loadingCompanies, organization, onClose, onSaved }: {
  action: DocumentAction;
  document?: CrmDocument;
  records: RecordOptions;
  scope?: DocumentLink;
  template: boolean;
  loadingCompanies: boolean;
  organization: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [category, setCategory] = useState<DocumentCategory | "">(document?.category ?? "");
  const [record, setRecord] = useState<RecordChoice>(scope ?? document?.link ?? { kind: "", id: "" });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const upload = action === "upload";
  const generate = action === "generate";
  const createsFile = upload || generate;
  const draft = generate && category ? documentDrafts[category] : undefined;
  const deleting = action === "delete";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setProgress(0);
    try {
      if (createsFile) {
        let file = fields.get("file");
        if (generate) {
          const title = String(fields.get("title") ?? "").trim();
          if (!draft || !title) throw new Error("Choose a document type and enter a title.");
          const recipient = String(fields.get("recipient") ?? "").trim();
          const sections = draft.fields.map((heading, index) => ({
            heading,
            text: String(fields.get(`section-${index}`) ?? "").trim(),
          })).filter(({ text }) => text);
          if (!sections.length) throw new Error("Enter some details for the document.");
          const filename = title.replace(/[<>:"/\\|?*]/g, "").replace(/^\.+|\.+$/g, "").trim() || draft.label;
          const { generateDocumentPdf } = await import("@/lib/generate-document-pdf");
          file = await generateDocumentPdf({
            filename, title, recipient, organization, heading: draft.heading,
            date: formatDate(new Date()), sections,
          });
        }
        if (!(file instanceof File) || !file.size) throw new Error("Choose a non-empty file.");
        if (file.size > 10 * 1024 * 1024) throw new Error("Choose a file up to 10 MB.");
        const payload = new FormData();
        payload.set("file", file);
        payload.set("category", category);
        if (template) payload.set("template", "true");
        if (!template && record.kind && record.id) {
          payload.set("recordKind", record.kind);
          payload.set("recordId", record.id);
        }
        await uploadDocument(payload, setProgress);
      } else if (document) {
        if (deleting) await deleteDocument(document.id);
        else if (action === "rename") await updateDocument(document.id, { name: String(fields.get("name")).trim() });
        else if (action === "category") await updateDocument(document.id, { category });
        else await updateDocument(document.id, record.kind ? { recordKind: record.kind, recordId: record.id } : { recordKind: "none" });
      }
      onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not complete this action.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={() => { if (!busy) onClose(); }} title={createsFile && template ? (generate ? "Generate template" : "Upload template") : titles[action]} size={generate ? "md" : "sm"}>
      <form className="space-y-4" onSubmit={submit}>
        <fieldset disabled={busy} className="grid gap-4">
          {upload && (
            <label className="grid gap-1 text-xs font-medium text-ink">
              File
              <input className="input py-2" type="file" name="file" required accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.gif,.webp,.bmp" />
              <span className="font-normal text-muted">PDF, Word, Excel, PowerPoint or image. Up to 10 MB.</span>
            </label>
          )}
          {generate && (
            <>
              <label className="grid gap-1 text-xs font-medium text-ink">
                Document type
                <select required className="select" value={category} onChange={(event) => setCategory(event.target.value as DocumentCategory)}>
                  <option value="" disabled>Select a document type</option>
                  {Object.entries(documentDrafts).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-medium text-ink">
                Document title
                <input name="title" className="input" required maxLength={160} placeholder={draft?.heading ?? "Enter a title"} />
              </label>
              {draft && !template && (
                <label className="grid gap-1 text-xs font-medium text-ink">
                  Prepared for
                  <input name="recipient" className="input" maxLength={140} defaultValue={scope?.name} />
                </label>
              )}
              {draft && <div key={category} className="grid gap-3">
                {draft.fields.map((heading, index) => (
                  <label key={heading} className="grid gap-1 text-xs font-medium text-ink">
                    {heading}
                    <textarea name={`section-${index}`} className="input min-h-20" rows={3} maxLength={4000} />
                  </label>
                ))}
              </div>}
            </>
          )}
          {(upload || action === "category") && <CategoryField value={category} onChange={setCategory} />}
          {createsFile && scope && <p className="text-sm text-muted">Linked to <strong className="text-ink">{scope.name}</strong></p>}
          {((createsFile && !scope && !template) || action === "link") && <RecordFields value={record} onChange={setRecord} records={records} loadingCompanies={loadingCompanies} />}
          {action === "rename" && <label className="grid gap-1 text-xs font-medium text-ink">File name<input name="name" className="input" required maxLength={180} defaultValue={document?.name} /></label>}
          {deleting && <p className="text-sm text-ink">Permanently delete <strong className="break-all">{document?.name}</strong>?</p>}
        </fieldset>
        {createsFile && busy && (
          <div role="status" className="grid gap-1 text-xs text-muted">
            <span>{progress === 100 ? "Saving file..." : generate && progress === 0 ? "Generating PDF..." : `Uploading ${progress}%`}</span>
            <progress aria-label="Upload progress" max={100} value={progress} className="w-full accent-emerald" />
          </div>
        )}
        {error && <p role="alert" className="rounded-lg bg-clay/10 px-3 py-2 text-sm text-clay">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className={deleting ? "btn-secondary text-clay" : "btn-primary"} disabled={busy}>
            {busy ? "Working..." : upload ? "Upload" : generate ? "Generate PDF" : deleting ? "Delete document" : "Save changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
