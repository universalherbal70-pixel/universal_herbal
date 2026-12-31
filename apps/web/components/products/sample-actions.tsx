"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { hasAdminAccess, type SampleRequest } from "@herbal/types";
import { deleteSampleRequest, listSampleAssignees } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { sampleNumber } from "@/lib/sample-requests";
import { RecordRowActions } from "@/components/ui/record-row-actions";
import { useToast } from "@/components/ui/toast";
import { SampleRequestForm } from "./sample-request-form";

export function SampleActions({ row, currentId, onChange }: {
  row: SampleRequest; currentId?: string; onChange: (saved?: SampleRequest) => void;
}) {
  const { state, user, error } = useCrm();
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [people, setPeople] = useState<Awaited<ReturnType<typeof listSampleAssignees>>>();
  if (!hasAdminAccess(user?.role)) return null;
  const title = sampleNumber(row.number) + " " + row.productName;
  async function edit() {
    setLoading(true);
    try {
      setPeople(await listSampleAssignees());
    } catch {
      toast({ title: "Could not load employees", tone: "error" });
    } finally {
      setLoading(false);
    }
  }
  return <>
    <button type="button" className="icon-btn size-8" title="Edit sample request" aria-label={"Edit " + title}
      disabled={loading} onClick={edit}><Pencil className="size-3.5" /></button>
    <SampleDelete row={row} onDeleted={() => {
      onChange();
      if (row.id === currentId) router.replace("/samples");
    }} />
    {people && <SampleRequestForm item={row} customers={state.customers} products={state.products}
      assignees={people} defaultAssignee={user?.id ?? ""} catalogueError={error}
      onClose={() => setPeople(undefined)} onSaved={saved => { setPeople(undefined); onChange(saved); }} />}
  </>;
}

export function SampleDelete({ row, onDeleted, disabled }: {
  row: SampleRequest; onDeleted: () => void; disabled?: boolean;
}) {
  return <RecordRowActions title={sampleNumber(row.number) + " " + row.productName}
    deleteLabel="Delete sample request" deleteDisabledReason={disabled ? "Please wait" : undefined}
    deleteDescription="This permanently removes this request and its tracking and feedback details."
    onDelete={async () => {
      await deleteSampleRequest(row.id);
      onDeleted();
    }} />;
}
