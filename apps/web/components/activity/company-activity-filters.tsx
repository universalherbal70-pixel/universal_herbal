import { useId, useRef, useState } from "react";
import { usePopoverScroll } from "@/lib/popover-scroll";
import { CalendarCheck, CalendarPlus, ChevronDown, Phone, PhoneCall, Mail, MailPlus, ListChecks, SquarePen, Search, SlidersHorizontal } from "lucide-react";
import { brand } from "@herbal/config";
import { meetingOutcomes } from "@/lib/meetings";
import { callOutcomeLabels } from "@/lib/calls";
import type { CallDetails, CallOutcome, MeetingDetails, CrmTask } from "@herbal/types";
import { localDay, taskDueDay, taskPriorities, taskStatuses } from "@/lib/tasks";

const taskLabels = { date: "Due date", status: "Task status", priority: "Priority", owner: "Assigned to" };
type Field = keyof typeof taskLabels | "direction" | "outcome";
type Rule = { value: string; additional?: string[]; exclude: boolean };
export type ActivityFilters = Partial<Record<Field, Rule>>;
type Option = [string, string, string?];
const dates: Option[] = [
  ["today", "Today", "All of today"],
  ["yesterday", "Yesterday", "The previous calendar day"],
  ["tomorrow", "Tomorrow", "The next calendar day"],
  ["week", "This week", "Monday through Sunday"],
  ["next", "Next week", "Next Monday through Sunday"],
  ["past", "Past", "Before today"],
  ["future", "Upcoming", "After today"],
  ["none", "No due date", "Tasks without a deadline"],
];

function matchesDate(due: string | null, value: string, today: Date) {
  if (!due) return value === "none";
  function offset(days: number) {
    const date = new Date(today);
    date.setDate(date.getDate() + days);
    return localDay(date);
  }
  const monday = -((today.getDay() + 6) % 7);
  switch (value) {
    case "today": return due === offset(0);
    case "yesterday": return due === offset(-1);
    case "tomorrow": return due === offset(1);
    case "week": return due >= offset(monday) && due < offset(monday + 7);
    case "next": return due >= offset(monday + 7) && due < offset(monday + 14);
    case "past": return due < offset(0);
    case "future": return due > offset(0);
    default: return false;
  }
}

const companyDay = new Intl.DateTimeFormat("sv-SE", { timeZone: brand.timezone });

export function matchesActivityFilters(row: { type: string; meeting?: MeetingDetails; call?: CallDetails; callResult?: CallOutcome; subject: string; mailStatus?: string; date: string; task?: CrmTask; ownerId?: string | null }, filters: ActivityFilters, today: Date) {
  const { task } = row;
  if (filters.owner && ((row.ownerId || "unassigned") === filters.owner.value) === filters.owner.exclude) return false;
  if (row.type === "meeting" || row.type === "note" || row.type === "email" || row.type === "call") {
    if (filters.outcome) {
      const { value, additional = [], exclude } = filters.outcome;
      const result = row.type === "meeting" ? row.meeting?.outcome ?? "unknown" : row.callResult ?? "other";
      if ([value, ...additional].includes(result) === exclude) return false;
    }
    if (filters.direction) {
      const direction = row.type === "call" ? row.call?.direction ?? "unknown" : row.mailStatus === "Draft" || row.mailStatus === "Scheduled" ? "draft"
        : /^\s*fw(?:d)?:/i.test(row.subject) ? "forwarded"
        : row.mailStatus === "Received" ? "incoming" : "outgoing";
      const { value, additional = [], exclude } = filters.direction;
      if ([value, ...additional].includes(direction) === exclude) return false;
    }
    if (!filters.date) return true;
    const current = new Date(companyDay.format(today) + "T12:00:00");
    return matchesDate(companyDay.format(new Date(row.date)), filters.date.value, current) !== filters.date.exclude;
  }
  if (!task) return !filters.date && !filters.status && !filters.priority;
  if (filters.date && matchesDate(taskDueDay(task), filters.date.value, today) === filters.date.exclude) return false;
  return (["status", "priority"] as const).every(key => {
    const rule = filters[key];
    return !rule || (task[key] === rule.value) !== rule.exclude;
  });
}

