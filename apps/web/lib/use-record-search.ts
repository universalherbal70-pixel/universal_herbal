"use client";

import { useEffect, useMemo, useState } from "react";
import { searchRecords, type SearchResources } from "./api";

export function useRecordSearch<K extends keyof SearchResources>(
  resource: K,
  records: SearchResources[K][],
  search: string,
  filters: Record<string, string>,
) {
  const term = search.trim();
  const params = new URLSearchParams();
  if (term) params.set("search", term);
  for (const [key, value] of Object.entries(filters)) {
    if (value && value !== "all") params.set(key, value);
  }
  const query = params.toString();
  const [result, setResult] = useState<{
    query: string;
    source: SearchResources[K][];
    rows: SearchResources[K][];
  }>();

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const { data } = await searchRecords(resource, query, controller.signal);
        if (!controller.signal.aborted) setResult({ query, source: records, rows: data });
      } catch {
        // Keep the authenticated workspace snapshot available during network outages.
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, resource, records]);

  return useMemo(() => {
    if (result?.query !== query || result.source !== records) return records;
    const rows = result.rows.filter(row => !(resource === "customers" && "status" in row && row.status === "archived"));
    if (!term) return rows;
    // Local predicates also search related fields such as quote numbers and product identifiers.
    const combined = new Map(records.map(row => [row.id, row]));
    for (const row of rows) combined.set(row.id, row);
    return [...combined.values()];
  }, [query, records, resource, result, term]);
}
