"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Tabs } from "@/components/ui/tabs";

const builtins = (kind: string) => [
  { id: "all", label: kind === "company" ? "All Companies" : "All Contacts" },
  { id: "mine", label: kind === "company" ? "My Companies" : "My Contacts" },
];
export type QuickFilters = Partial<Record<"creator" | "stage" | "created" | "activity" | "status" | "type", { exclude?: boolean; values?: string[]; from?: string; to?: string; preset?: string }>>;
const emptyFilters = { quick: {} as QuickFilters, search: "", owner: "", type: "all", status: "all" };
type DirectoryTab = { id: string; label: string; filters?: typeof emptyFilters };

function readTabs(key: string, kind: string): DirectoryTab[] {
  const defaults = builtins(kind);
  try {
    const saved = localStorage.getItem(key);
    if (saved === "mine") return [...defaults].reverse();
    const tabs: DirectoryTab[] = JSON.parse(saved ?? "[]");
    if (Array.isArray(tabs) && new Set(tabs.map((tab) => tab.id)).size === tabs.length &&
      tabs.length > 0 &&
      tabs.every((tab) => typeof tab.label === "string" && typeof tab.id === "string" &&
        (defaults.some(({ id }) => id === tab.id) || (typeof tab.filters?.search === "string" &&
          typeof tab.filters.owner === "string" && typeof tab.filters.type === "string")))) return tabs;
  } catch {
    // Fall back to the built-in views if browser storage is unavailable.
  }
  return defaults;
}

export function useDirectoryTabs(kind: "company" | "contact", user: { id: string } | undefined | null,
  total: number, mineCount: number, countMatches: (filters: typeof emptyFilters) => number, initialType = "all") {
  const defaults = builtins(kind);
  const layoutId = `${kind}-owner-tabs`;
  const storageKey = `${kind}-tabs:${user?.id}`;
  const [tabs, setTabs] = useState<DirectoryTab[]>(() => user ? readTabs(storageKey, kind) : defaults);
  const [scope, setScope] = useState(() => tabs.some((tab) => tab.id === "all") ? "all" : tabs[0].id);
  const [showClose, setShowClose] = useState(false);
  useEffect(() => {
    if (!showClose) return;
    function dismiss(event: MouseEvent) {
      if (event.target instanceof Element && event.target.closest(`[data-closable-tab="${layoutId}"]`)) return;
      setShowClose(false);
    }
    document.addEventListener("click", dismiss, true);
    return () => document.removeEventListener("click", dismiss, true);
  }, [showClose, layoutId]);
  const [filters, setFilters] = useState({ ...emptyFilters, type: initialType });
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const active = tabs.find((tab) => tab.id === scope)!;
  const { search, type, owner, quick = {} } = active.filters ?? filters;
  const hiddenDefaults = defaults.filter(({ id }) => !tabs.some((tab) => tab.id === id));
  const duplicate = [...tabs, ...hiddenDefaults].some((tab) => tab.label.toLowerCase() === name.trim().toLowerCase());

  function saveTabs(next: DirectoryTab[]) {
    setTabs(next);
    try {
      if (user) localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Changes still work for the current visit.
    }
  }

  function updateFilters(patch: Partial<typeof emptyFilters>) {
    if (!active.filters) return setFilters({ ...filters, ...patch });
    saveTabs(tabs.map((tab) => tab === active ? { ...tab, filters: { ...active.filters!, ...patch } } : tab));
  }

  function selectTab(id: string, clicked = false) {
    setShowClose(clicked);
    if (scope === id) return;
    setScope(id);
    setFilters(emptyFilters);
  }

  const tabBar = (
    <>
      <Tabs className={kind === "company" ? "max-sm:[&_button]:min-h-10 max-sm:[&_button]:whitespace-nowrap" : undefined}
        items={tabs.map((tab) => ({
        ...tab,
        mobileLabel: kind !== "company" ? undefined : tab.id === "all" ? "All" : tab.id === "mine" ? "Mine" : undefined,
        onRemove: tab === active && showClose && (tabs.length > 1 || tab.filters) ? () => {
          const remaining = tabs.filter((item) => item !== tab);
          if (!remaining.length) remaining.push(defaults[0]);
          saveTabs(remaining);
          selectTab(remaining[0].id);
        } : undefined,
        count: tab.filters ? countMatches(tab.filters)
          : tab.id === "mine" ? mineCount : total,
      }))} value={scope} onChange={(id) => selectTab(id, true)} layoutId={layoutId}
        onReorder={(ids) => saveTabs(ids.map((id) => tabs.find((tab) => tab.id === id)!))}>
        <button type="button" aria-label={`Add ${kind} tab`} title={`Add ${kind} tab`} disabled={!user}
          className="icon-btn size-8 shrink-0" onClick={() => { setName(""); setAdding(true); }}>
          <Plus className="size-4" />
        </button>
      </Tabs>
      <Modal open={adding} onClose={() => setAdding(false)} size="sm" title={`Add ${kind} tab`}
        description="This tab saves your search and filters in this browser. Removing a tab keeps all records.">
        {hiddenDefaults.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {hiddenDefaults.map((tab) => (
              <button key={tab.id} type="button" className="btn-secondary" onClick={() => {
                saveTabs([...tabs, tab]);
                selectTab(tab.id);
                setAdding(false);
              }}>Restore {tab.label}</button>
            ))}
          </div>
        )}
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim() || duplicate) return;
          const id = crypto.randomUUID();
          saveTabs([...tabs, { id, label: name.trim(), filters: { quick, search, type, status: active.filters?.status ?? filters.status, owner: scope === "mine" ? user?.id ?? "" : owner } }]);
          selectTab(id);
          setAdding(false);
        }}>
          <label className="block"><span className="label">Tab name</span>
            <input autoFocus required maxLength={40} className="input" placeholder="Regional distributors"
              value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          {duplicate && <p role="alert" className="text-sm text-clay">This tab name is already in use.</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setAdding(false)}>Cancel</button>
            <button type="submit" disabled={!name.trim() || duplicate} className="btn-primary">
              Add tab
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
  return { tabBar, quick, scope, search, type, owner, status: active.filters?.status ?? filters.status, updateFilters };
}
