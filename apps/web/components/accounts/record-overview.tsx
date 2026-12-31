"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { CollapsibleRecords } from "./company-records";
import type { SalesActivityKind } from "@herbal/types";
import { PanelRight, ChevronDown, CalendarDays, ClipboardCheck, Folder, Mail, Phone, StickyNote } from "lucide-react";

const quickActions = [
  ["note", "Note", StickyNote],
  ["email", "Email", Mail],
  ["call-connected", "Call", Phone],
  ["task", "Task", ClipboardCheck],
  ["meeting", "Meet", CalendarDays],
] as const;

export function QuickActions({ setQuickKind, setDocuments, activityTabs }: {
  activityTabs?: React.RefObject<{ open: (tab: "Notes" | "Emails") => void } | null>;
  setQuickKind: (kind: SalesActivityKind) => void;
  setDocuments?: (open: boolean) => void;
}) {
  return (
    <div className={`grid grid-cols-[repeat(auto-fit,minmax(2.5rem,1fr))] gap-y-2 px-2 pb-4 ${activityTabs ? "max-sm:grid-cols-3 max-sm:gap-y-4 max-sm:[&_svg]:size-10" : ""}`}>
      {quickActions.map(([kind, label, Icon]) => (
        <button key={kind} type="button" onClick={() => {
          if (activityTabs?.current && (kind === "note" || kind === "email")) {
            activityTabs.current.open(kind === "note" ? "Notes" : "Emails");
          } else setQuickKind(kind);
        }} title={activityTabs && (kind === "note" || kind === "email") ? "Show " + label + "s" : "Log " + label}
          className="flex cursor-pointer flex-col items-center gap-1 text-xs text-ink hover:text-forest">
          <Icon className="size-9 rounded-full border border-line p-2.5 hover:bg-mint" />{label}
        </button>
      ))}
      {setDocuments && <button type="button" onClick={() => setDocuments(true)} title="Documents" aria-label="Docs – Documents"
        className="flex cursor-pointer flex-col items-center gap-1 text-xs text-ink hover:text-forest">
        <Folder className="size-9 rounded-full border border-line p-2.5 hover:bg-mint" />Docs
      </button>}
    </div>
  );
}

export function RecordOverview({ children, timeline, relatedRecords, onDocuments, sample = false, salesOrder = false, contact = false, deal = false }: {
  children: ReactNode;
  timeline: ReactNode;
  relatedRecords: ReactNode;
  onDocuments?: () => void;
  sample?: boolean;
  salesOrder?: boolean;
  contact?: boolean;
  deal?: boolean;
}) {
  const [sidebar, setSidebar] = useState(true);
  if (!deal) return (
    <div className={cn("deal-workspace", !sample && !salesOrder && "record-details")}>
      <div className={cn("company-overview grid min-w-0 grid-cols-1 items-start gap-4", sidebar
        ? "lg:grid-cols-[minmax(14rem,1fr)_minmax(0,2.25fr)_minmax(14rem,1.1fr)]"
        : "lg:grid-cols-[minmax(14rem,1fr)_minmax(0,3.35fr)]")}>
        <div role="region" aria-label={salesOrder ? "Sales order information" : sample ? "Sample information" : contact ? "Contact information" : "Company information"} tabIndex={0}
          className="deal-summary scroll-thin min-w-0 space-y-4 [overflow-wrap:anywhere]">
          {children}
        </div>
        <div role="region" aria-label="Activity timeline" tabIndex={0} className="scroll-thin min-w-0">
          <button type="button" className="float-right ml-2 hidden size-8 items-center justify-center rounded-full border border-line bg-surface lg:flex"
            aria-label="Toggle related records" aria-expanded={sidebar} onClick={() => setSidebar(!sidebar)}>
            <PanelRight className="size-4" />
          </button>
          {timeline}
        </div>
        <aside aria-label="Related records" tabIndex={0} className={cn("scroll-thin min-w-0 space-y-4", !sidebar && "lg:hidden")}>
          <CollapsibleRecords.Provider value="deal">{relatedRecords}</CollapsibleRecords.Provider>
          {onDocuments && <section className="card flex flex-wrap items-center justify-between gap-2 p-4">
            <button type="button" className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold" onClick={onDocuments}>
              <ChevronDown className="size-4 -rotate-90" /> {sample || salesOrder ? "Contact files" : "Attachments"}
            </button>
            <button type="button" className="inline-flex items-center gap-1 text-sm font-semibold text-forest" aria-label={sample || salesOrder ? "Add contact file" : "Add attachment"} onClick={onDocuments}>
              Add <ChevronDown className="size-4" />
            </button>
          </section>}
        </aside>
      </div>
    </div>
  );
  return (
    <div className="company-overview grid max-sm:grid-cols-1 items-start gap-4 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)]">
      <div role="region" aria-label={deal ? "Deal information" : contact ? "Contact information" : "Company information"} tabIndex={0} className="scroll-thin min-w-0 space-y-4">
        {children}
      </div>
      <div role="region" aria-label="Activity timeline" tabIndex={0} className="scroll-thin min-w-0">
        {timeline}
      </div>
      <aside aria-label="Related records" tabIndex={0} className="scroll-thin min-w-0 space-y-4 md:col-span-2 lg:col-span-1">
        <CollapsibleRecords.Provider value={!deal}>{relatedRecords}</CollapsibleRecords.Provider>
      </aside>
    </div>
  );
}
