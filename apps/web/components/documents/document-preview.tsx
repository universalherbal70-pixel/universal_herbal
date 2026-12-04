"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Download, FileText, X } from "lucide-react";
import { formatDateTime } from "@herbal/shared";
import type { CrmDocument } from "@herbal/types";
import { documentFileUrl } from "@/lib/api";
import { documentCategories, documentRecordHref, recordKinds } from "@/lib/documents";

export function DocumentPreview({ document, onClose }: { document: CrmDocument; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<{ url?: string; error?: string }>();
  const [attempt, retry] = useState(0);
  const supported = document.mimeType === "application/pdf" || document.mimeType.startsWith("image/");

  useEffect(() => {
    const panel = dialog.current;
    panel?.showModal();
    return () => panel?.close();
  }, []);

  useEffect(() => {
    if (!supported) return;
    const controller = new AbortController();
    let url: string | undefined;
    (async () => {
      try {
        const response = await fetch(documentFileUrl(document.id, true), { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Could not load the preview.");
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setPreview({ url });
      } catch {
        if (!controller.signal.aborted) setPreview({ error: "Could not load the preview." });
      }
    })();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [document.id, supported, attempt]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="document-preview-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-none border-l border-line bg-surface p-0 text-ink shadow-lift backdrop:bg-forest-deep/35 md:w-[min(46rem,65vw)]"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-start gap-3 border-b border-line p-4 sm:p-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-mint/60 text-forest"><FileText aria-hidden="true" className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 id="document-preview-title" className="break-words text-lg font-semibold">{document.name}</h2>
            <p className="text-sm text-muted">{documentCategories[document.category]}</p>
          </div>
          <button type="button" autoFocus onClick={onClose} className="icon-btn shrink-0" aria-label="Close preview"><X className="size-4" /></button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto bg-paper/60 p-4 sm:p-5">
          {!supported ? (
            <p className="card p-5 text-sm text-muted">Download this file to open it on your device.</p>
          ) : preview?.error ? (
            <div className="card flex items-center justify-between gap-2 p-4 text-sm" role="alert">
              <span className="text-clay">{preview.error}</span>
              <button type="button" className="btn-secondary" onClick={() => { setPreview(undefined); retry(attempt + 1); }}>Retry</button>
            </div>
          ) : !preview?.url ? (
            <p role="status" className="card p-5 text-sm text-muted">Loading preview...</p>
          ) : document.mimeType === "application/pdf" ? (
            <iframe title={`PDF preview of ${document.name}`} src={preview.url} className="min-h-[45vh] w-full flex-1 rounded-xl border border-line bg-surface" />
          ) : (
            <div className="relative min-h-60 flex-1 rounded-xl border border-line bg-surface">
              <Image src={preview.url} alt={document.name} fill unoptimized className="object-contain p-2" />
            </div>
          )}
          <dl className="card grid grid-cols-2 gap-3 p-4 text-sm">
            <div><dt className="text-muted">Uploaded by</dt><dd>{document.uploadedBy ?? "Unknown user"}</dd></div>
            <div><dt className="text-muted">File size</dt><dd>{Math.max(1, Math.ceil(document.size / 1024)).toLocaleString("en-IN")} KB</dd></div>
            <div><dt className="text-muted">Last updated</dt><dd>{formatDateTime(document.updatedAt)}</dd></div>
            <div><dt className="text-muted">Linked record</dt><dd>{document.link ? <Link className="text-forest hover:underline" href={documentRecordHref(document.link.kind, document.link.id)}>{recordKinds[document.link.kind]}: {document.link.name}</Link> : "Unlinked"}</dd></div>
          </dl>
        </div>
        <footer className="flex justify-end border-t border-line p-4"><a href={documentFileUrl(document.id)} className="btn-primary"><Download aria-hidden="true" className="size-4" /> Download</a></footer>
      </div>
    </dialog>
  );
}
