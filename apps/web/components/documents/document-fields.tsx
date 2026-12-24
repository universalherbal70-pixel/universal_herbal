"use client";

import type { DocumentCategory, DocumentRecordKind } from "@herbal/types";
import { documentCategories, recordKinds } from "@/lib/documents";

export type RecordChoice = { kind: DocumentRecordKind | ""; id: string };
export type RecordOptions = Record<DocumentRecordKind, { id: string; name: string }[]>;

export function CategoryOptions() {
  return Object.entries(documentCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>);
}

export function RecordFields({ value, onChange, records, filter = false, loadingCompanies = false }: {
  value: RecordChoice;
  onChange: (value: RecordChoice) => void;
  records: RecordOptions;
  filter?: boolean;
  loadingCompanies?: boolean;
}) {
  const selectClass = filter ? "select w-auto max-w-full py-2 text-[11.5px]" : "select";
  return (
    <>
      <label className="grid gap-1 text-xs font-medium text-ink">
        <span className={filter ? "sr-only" : undefined}>Linked record type</span>
        <select className={selectClass} value={value.kind} onChange={(event) => onChange({ kind: event.target.value as RecordChoice["kind"], id: "" })}>
          <option value="">{filter ? "All record types" : "No linked record"}</option>
          {Object.entries(recordKinds).filter(([key]) => key !== "lead" || value.kind === "lead").map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
        </select>
      </label>
      {value.kind && (
        <label className="grid min-w-0 gap-1 text-xs font-medium text-ink">
          <span className={filter ? "sr-only" : undefined}>{recordKinds[value.kind]}</span>
          <select className={selectClass} value={value.id} required={!filter} onChange={(event) => onChange({ ...value, id: event.target.value })}>
            <option value="">{filter ? "Any record" : "Select a record"}</option>
            {loadingCompanies && value.kind === "company" && <option disabled>Loading companies...</option>}
            {records[value.kind].map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      )}
    </>
  );
}

export function CategoryField({ value, onChange }: { value: DocumentCategory | ""; onChange: (category: DocumentCategory) => void }) {
  return (
    <label className="grid gap-1 text-xs font-medium text-ink">
      Document type
      <select className="select" required value={value} onChange={(event) => onChange(event.target.value as DocumentCategory)}>
        <option value="" disabled>Select a document type</option>
        <CategoryOptions />
      </select>
    </label>
  );
}
