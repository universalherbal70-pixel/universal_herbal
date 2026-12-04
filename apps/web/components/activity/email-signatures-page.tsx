"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, Save } from "lucide-react";
import type { MailSignature, SaveMailSignatureInput } from "@herbal/types";
import { PageHeader } from "@/components/ui/page-header";
import { listMailSignatures, saveMailSignature } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

const blank: SaveMailSignatureInput = { name: "", body: "", linkLabel: "", linkUrl: "", isDefault: false };

function linkPreview(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {
    // The link is still being edited.
  }
  return undefined;
}

export function EmailSignaturesPage() {
  const { state, user } = useCrm();
  const [signatures, setSignatures] = useState<MailSignature[]>();
  const [draft, setDraft] = useState<SaveMailSignatureInput>(blank);
  const [active, setActive] = useState<string>();
  const [attempt, retry] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const previewLink = linkPreview(draft.linkUrl);

  useEffect(() => {
    if (!user?.id) return;
    let current = true;
    listMailSignatures().then(
      (list) => {
        if (!current) return;
        const initial = list.find(({ isDefault }) => isDefault) ?? list[0];
        setSignatures(list);
        setDraft(initial ?? blank);
        setActive(initial?.id);
      },
      (caught: Error) => { if (current) setLoadError(caught.message); },
    );
    return () => { current = false; };
  }, [attempt, user?.id]);

  function newSignature() {
    setActive(undefined);
    setDraft({
      ...blank,
      isDefault: !signatures?.length,
      body: ["Best,", user?.name, "", state.settings.businessName?.trim(), user?.email].filter((line) => line !== undefined).join("\n").trim(),
    });
    setError("");
    setNotice("");
  }

  function choose(id: string) {
    const signature = signatures?.find((item) => item.id === id);
    if (!signature) { newSignature(); return; }
    setActive(signature.id);
    setDraft(signature);
    setError("");
    setNotice("");
  }

  function change<Key extends keyof SaveMailSignatureInput>(key: Key, value: SaveMailSignatureInput[Key]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setNotice("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!draft.name.trim() || !draft.body.trim()) { setError("Enter a signature name and its text."); return; }
    if (draft.linkLabel?.trim() && !draft.linkUrl?.trim()) { setError("Enter the URL for your signature link."); return; }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const signature = await saveMailSignature({
        ...draft,
        linkLabel: draft.linkLabel?.trim() || undefined,
        linkUrl: draft.linkUrl?.trim() || undefined,
      }, active);
      setSignatures((current) => [signature, ...(current ?? []).filter(({ id }) => id !== signature.id)
        .map((item) => signature.isDefault ? { ...item, isDefault: false } : item)]);
      setActive(signature.id);
      setDraft(signature);
      setNotice("Signature saved.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the signature.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="@container space-y-5">
      <PageHeader eyebrow="Email / Signatures" title="Email Signatures" actions={<>
        <Link className="btn-secondary" href="/activity/email"><ArrowLeft aria-hidden="true" className="size-4" /> Inbox</Link>
        <button type="button" className="btn-primary" disabled={!signatures || busy} onClick={newSignature}><Plus aria-hidden="true" className="size-4" /> New Signature</button>
      </>} />
      {loadError ? (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm" role="alert"><span className="text-clay">{loadError}</span>
          <button type="button" className="btn-secondary" onClick={() => { setLoadError(""); retry(attempt + 1); }}>Retry</button>
        </div>
      ) : !signatures ? <p className="card p-5 text-sm text-muted" role="status">Loading signatures...</p> : (
        <div className="grid items-start gap-4 @min-[40rem]:grid-cols-2">
          <section className="card min-w-0" aria-label="Signature editor">
            <header className="border-b border-line px-5 py-4">
              <h2 className="section-title">{active ? (draft.isDefault ? "Default Signature" : "Edit Signature") : "New Signature"}</h2>
            </header>
            <form className="space-y-4 p-4 sm:p-5" onSubmit={save}>
              <fieldset className="grid gap-3" disabled={busy}>
                {signatures.length > 0 && <label className="grid gap-1 text-sm font-medium">Saved signatures
                  <select className="select" value={active ?? ""} onChange={(event) => choose(event.target.value)}>
                    <option value="">New signature</option>
                    {signatures.map(({ id, name, isDefault }) => <option key={id} value={id}>{name}{isDefault ? " (default)" : ""}</option>)}
                  </select>
                </label>}
                <label className="grid gap-1 text-sm font-medium">Signature name<input className="input" value={draft.name} required maxLength={80} placeholder="Work signature" onChange={(event) => change("name", event.target.value)} /></label>
                <label className="grid gap-1 text-sm font-medium">Signature text<textarea className="textarea min-h-44" rows={7} value={draft.body} required maxLength={2000} onChange={(event) => change("body", event.target.value)} /></label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid min-w-0 gap-1 text-sm font-medium">Link label<input className="input" value={draft.linkLabel ?? ""} maxLength={100} placeholder="Book a meeting" onChange={(event) => change("linkLabel", event.target.value)} /></label>
                  <label className="grid min-w-0 gap-1 text-sm font-medium">Link URL<input className="input" type="url" value={draft.linkUrl ?? ""} maxLength={1000} placeholder="https://" onChange={(event) => change("linkUrl", event.target.value)} /></label>
                </div>
                <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" className="size-4 accent-emerald" checked={draft.isDefault} onChange={(event) => change("isDefault", event.target.checked)} /> Use as my default signature</label>
              </fieldset>
              {error && <p role="alert" className="text-sm text-clay">{error}</p>}
              {notice && <p role="status" className="text-sm text-forest">{notice}</p>}
              <button type="submit" className="btn-primary" disabled={busy}><Save aria-hidden="true" className="size-4" /> {busy ? "Saving..." : "Save"}</button>
            </form>
          </section>
          <section className="card min-w-0" aria-label="Signature preview">
            <header className="border-b border-line px-5 py-4"><h2 className="section-title">Preview</h2></header>
            <div className="p-4 sm:p-5">
              <div className="min-h-64 space-y-4 rounded-xl border border-line bg-paper/70 p-4 text-sm text-ink">
                <p>Hi Avery,</p>
                <p>Thanks for your time today. I&apos;ve included the details we discussed.</p>
                {draft.body.trim() ? <p className="whitespace-pre-wrap break-words">{draft.body}</p> : <p className="text-muted">Your signature will appear here.</p>}
                {previewLink && <a href={previewLink} className="block break-all font-medium text-forest underline" target="_blank" rel="noopener noreferrer">{draft.linkLabel || previewLink}</a>}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
