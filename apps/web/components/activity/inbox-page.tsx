"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Archive, BarChart3, Clock3, FileText, Inbox, MailPlus, PenLine, RefreshCw, Send, SquarePen, Star, Trash2, Undo2 } from "lucide-react";
import type { MailChanges, MailFolder, MailMessage } from "@herbal/types";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { useToast } from "@/components/ui/toast";
import { changeMail, listMail } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { cn, formatOptionalDateTime, timeAgoWithReference } from "@/lib/utils";
import { ComposeMail } from "./compose-mail";

type Folder = MailFolder | "starred" | "archive" | "trash";
const folders = [
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "sent", label: "Sent", icon: Send },
  { id: "drafts", label: "Drafts", icon: FileText },
  { id: "scheduled", label: "Scheduled", icon: Clock3 },
  { id: "starred", label: "Starred", icon: Star },
  { id: "archive", label: "Archive", icon: Archive },
  { id: "trash", label: "Trash", icon: Trash2 },
] as const;

function inFolder(message: MailMessage, folder: Folder) {
  if (folder === "trash") return message.trashed;
  if (message.trashed) return false;
  if (folder === "starred") return message.starred;
  if (folder === "archive") return message.archived;
  return !message.archived && message.folder === folder;
}

export function InboxPage({ messageId }: { messageId?: string }) {
  const opened = useRef(false);
  const { user } = useCrm();
  const { toast } = useToast();
  const [folder, setFolder] = useState<Folder>("inbox");
  const [messages, setMessages] = useState<MailMessage[]>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [form, setForm] = useState<{ draft?: MailMessage; received?: boolean }>();
  const [preview, setPreview] = useState<string>();
  const changing = useRef(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => new Date().toISOString());

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const timer = window.setInterval(() => setNow(new Date().toISOString()), 60000);
    listMail().then(
      (data) => {
        if (!active) return;
        setMessages(data);
        setError("");
        if (!messageId || opened.current) return;
        const entry = data.find(item => item.id === messageId && !item.trashed);
        if (!entry) {
          setError("This email is no longer available.");
          return;
        }
        opened.current = true;
        setFolder(entry.archived ? "archive" : entry.folder);
        if (entry.folder === "drafts" || entry.folder === "scheduled") setForm({ draft: entry });
        else setPreview(entry.id);
      },
      (caught: Error) => { if (active) setError(caught.message); },
    );
    return () => { active = false; window.clearInterval(timer); };
  }, [user?.id, attempt, messageId]);

  const title = folders.find(({ id }) => id === folder)?.label ?? "Inbox";
  const mailbox = messages ?? [];
  const folderMessages = mailbox.filter((message) => inFolder(message, folder));
  const folderCounts = new Map(folders.map(({ id }) => [id, mailbox.filter((message) => inFolder(message, id)).length]));
  const unread = folder === "inbox" ? folderMessages.filter((message) => !message.read).length : 0;
  const query = search.trim().toLowerCase();
  const results = query
    ? folderMessages.filter((message) => [message.subject, message.body, message.senderName, message.address].some((part) => part?.toLowerCase().includes(query)))
    : folderMessages;
  const pagination = usePagination(results, JSON.stringify([folder, search]));
  const pageIds = pagination.items.map(({ id }) => id);
  const selectedPage = pageIds.filter((id) => selected.includes(id));
  const allChecked = pageIds.length > 0 && pageIds.length === selectedPage.length;
  const message = messages?.find(({ id }) => id === preview);

  function apply(updated: MailMessage[]) {
    setMessages((current) => {
      const merged = new Map((current ?? []).map((entry) => [entry.id, entry]));
      for (const entry of updated) merged.set(entry.id, entry);
      return [...merged.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    });
  }

  async function change(changes: MailChanges, clear = false) {
    if (changing.current || !changes.ids.length) return;
    changing.current = true;
    setBusy(true);
    try {
      apply(await changeMail(changes));
      if (clear) setSelected([]);
    } catch (caught) {
      toast({ title: "Could not update email", description: caught instanceof Error ? caught.message : undefined, tone: "error" });
    } finally {
      changing.current = false;
      setBusy(false);
    }
  }

  function open(entry: MailMessage) {
    if (!entry.trashed && (entry.folder === "drafts" || entry.folder === "scheduled")) {
      setForm({ draft: entry });
      return;
    }
    setPreview(entry.id);
    if (entry.folder === "inbox" && !entry.read) void change({ ids: [entry.id], read: true });
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Activity / Email" title={title} titleBadge={folder === "inbox" && unread > 0 ? <span className="ml-2 inline-block rounded-full bg-mint px-2 py-1 align-middle font-sans text-xs font-semibold text-forest">{unread} new</span> : undefined} description="Manage conversations, drafts and sent mail."
        actions={<><Link href="/activity/email/signatures" className="btn-secondary"><PenLine aria-hidden="true" className="size-4" /> Signatures</Link><Link href="/activity/email/tracking" className="btn-secondary"><BarChart3 aria-hidden="true" className="size-4" /> Tracking</Link><Link href="/activity/email/compose" className="btn-primary"><SquarePen aria-hidden="true" className="size-4" /> Compose</Link></>} />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(12rem,1fr)_minmax(0,3fr)]">
        <nav aria-label="Email folders" className="card scroll-thin flex gap-1 overflow-x-auto p-2 lg:block lg:space-y-1 lg:p-3">
          {folders.map(({ id, label, icon: Icon }) => {
            const active = folder === id;
            const count = folderCounts.get(id) ?? 0;
            return (
              <button key={id} type="button" aria-pressed={active}
                className={cn("flex shrink-0 items-center gap-2 rounded-lg px-2 py-3 text-left text-sm focus-visible:outline-emerald lg:w-full", active ? "bg-mint font-bold text-forest" : "text-ink-soft hover:bg-paper")}
                onClick={() => { setFolder(id); setSelected([]); setSearch(""); }}>
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                <span className="flex-1 whitespace-nowrap">{label}</span>
                {messages && <span className="rounded-full bg-mint px-2 py-0.5 text-xs font-semibold text-forest">{count}</span>}
              </button>
            );
          })}
        </nav>
        <section className="card min-w-0" aria-label={`${title} messages`}>
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-3 sm:px-4">
            <input type="checkbox" className="size-4 shrink-0 accent-emerald focus-visible:outline-emerald" aria-label="Select messages on this page"
              disabled={!pageIds.length || busy} checked={allChecked}
              onChange={() => setSelected((current) => allChecked ? current.filter((id) => !pageIds.includes(id)) : [...new Set([...current, ...pageIds])])} />
            <input type="search" className="input min-w-0 flex-1 sm:max-w-80" value={search} aria-label={`Search ${title}`} placeholder={`Search ${title.toLowerCase()}`}
              onChange={(event) => { setSearch(event.target.value); setSelected([]); }} />
            <div className="ml-auto flex flex-wrap items-center gap-1">
              {selected.length ? <>
                {folder === "trash" ? <button type="button" className="icon-btn" title="Restore selected" aria-label="Restore selected" disabled={busy} onClick={() => void change({ ids: selected, trashed: false }, true)}><Undo2 aria-hidden="true" className="size-4" /></button>
                  : <button type="button" className="icon-btn" title={folder === "archive" ? "Unarchive selected" : "Archive selected"} aria-label={folder === "archive" ? "Unarchive selected" : "Archive selected"} disabled={busy} onClick={() => void change({ ids: selected, archived: folder !== "archive" }, true)}><Archive aria-hidden="true" className="size-4" /></button>}
                {folder !== "trash" && <button type="button" className="icon-btn" title="Move selected to trash" aria-label="Move selected to trash" disabled={busy} onClick={() => void change({ ids: selected, trashed: true }, true)}><Trash2 aria-hidden="true" className="size-4" /></button>}
              </> : folder === "inbox" && (
                <button type="button" className="icon-btn" disabled={!messages || busy} title="Log received email" aria-label="Log received email" onClick={() => setForm({ received: true })}><MailPlus aria-hidden="true" className="size-4" /></button>
              )}
              <button type="button" className="icon-btn" title="Refresh email" aria-label="Refresh email" disabled={busy} onClick={() => { setError(""); setAttempt(attempt + 1); }}><RefreshCw aria-hidden="true" className="size-4" /></button>
            </div>
          </div>
          {error ? <div role="alert" className="flex justify-between gap-3 p-4 text-sm"><p className="text-clay">{error}</p><button type="button" className="btn-secondary" onClick={() => { setError(""); setAttempt(attempt + 1); }}>Retry</button></div>
            : !messages ? <p role="status" className="p-5 text-sm text-muted">Loading email...</p>
              : !results.length ? <div className="p-4"><EmptyState icon={<Inbox aria-hidden="true" className="size-5" />} title={search ? "No emails match your search" : `No messages in ${title}`} /></div>
                : <>
                  <ul className="divide-y divide-line px-3 sm:px-4">
                    {pagination.items.map((entry) => {
                      const newEmail = entry.folder === "inbox" && !entry.read;
                      const initials = entry.senderName.split(/[ @._-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

                      return (
                        <li key={entry.id} className="flex items-start gap-2 py-3.5 sm:items-center sm:gap-3">
                          <input type="checkbox" className="mt-1 size-4 shrink-0 accent-emerald sm:mt-0" aria-label={`Select ${entry.subject}`} checked={selected.includes(entry.id)} disabled={busy}
                            onChange={() => setSelected((current) => current.includes(entry.id) ? current.filter((id) => id !== entry.id) : [...current, entry.id])} />
                          <button type="button" aria-label={entry.starred ? "Remove star" : "Star email"} aria-pressed={entry.starred} disabled={busy}
                            className={cn("grid size-6 shrink-0 place-items-center rounded focus-visible:outline-emerald", entry.starred ? "text-amber-600" : "text-muted hover:text-forest")}
                            onClick={() => void change({ ids: [entry.id], starred: !entry.starred })}><Star aria-hidden="true" className={cn("size-4", entry.starred && "fill-current")} /></button>
                          <button type="button" disabled={busy} className="flex min-w-0 flex-1 items-start gap-2 rounded text-left focus-visible:outline-emerald sm:items-center sm:gap-3" onClick={() => open(entry)}>
                            <Avatar initials={initials || "?"} name={entry.senderName} size="sm" />
                            <span className="min-w-0 flex-1">
                              <span className={cn("block truncate text-sm text-ink", newEmail ? "font-bold" : "font-semibold")}>{entry.senderName}</span>
                              <span className={cn("block truncate text-sm", newEmail ? "font-semibold text-ink" : "text-ink-soft")}>{entry.subject}</span>
                            </span>
                            <time dateTime={entry.scheduledAt ?? entry.createdAt} className="shrink-0 text-xs text-muted" title={formatOptionalDateTime(entry.scheduledAt ?? entry.createdAt)}>
                              {entry.scheduledAt ? formatOptionalDateTime(entry.scheduledAt) : timeAgoWithReference(entry.createdAt, now)}
                            </time>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <Pagination label="Email pages" {...pagination} onPageChange={(page) => { setSelected([]); pagination.onPageChange(page); }} />
                </>}
        </section>
      </div>
      {message && <Modal open title={message.subject} description={message.address ? `${message.senderName} <${message.address}>` : message.senderName} onClose={() => setPreview(undefined)}>
        <p className="whitespace-pre-wrap break-words text-sm text-ink-soft">{message.body || "No message content saved."}</p>
      </Modal>}
      {form && <ComposeMail draft={form.draft} received={form.received} onClose={() => setForm(undefined)} onSaved={(saved) => {
        apply([saved]);
        setFolder(saved.folder);
        setSelected([]);
        setSearch("");
        setForm(undefined);
        toast({ title: saved.folder === "drafts" ? "Draft saved" : saved.folder === "scheduled" ? "Planned draft saved" : saved.folder === "sent" ? "Email sent" : "Email logged" });
      }} />}
    </div>
  );
}
