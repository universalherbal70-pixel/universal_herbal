"use client";

import { useState, type ReactNode } from "react";
import { RecordTaskTimeline } from "@/components/tasks/record-task-timeline";
import type { DocumentLink, TaskRecordKind } from "@herbal/types";
import { DocumentsWorkspace } from "./documents-workspace";

export function RecordDocumentTabs({ record, activityKind = record.kind, children }: { record: DocumentLink; activityKind?: TaskRecordKind; children: ReactNode }) {
  const [active, setActive] = useState("Details");
  const showDocuments = record.kind !== "deal" && activityKind !== "lead";
  return (
    <>
      <div className="flex gap-4 border-b border-line" aria-label="Record views">
        {(showDocuments ? ["Details", "Activity", "Documents"] : ["Details", "Activity"]).map((tab) => (
          <button key={tab} type="button" aria-pressed={active === tab}
            className={`border-b-2 px-1 pb-2.5 text-sm font-semibold focus-visible:outline-emerald ${active === tab ? "border-emerald text-forest" : "border-transparent text-muted hover:text-ink"}`}
            onClick={() => setActive(tab)}>{tab}</button>
        ))}
      </div>
      {showDocuments && active === "Documents" ? <DocumentsWorkspace scope={record} />
        : active === "Activity" ? <RecordTaskTimeline kind={activityKind} id={record.id} />
        : children}
    </>
  );
}