function FilterMenu({ hint, multiple, label, options, rule, update }: {
  hint?: string; multiple: boolean; label: string; options: Option[]; rule?: Rule; update: (rule?: Rule) => void;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(true);
  const [exclude, setExclude] = useState(false);
  const values = rule ? [rule.value, ...(rule.additional ?? [])] : [];
  const selected = options.filter(([value]) => values.includes(value)).map(([, name]) => name).join(", ");
  const results = options.filter(([, name]) => name.toLowerCase().includes(query.trim().toLowerCase()));
  function position(node: HTMLElement) {
    const box = trigger.current?.getBoundingClientRect();
    if (!box) return;
    const width = Math.min(22 * parseFloat(getComputedStyle(document.documentElement).fontSize), window.innerWidth - 24);
    const left = Math.max(12, Math.min(box.left, window.innerWidth - width - 12));
    const top = Math.max(12, Math.min(box.bottom + 18, window.innerHeight - 350));
    Object.assign(node.style, { left: left + "px", top: top + "px", maxHeight: Math.max(120, window.innerHeight - top - 12) + "px" });
    node.style.setProperty("--tip", box.left + box.width / 2 - left + "px");
    node.style.setProperty("--available", Math.max(100, window.innerHeight - top - 130) + "px");
  }
  usePopoverScroll(panel, trigger, position);

  function choose(value?: string) {
    if (multiple && value) {
      const [first, ...additional] = values.includes(value) ? values.filter(item => item !== value) : [...values, value];
      update(first ? { value: first, additional, exclude } : undefined);
      return;
    }
    update(value ? { value, exclude } : undefined);
    panel.current?.hidePopover();
    trigger.current?.focus();
  }
  return <>
    <button type="button" ref={trigger} popoverTarget={id} className="flex items-center gap-1 rounded-full px-3 py-2 font-semibold hover:bg-surface aria-expanded:bg-surface">
      {label}{rule && <span className="text-forest">{rule.exclude ? "is not " : ""}{selected}</span>}
      <ChevronDown className="size-4" />
    </button>
    <div id={id} ref={panel} popover="auto" aria-label={label}
      className="fixed inset-auto m-0 w-[min(22rem,calc(100vw-24px))] overflow-visible bg-transparent text-sm text-ink"
      onBeforeToggle={event => {
        if (event.newState !== "open") return;
        setQuery("");
        setExpanded(true);
        setExclude(!!rule?.exclude);
        position(event.currentTarget);
        requestAnimationFrame(() => panel.current?.querySelector("input")?.focus());
      }}>
      <div className="relative rounded-2xl border border-line bg-surface p-4 shadow-xl">
        <span className="absolute -top-2.5 left-[var(--tip)] size-5 -translate-x-1/2 rotate-45 border-l border-t border-line bg-surface" />
        <div className="mb-3 flex justify-between">
          {hint && <strong>{hint}</strong>}
          <select aria-label={label + " condition"} className="bg-transparent" value={exclude ? "not" : "is"} onChange={e => {
            const next = e.target.value === "not";
            setExclude(next);
            if (rule) update({ ...rule, exclude: next });
          }}><option value="is">{multiple ? "is any of" : "is"}</option><option value="not">{multiple ? "is none of" : "is not"}</option></select>
          {rule && <button type="button" onClick={() => choose()}>Clear</button>}
        </div>
        <button type="button" aria-expanded={expanded} className="flex w-full items-center justify-between rounded-md border border-ink-soft px-4 py-2.5" onClick={() => setExpanded(!expanded)}>
          {selected || "Search"}<ChevronDown className="size-4" />
        </button>
      </div>
      {expanded && <div className="relative mx-4 -mt-3 flex max-h-[min(18rem,var(--available))] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
        <label className="relative bg-paper p-3">
          <input autoFocus type="search" aria-label={"Search " + label} placeholder="Search" value={query}
            onChange={e => setQuery(e.target.value)} onKeyDown={e => {
              if (e.key === "Enter" && results.length) choose(results[0][0]);
            }} className="w-full rounded-full border border-line bg-surface px-4 py-2.5 pr-10" />
          <Search className="pointer-events-none absolute right-7 top-1/2 size-4 -translate-y-1/2 text-muted" />
        </label>
        <div className="overflow-y-auto overscroll-contain">
          {results.map(([value, name, description]) => multiple ? (
            <label key={value} className="flex cursor-pointer items-center gap-3 px-5 py-3 hover:bg-paper">
              <input type="checkbox" checked={values.includes(value)} onChange={() => choose(value)}
                className="size-5 accent-forest" />{name}
            </label>
          ) : <button key={value} type="button" aria-pressed={rule?.value === value}
            className="block w-full px-4 py-2.5 text-left hover:bg-paper focus:bg-paper aria-pressed:bg-mint" onClick={() => choose(value)}>
            {name}{description && <span className="mt-1 block text-xs text-muted">{description}</span>}
          </button>)}
          {!results.length && <p className="p-4 text-muted">No matches</p>}
        </div>
      </div>}
    </div>
  </>;
}

export function CompanyActivityFilters({ meetings, onLogMeeting, calls, phone, notes, emails, onLogEmail, filters, onChange, owners, includeRelated, onRelated, onCreate }: {
  meetings: boolean; onLogMeeting: () => void; calls: boolean; phone?: string | null; notes: boolean; emails: boolean; onLogEmail: () => void; filters: ActivityFilters; onChange: (filters: ActivityFilters) => void; owners: Map<string, string>;
  includeRelated: boolean; onRelated: (value: boolean) => void; onCreate: () => void;
}) {
  const [open, setOpen] = useState(true);
  const number = phone?.replace(/[^+0-9]/g, "");
  const labels = meetings ? { date: "Activity date", outcome: "Meeting outcome", owner: "Activity assigned to" } : calls ? { date: "Activity date", outcome: "Call outcome", direction: "Call direction", owner: "More" } : emails ? { date: "Activity date", direction: "Email Direction", owner: "Activity assigned to" } : notes ? { date: "Activity date", owner: "Activity assigned to" } : taskLabels;
  const options: Record<Field, Option[]> = {
    outcome: meetings ? [...Object.entries(meetingOutcomes), ["unknown", "Not recorded"]] : Object.entries(callOutcomeLabels),
    direction: calls ? [["inbound", "Inbound"], ["outbound", "Outbound"], ["unknown", "Not recorded"]] : [["forwarded", "Forwarded"], ["incoming", "Incoming"], ["outgoing", "Outgoing"], ["draft", "Draft"]],
    date: meetings || calls || notes || emails ? dates.filter(([key]) => key !== "none") : dates, status: Object.entries(taskStatuses), priority: Object.entries(taskPriorities),
    owner: [["unassigned", "Unassigned"], ...owners],
  };
  const count = Object.values(filters).filter(Boolean).length;
  const pill = "inline-flex items-center gap-2 rounded-full border border-line px-4 py-1.5 hover:bg-paper-deep";
  return <div className="space-y-2 text-sm">
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={pill} aria-expanded={open} onClick={() => setOpen(!open)}>
        <SlidersHorizontal className="size-4" />Filters{count > 0 && " (" + count + ")"}
      </button>
      {emails && <button type="button" className={pill + " ml-auto bg-surface"} onClick={onLogEmail}><MailPlus className="size-4" />Log an email</button>}
      {meetings ? <>
        <button type="button" className={pill + " ml-auto bg-surface"} onClick={onLogMeeting}><CalendarCheck className="size-4"/>Log a meeting</button>
        <button type="button" className={pill + " bg-surface"} onClick={onCreate}><CalendarPlus className="size-4"/>Schedule a meeting</button>
      </> : calls ? <>
        <button type="button" className={pill + " ml-auto bg-surface"} onClick={onCreate}><PhoneCall className="size-4" />Log a call</button>
        {number ? <a className={pill + " bg-surface"} href={"tel:" + number}><Phone className="size-4" />Make a phone call</a>
          : <button type="button" disabled title="No company phone number saved" className={pill + " opacity-60"}><Phone className="size-4" />Make a phone call</button>}
      </> : <button type="button" className={pill + (emails ? " bg-surface" : " ml-auto bg-surface")} onClick={onCreate}>{emails ? <><Mail className="size-4" />Create an email</> : notes ? <><SquarePen className="size-4" />Create a note</> : <><ListChecks className="size-4" />Create a task</>}</button>}
    </div>
    {open && <div className="flex flex-wrap items-center gap-x-2">
      {(Object.entries(labels) as [Field, string][]).map(([key, label]) => <FilterMenu key={key} multiple={key === "direction" || key === "outcome"} label={label} hint={calls && key === "owner" ? "Assigned to" : undefined} options={options[key]}
        rule={filters[key]} update={rule => onChange({ ...filters, [key]: rule })} />)}
      {count > 0 && <button type="button" className="underline" onClick={() => onChange({})}>Clear all</button>}
    </div>}
    {!meetings && !calls && !notes && !emails && <label className="flex items-center gap-2 text-xs text-muted">
      <input type="checkbox" checked={includeRelated} onChange={e => onRelated(e.target.checked)} />Include related tasks and logs
    </label>}
  </div>;
}

