"use client";

import { useMemo, useState } from "react";
import type { LeadStage } from "@herbal/types";
import { Tabs } from "@/components/ui/tabs";

function readOrder(key: string) {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(saved) && saved.every(id => typeof id === "string")) return saved as string[];
  } catch {
    // Reordering still works when browser storage is unavailable.
  }
  return [];
}

export function useStageTabs<T extends { id: string; label: string }>(
  kind: "lead" | "deal", userId: string | undefined, stages: readonly T[], records: { stage: LeadStage }[],
  ready: boolean, status: (stage: LeadStage) => string = stage => stage,
) {
  const key = `${kind}-stage-tabs:${userId}`;
  const [selection, select] = useState("all");
  const [saved, setSaved] = useState<{ key: string; ids: string[] }>();
  const order = useMemo(() => saved?.key === key ? saved.ids : userId ? readOrder(key) : [], [key, saved, userId]);
  const ids = [...new Set([...order, "all", ...stages.map(stage => stage.id)])];
  const ordered = ids.flatMap(id => stages.filter(stage => stage.id === id));
  const counts = new Map<string, number>();
  for (const record of records) {
    const id = status(record.stage);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  const items = [{ id: "all", label: "All" }, ...stages]
    .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
    .map(({ id, label }) => ({ id, label, count: ready ? (id === "all" ? records.length : counts.get(id) ?? 0) : undefined }));

  const tabBar = (
    <Tabs className="max-sm:flex-wrap max-sm:rounded-2xl" layoutId={`${kind}-stage-tabs`}
      items={items} value={selection} onChange={select} onReorder={(next) => {
        setSaved({ key, ids: next });
        try {
          if (userId) localStorage.setItem(key, JSON.stringify(next));
        } catch {
          // Keep the in-memory order for this visit.
        }
      }} />
  );
  return { tabBar, selection, select, ordered };
}
