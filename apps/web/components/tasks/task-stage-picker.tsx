"use client";

import { useId, useRef, useState } from "react";
import { usePopoverScroll } from "@/lib/popover-scroll";
import { ChevronDown, Search } from "lucide-react";
import type { TaskStatus } from "@herbal/types";
import { taskStatuses } from "@/lib/tasks";

const colors: Record<TaskStatus, string> = {
  todo: "bg-[#006de0] text-white",
  "in-progress": "bg-[#007d80] text-white",
  waiting: "bg-[#c53c00] text-white",
  done: "bg-[#008441] text-white",
  deferred: "bg-neutral-100 text-neutral-900",
};

function StageLabel({ status }: { status: TaskStatus }) {
  return <span className={"inline-block whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold " + colors[status]}>
    {taskStatuses[status]}
  </span>;
}

export function TaskStagePicker({ status, disabled, onChange }: {
  status: TaskStatus; disabled: boolean; onChange: (status: TaskStatus) => void;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const matches = (Object.keys(taskStatuses) as TaskStatus[]).filter(key =>
    taskStatuses[key].toLowerCase().includes(query.trim().toLowerCase()));

  function position(node: HTMLElement) {
    const box = trigger.current?.getBoundingClientRect();
    if (!box) return;
    const width = Math.min(20 * parseFloat(getComputedStyle(document.documentElement).fontSize), window.innerWidth - 24);
    const left = Math.max(12, Math.min(box.left - width / 2 + box.width / 2, window.innerWidth - width - 12));
    const above = box.top >= 362 || box.top > window.innerHeight - box.bottom;
    const room = above ? box.top : window.innerHeight - box.bottom;
    const style = node.style;
    style.left = left + "px";
    style.top = above ? "auto" : box.bottom + 18 + "px";
    style.bottom = above ? window.innerHeight - box.top + 18 + "px" : "auto";
    style.setProperty("--room", Math.max(100, room - 32) + "px");
    style.setProperty("--arrow", box.left + box.width / 2 - left + "px");
    node.dataset.side = above ? "above" : "below";
  }
  usePopoverScroll(panel, trigger, position);

  function choose(key: TaskStatus) {
    panel.current?.hidePopover();
    trigger.current?.focus();
    if (key !== status) onChange(key);
  }
  return <>
    <button ref={trigger} type="button" popoverTarget={id} aria-label={"Task stage: " + taskStatuses[status]}
      disabled={disabled} className="inline-flex items-center gap-1 disabled:opacity-60">
      <StageLabel status={status}/><ChevronDown className="size-4"/>
    </button>
    <div ref={panel} id={id} popover="auto" aria-label="Choose task stage"
      className="fixed inset-auto m-0 w-[min(20rem,calc(100vw-24px))] overflow-visible rounded-2xl border border-line bg-surface text-ink shadow-xl"
      onBeforeToggle={event => {
        if (event.newState !== "open") return;
        setQuery("");
        position(event.currentTarget);
        requestAnimationFrame(() => panel.current?.querySelector("input")?.focus());
      }}
      onKeyDown={event => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        const items = [...event.currentTarget.querySelectorAll<HTMLElement>("input,button")];
        const index = items.indexOf(event.target as HTMLElement);
        items[(index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
      }}>
      <span aria-hidden="true" className="absolute left-[var(--arrow)] size-5 -translate-x-1/2 rotate-45 border-line bg-surface [[data-side=above]>&]:-bottom-2.5 [[data-side=above]>&]:border-r [[data-side=above]>&]:border-b [[data-side=below]>&]:-top-2.5 [[data-side=below]>&]:border-l [[data-side=below]>&]:border-t"/>
      <div className="relative flex max-h-[var(--room)] flex-col overflow-hidden rounded-2xl bg-surface">
        <label className="relative block bg-neutral-100 p-4">
          <input type="search" aria-label="Search task stages" placeholder="Search" value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => { if (event.key === "Enter" && matches.length) { event.preventDefault(); choose(matches[0]); } }}
            className="h-12 w-full rounded-full border border-neutral-400 bg-white pl-5 pr-11 text-base text-neutral-900 outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"/>
          <Search className="pointer-events-none absolute right-8 top-1/2 size-5 -translate-y-1/2 text-neutral-600"/>
        </label>
        <div className="overflow-y-auto overscroll-contain">
          {matches.map(key => <button key={key} type="button" aria-pressed={key === status} onClick={() => choose(key)}
            className="block min-h-[50px] w-full px-5 text-left hover:bg-neutral-100 focus-visible:bg-neutral-100 aria-pressed:bg-neutral-100">
            <StageLabel status={key}/>
          </button>)}
          {!matches.length && <p className="p-5 text-sm text-muted">No matching stages</p>}
        </div>
      </div>
    </div>
  </>;
}
