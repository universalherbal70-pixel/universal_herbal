"use client";
import { hasAdminAccess } from "@herbal/types";
import { Pagination, usePagination } from "@/components/ui/pagination";
import { SummaryCards } from "@/components/ui/summary-cards";
import Link from "next/link";
import { useState, useRef, useEffect, type ReactNode } from "react";
import { QueryClient, useQuery } from "@tanstack/react-query";
import {
  CircleCheck,
  FolderKanban,
  LayoutTemplate,
  UsersRound,
  Globe,
  Archive,
  Plus,
  Zap,
  Search,
  List,
  LayoutGrid,
  ArrowUpRight,
  X,
  CalendarDays,
  UserRound,
  ClipboardList,
  Flag,
  TriangleAlert,
  SlidersHorizontal,
} from "lucide-react";
import { customerTypeLabels, type CustomerType } from "@herbal/types";
import { request } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";

type Contact = {
  id: string;
  name: string;
  company: string;
  key: string;
  type: string;
  email: string;
  phone: string;
  city: string;
};
type Group = { id: string; name: string; company: string; categories: string[]; contactIds: string[] };
const kinds = ["Task", "Phase", "Issue"] as const;
type Work = { kind: (typeof kinds)[number]; name: string; done: boolean };
type Project = {
  id?: string;
  number?: number;
  title: string;
  ownerId: string;
  groupId: string | null;
  schedule: string;
  strict: boolean;
  start: string;
  end: string;
  description: string;
  isPublic: boolean;
  template: boolean;
  archived: boolean;
  work: Work[];
};
type Data = {
  contacts: Contact[];
  groups: Group[];
  projects: Project[];
  owners: { id: string; name: string }[];
};
const tabs = [
  "Active Projects",
  "Project Templates",
  "Project Groups",
  "Public Projects",
  "Archived Projects",
  "Completed Projects",
];
const unique = (values: string[]) => Array.from(new Set(values));
const category = (key: string) => customerTypeLabels[key as CustomerType] || key;
const members = (contacts: Contact[], g: Group) =>
  contacts.filter(
    (c) =>
      c.key === g.company &&
      (!g.categories.length || g.categories.includes(c.type)) &&
      (!g.contactIds.length || g.contactIds.includes(c.id)),
  );
function Contacts({ rows, select }: { rows: Contact[]; select?: (c: Contact) => ReactNode }) {
  return (
    <div className="projects-contacts">
      {!rows.length && "No matching contacts"}
      {unique(rows.map((c) => c.type))
        .sort()
        .map((t) => {
          const list = rows.filter((c) => c.type === t);
          return (
            <div key={t}>
              <strong>
                {category(t)} · {list.length}
              </strong>
              {list.map((c) => (
                <div key={c.id}>
                  {select?.(c)}
                  <Link href={"/customers/" + c.id}>{c.name}</Link>
                  <span>{c.email}</span>
                  <span>{c.phone}</span>
                  <span>{c.city}</span>
                </div>
              ))}
            </div>
          );
        })}
    </div>
  );
}
function Drawer({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className="projects-drawer"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <strong>{title}</strong>
        <span className="ml-auto text-xs">Standard Layout</span>
        <button aria-label="Close" onClick={close}>
          <X size={18} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
const starters = [
  {
    title: "Sample trial",
    description: "Track a sample from request through customer testing.",
    tasks: [
      "Confirm sample requirements",
      "Dispatch sample",
      "Record testing feedback",
      "Follow up on quotation",
    ],
  },
  {
    title: "Ingredient launch",
    description: "Introduce a new ingredient to a customer group.",
    tasks: ["Prepare technical documents", "Select target contacts", "Share brochure", "Review enquiries"],
  },
  {
    title: "Customer follow-up",
    description: "Coordinate outreach and next steps by company.",
    tasks: ["Review contact details", "Schedule discussion", "Record requirements", "Confirm next steps"],
  },
].map((item) => ({ ...item, work: item.tasks.map((name): Work => ({ kind: "Task", name, done: false })) }));
function progress(p: Project) {
  const tasks = p.work.filter((w) => w.kind === "Task");
  return tasks.length ? Math.floor((tasks.filter((w) => w.done).length * 100) / tasks.length) : 0;
}
function status(p: Project) {
  return p.archived ? "Archived" : p.template ? "Template" : progress(p) === 100 ? "Completed" : "Active";
}
export default function Projects() {
  const { user } = useCrm();
  const [client] = useState(() => new QueryClient());
  const [browse, setBrowse] = useState(false);
  const [automation, setAutomation] = useState(false);
  const admin = hasAdminAccess(user?.role);
  const { data, error, refetch } = useQuery(
    {
      queryKey: ["projects", user?.id, user?.role],
      enabled: !!user,
      queryFn: () => request<Data>("projects"),
    },
    client,
  );
  const [tab, setTab] = useState(0),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState(""),
    [cards, setCards] = useState(true);
  const [project, setProject] = useState<Project | null>(null),
    [group, setGroup] = useState<Group | null>(null);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const { contacts, groups, projects, owners } = data ?? { contacts: [], groups: [], projects: [], owners: [] };
  const companies = new Map(contacts.map((c) => [c.key, c.company || "Unassigned"]));
  const company = (key: string) => companies.get(key) || key || "Unassigned";
  const groupLabel = (g: Group) => company(g.company) + " / " + g.name;
  const findGroup = (p: Project) => groups.find((g) => g.id === p.groupId);
  const owner = (p: Project) => owners.find((o) => o.id === p.ownerId)?.name || "Unassigned";
  const matches = (str: string) => str.toLowerCase().includes(search.trim().toLowerCase());
  const formatDate = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const dateLabel = (value: string) => (value ? formatDate.format(new Date(value)) : "Not set");
  const current = projects.filter((item) => !item.archived && !item.template);
  const views = [
    current.filter((item) => status(item) === "Active"),
    projects.filter((item) => item.template && !item.archived),
    [],
    current.filter((item) => item.isPublic),
    projects.filter((item) => item.archived),
    current.filter((item) => status(item) === "Completed"),
  ];
  const visible = views[tab].filter(
    (p) =>
      (!filter || filter === p.groupId) &&
      matches([p.title, owner(p), findGroup(p) && groupLabel(findGroup(p)!), "UN-" + p.number].join(" ")),
  );
  const pagination = usePagination(visible, JSON.stringify([tab, search, filter]));
  if (!data) return <div className="p-6">{error?.message || "Loading projects…"}</div>;
  function open(p?: Project, groupId: string | null = null) {
    setMessage("");
    setProject(
      p || {
        title: "",
        ownerId: user!.id,
        groupId,
        schedule: "Flexible",
        strict: false,
        start: "",
        end: "",
        description: "",
        work: [],
        archived: false,
        isPublic: tab === 3,
        template: tab === 1,
      },
    );
  }
  function change(fields: Partial<Project>) {
    if (project) setProject({ ...project, ...fields });
  }
  function newGroup(key = companies.keys().next().value ?? "") {
    setMessage("");
    setGroup({ id: "", company: key, name: "", categories: [], contactIds: [] });
  }
  async function save(item: Project | Group) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if ("categories" in item) {
        const created = await request<Group>("projects/groups", {
          method: "POST",
          body: JSON.stringify(item),
        });
        await refetch();
        change({ groupId: created.id });
        setGroup(null);
      } else {
        await request("projects" + (item.id ? "/" + item.id : ""), {
          method: item.id ? "PATCH" : "POST",
          body: JSON.stringify(item),
        });
        await refetch();
        setProject(null);
        setFilter("");
        setSearch("");
        setTab(item.archived ? 4 : item.template ? 1 : status(item) === "Completed" ? 5 : 0);
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to save");
    } finally {
      setBusy(false);
    }
  }
  const p = project,
    g = group,
    selected = p && findGroup(p);
  const pool = g ? contacts.filter((c) => c.key === g.company) : [];
  const options = groups.map((a) => (
    <option key={a.id} value={a.id}>
      {groupLabel(a)}
    </option>
  ));
  const library = (
    <div className="projects-library">
      {[...starters, ...(browse ? projects.filter((a) => a.template && !a.archived) : [])].map((item, i) => (
        <article key={i}>
          <strong>{item.title}</strong>
          <p>{item.description || item.work.length + " items"}</p>
          <button
            type="button"
            onClick={() => {
              const values = {
                description: item.description,
                work: item.work.map((w) => ({ ...w, done: false })),
                ...("schedule" in item
                  ? { schedule: item.schedule, strict: item.strict, groupId: p?.groupId || item.groupId }
                  : {}),
              };
              if (p) change(values);
              else {
                open();
                setProject((prev) => prev && { ...prev, ...values, template: false });
              }
              setBrowse(false);
            }}
          >
            Use template
          </button>
        </article>
      ))}
    </div>
  );
  const footer = (close: () => void, extra?: ReactNode) => (
    <footer>
      {message && (
        <span role="alert" className="text-red-700">
          {message}
        </span>
      )}
      {admin && (
        <button className="projects-primary" disabled={busy} type="submit">
          {busy ? "Saving…" : g || !p?.id ? "Add" : "Save"}
        </button>
      )}
      <button type="button" disabled={busy} onClick={close}>
        {admin ? "Cancel" : "Close"}
      </button>
      {extra}
    </footer>
  );
  return (
    <section className="projects-root">
      <header className="projects-heading">
        <div>
          <h1>Projects</h1>
          <p>
            {companies.size - Number(companies.has(""))} companies &middot; {contacts.length} contacts
          </p>
        </div>
        <div className="projects-actions">
          {admin && tab === 0 && (
            <button aria-expanded={automation} onClick={() => setAutomation(!automation)}>
              <Zap /> Automation
            </button>
          )}
          {admin && tab !== 4 && (
            <button className="projects-primary" onClick={() => (tab === 2 ? newGroup() : open())}>
              <Plus />
              {tab === 2 ? "New Group" : tab === 1 ? "New Template" : "New Project"}
            </button>
          )}
        </div>
      </header>
      <nav aria-label="Project views">
        <SummaryCards
          className="sm:grid-cols-3 xl:grid-cols-6"
          stats={tabs.map((label, i) => {
            const Icon = [FolderKanban, LayoutTemplate, UsersRound, Globe, Archive, CircleCheck][i];
            return {
              label,
              icon: <Icon className="size-4" />,
              accent: ["#176b8a", "#2f7a54", "#3978a6", "#8a6bbe", "#a56428", "#23776d"][i],
              value: String(
                i === 2 ? groups.length : views[i].length + (i === 1 && admin ? starters.length : 0),
              ),
              selected: tab === i,
              onSelect: () => {
                setTab(i);
                setAutomation(false);
                setSearch("");
                setFilter("");
              },
            };
          })}
        />
      </nav>
      <div className="projects-workspace card">
        <div className="projects-tools">
          <h2>{tabs[tab]}</h2>
          <div className="grow" />
          {tab !== 2 && (
            <select aria-label="Filter by group" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All Projects</option>
              {options}
            </select>
          )}
          <label className="projects-search">
            <Search />
            <input
              aria-label="Search projects"
              type="search"
              placeholder={tab === 2 ? "Find company, group or contact" : "Search projects"}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>

          {tab !== 2 && (
            <div className="projects-switch" role="group" aria-label="Project layout">
              <button aria-pressed={cards} onClick={() => setCards(true)}>
                <LayoutGrid />
                Cards
              </button>
              <button aria-pressed={!cards} onClick={() => setCards(false)}>
                <List />
                List
              </button>
            </div>
          )}
        </div>
        {tab === 0 && automation && (
          <div className="projects-automation">
            <strong>Automatic contact grouping</strong>
            <p>
              New CRM contacts join a group when their company and category match. Leave individual contacts
              unchecked to enable this.
            </p>
            <button onClick={() => newGroup()}>Create automatic group</button>
          </div>
        )}
        {tab === 1 && admin && library}
        {tab === 2 ? (
          <div className="projects-directory">
            {[...new Set([...companies.keys(), ...groups.map((a) => a.company)])].sort().map((key) => {
              const rows = contacts.filter((c) => c.key === key),
                saved = groups.filter((a) => a.company === key);
              if (
                !matches(
                  [
                    company(key),
                    ...saved.map((a) => a.name),
                    ...rows.map((c) => [c.name, c.email, category(c.type)].join(" ")),
                  ].join(" "),
                )
              )
                return null;
              return (
                <article key={key}>
                  <header>
                    <strong>{company(key)}</strong>
                    <span>{rows.length} contacts</span>
                    {admin && (
                      <button className="ml-auto" onClick={() => newGroup(key)}>
                        Add new group
                      </button>
                    )}
                  </header>
                  {saved.map((a) => (
                    <details key={a.id}>
                      <summary>
                        {a.name} · {members(rows, a).length} contacts ·{" "}
                        {projects.filter((v) => v.groupId === a.id).length} projects
                      </summary>
                      {admin && (
                        <button type="button" onClick={() => open(undefined, a.id)}>
                          New Project
                        </button>
                      )}
                      {projects
                        .filter((v) => v.groupId === a.id)
                        .map((v) => (
                          <button key={v.id} onClick={() => open(v)}>
                            {v.title} · {status(v)}
                          </button>
                        ))}
                      <Contacts rows={members(rows, a)} />
                    </details>
                  ))}
                  <details open={!!search}>
                    <summary>All contacts by category</summary>
                    <Contacts rows={rows} />
                  </details>
                </article>
              );
            })}
            {!companies.size && "Add contacts in CRM to start grouping."}
          </div>
        ) : cards && visible.length ? (
          <div className="projects-grid">
            {pagination.items.map((a) => {
              const group = findGroup(a);
              const percent = progress(a);
              return (
                <article className="project-tile" key={a.id}>
                  <div className="project-tile-top">
                    <span className="project-symbol">
                      <FolderKanban />
                    </span>
                    <div className="min-w-0">
                      <small>UN-{a.number}</small>
                      <h3>
                        <button onClick={() => open(a)}>{a.title}</button>
                      </h3>
                    </div>
                    <div className="projects-status" data-state={status(a)}>
                      <span>{status(a)}</span>
                    </div>
                    <ArrowUpRight />
                  </div>
                  <div className="project-details">
                    <div>
                      <small>Owner</small>
                      <span className="projects-owner">
                        <b>{owner(a)[0]}</b>
                        {owner(a)}
                      </span>
                    </div>
                    <div>
                      <small>Project Group</small>
                      <span>
                        <UsersRound />
                        {group ? groupLabel(group) : "No group"}
                      </span>
                    </div>
                    <div>
                      <small>Schedule</small>
                      <span>
                        <CalendarDays />
                        {a.start || a.end ? dateLabel(a.start) + " to " + dateLabel(a.end) : "Not scheduled"}
                      </span>
                    </div>
                    <div>
                      <small>Progress</small>
                      <span className="projects-progress">
                        <progress aria-label="Project progress" value={percent} max={100} />
                        {percent}%
                      </span>
                    </div>
                  </div>
                  <div className="project-metrics">
                    {kinds.map((kind, i) => {
                      const Icon = [ClipboardList, Flag, TriangleAlert][i];
                      const items = a.work.filter((w) => w.kind === kind);
                      return (
                        <span key={kind}>
                          <Icon />
                          {kind}s{" "}
                          <b>
                            {items.length ? items.filter((w) => w.done).length + " / " + items.length : 0}
                          </b>
                        </span>
                      );
                    })}
                    {group && (
                      <span>
                        <UsersRound />
                        Contacts <b>{members(contacts, group).length}</b>
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="overflow-auto">
            <table>
              <thead>
                <tr>
                  {[
                    "ID",
                    "Project Name",
                    "%",
                    "Owner",
                    "Status",
                    "Tasks",
                    "Phases",
                    "Issues",
                    "Start Date",
                    "End Date",
                  ].map((h, i) => {
                    const Icon = [
                      null,
                      null,
                      null,
                      UserRound,
                      SlidersHorizontal,
                      ClipboardList,
                      Flag,
                      TriangleAlert,
                      CalendarDays,
                      CalendarDays,
                    ][i];
                    return (
                      <th key={h}>
                        {Icon && <Icon />} {h}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {!visible.length && (
                  <tr>
                    <td colSpan={10} className="projects-empty">
                      <FolderKanban aria-hidden="true" />
                      <strong>
                        {search || filter
                          ? "No matching projects"
                          : tab === 1
                            ? "No saved templates yet"
                            : tab === 4
                              ? "No archived projects"
                              : tab === 3
                                ? "No public projects"
                                : tab === 5
                                  ? "No completed projects yet"
                                  : "No active projects yet"}
                      </strong>
                      {admin && tab === 0 && !search && !filter && (
                        <button
                          onClick={() => {
                            open();
                            setBrowse(true);
                          }}
                        >
                          Browse Templates
                        </button>
                      )}
                    </td>
                  </tr>
                )}
                {pagination.items.map((a) => (
                  <tr key={a.id}>
                    <td>UN-{a.number}</td>
                    <td>
                      <button onClick={() => open(a)}>{a.title}</button>
                      {findGroup(a) && (
                        <small className="block text-slate-500">{groupLabel(findGroup(a)!)}</small>
                      )}
                    </td>
                    <td>
                      <div className="projects-progress">
                        {progress(a)}%<progress aria-label="Project progress" value={progress(a)} max={100} />
                      </div>
                    </td>
                    <td>
                      <span className="projects-owner">
                        <b>{owner(a)[0]}</b>
                        {owner(a)}
                      </span>
                    </td>
                    <td className="projects-status" data-state={status(a)}>
                      <span>{status(a)}</span>
                    </td>
                    {kinds.map((k) => {
                      const list = a.work.filter((w) => w.kind === k);
                      return (
                        <td key={k}>
                          <span className="projects-count">
                            {list.length
                              ? list.filter((w) => w.done).length + " / " + list.length
                              : "No " + k + "s"}
                          </span>
                        </td>
                      );
                    })}
                    <td>{dateLabel(a.start)}</td>
                    <td>{dateLabel(a.end)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {tab !== 2 && <Pagination label="Project pages" {...pagination} />}
      </div>
      {p && (
        <Drawer
          title={p.id ? p.title : p.template ? "New Template" : "New Project"}
          close={() => !busy && setProject(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (admin) void save(p);
            }}
          >
            <fieldset disabled={!admin || busy}>
              <label className="projects-full">
                Project Title *
                <input
                  required
                  maxLength={200}
                  value={p.title}
                  onChange={(e) => change({ title: e.target.value })}
                />
              </label>
              <label>
                Owner
                <select required value={p.ownerId} onChange={(e) => change({ ownerId: e.target.value })}>
                  {owners.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </label>
              {!p.id && !p.template && (
                <label>
                  Template
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const t = projects.find((a) => a.id === e.target.value);
                      if (t)
                        change({
                          description: t.description,
                          schedule: t.schedule,
                          strict: t.strict,
                          groupId: p.groupId || t.groupId,
                          work: t.work.map((w) => ({ ...w, done: false })),
                        });
                    }}
                  >
                    <option value="" disabled>
                      Select
                    </option>
                    {projects
                      .filter((a) => a.template && !a.archived)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <label>
                Project Schedule Type *
                <select value={p.schedule} onChange={(e) => change({ schedule: e.target.value })}>
                  <option>Flexible</option>
                  <option>Fixed</option>
                </select>
              </label>
              <label>
                Start Date
                <input
                  type="date"
                  required={p.strict || p.schedule === "Fixed"}
                  value={p.start}
                  onChange={(e) => change({ start: e.target.value })}
                />
              </label>
              <label>
                End Date
                <input
                  required={p.strict || p.schedule === "Fixed"}
                  type="date"
                  min={p.start}
                  value={p.end}
                  onChange={(e) => change({ end: e.target.value })}
                />
              </label>
              <div className="projects-full">
                <label>
                  <input
                    type="checkbox"
                    checked={p.strict}
                    onChange={(e) => change({ strict: e.target.checked })}
                  />{" "}
                  Make this a strict project (require both dates)
                </label>
              </div>
              <div className="projects-full">
                {admin && (
                  <button type="button" className="float-right text-blue-800" onClick={() => newGroup()}>
                    Add new group
                  </button>
                )}
                <label>
                  Project Group
                  <select
                    value={p.groupId || ""}
                    onChange={(e) => change({ groupId: e.target.value || null })}
                  >
                    <option value="">Select</option>
                    {options}
                  </select>
                </label>
                {selected && <Contacts rows={members(contacts, selected)} />}
              </div>
              <label className="projects-full">
                Description
                <textarea
                  rows={4}
                  value={p.description}
                  maxLength={30000}
                  onChange={(e) => change({ description: e.target.value })}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={p.isPublic}
                  onChange={(e) => change({ isPublic: e.target.checked })}
                />{" "}
                Public within this workspace
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={p.template}
                  onChange={(e) => change({ template: e.target.checked })}
                />{" "}
                Project template
              </label>
              <div className="projects-full">
                {kinds.map((kind) => (
                  <div key={kind} className="mb-3">
                    <strong>{kind}s</strong>{" "}
                    {admin && (
                      <button
                        type="button"
                        className="text-blue-800"
                        onClick={() => change({ work: [...p.work, { kind, done: false, name: "" }] })}
                      >
                        + Add {kind}
                      </button>
                    )}
                    {p.work.map(
                      (w, i) =>
                        w.kind === kind && (
                          <div key={i} className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              aria-label={"Complete " + w.name}
                              checked={w.done}
                              onChange={() =>
                                change({
                                  work: p.work.map((v, j) => (i === j ? { ...v, done: !v.done } : v)),
                                })
                              }
                            />
                            <input
                              aria-label={kind}
                              required
                              maxLength={200}
                              value={w.name}
                              onChange={(e) =>
                                change({
                                  work: p.work.map((v, j) => (i === j ? { ...v, name: e.target.value } : v)),
                                })
                              }
                            />
                            {admin && (
                              <button
                                type="button"
                                aria-label={"Remove " + kind}
                                onClick={() => change({ work: p.work.filter((_, j) => i !== j) })}
                              >
                                <X />
                              </button>
                            )}
                          </div>
                        ),
                    )}
                  </div>
                ))}
              </div>
            </fieldset>
            {footer(
              () => setProject(null),
              admin && !p.id && !p.template ? (
                <button type="button" className="ml-auto" onClick={() => setBrowse(true)}>
                  Browse Templates
                </button>
              ) : (
                admin && p.id && (
                  <button
                    type="button"
                    disabled={busy}
                    className="ml-auto"
                    onClick={() => save({ ...p, archived: !p.archived })}
                  >
                    {p.archived ? "Restore" : "Archive"}
                  </button>
                )
              ),
            )}
          </form>
        </Drawer>
      )}
      {browse && p && (
        <Drawer title="Browse Templates" close={() => setBrowse(false)}>
          {library}
        </Drawer>
      )}
      {g && (
        <Drawer title="New Project Group" close={() => !busy && setGroup(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save(g);
            }}
          >
            <fieldset disabled={busy}>
              <label>
                Group Name *
                <input
                  value={g.name}
                  required
                  maxLength={200}
                  onChange={(e) => setGroup({ ...g, name: e.target.value })}
                />
              </label>
              <label>
                Company
                <select
                  aria-label="Company"
                  value={g.company}
                  onChange={(e) =>
                    setGroup({ ...g, company: e.target.value, categories: [], contactIds: [] })
                  }
                >
                  {[...companies].map(([key, name]) => (
                    <option key={key} value={key}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="projects-full">
                <strong>Categories</strong> · Leave unchecked for all categories
                <div className="mt-2 flex flex-wrap gap-4">
                  {unique(pool.map((c) => c.type)).map((t) => (
                    <label key={t}>
                      <input
                        type="checkbox"
                        checked={g.categories.includes(t)}
                        onChange={(e) =>
                          setGroup({
                            ...g,
                            contactIds: [],
                            categories: e.target.checked
                              ? [...g.categories, t]
                              : g.categories.filter((x) => x !== t),
                          })
                        }
                      />{" "}
                      {category(t)}
                    </label>
                  ))}
                </div>
              </div>
              <div className="projects-full">
                <strong>{members(pool, g).length} contacts</strong> ·{" "}
                {g.contactIds.length
                  ? "Only selected contacts"
                  : "Automatically include all matching contacts, including future additions"}
                <Contacts
                  rows={members(pool, { ...g, contactIds: [] })}
                  select={(c) => (
                    <input
                      type="checkbox"
                      aria-label={"Select " + c.name}
                      checked={g.contactIds.includes(c.id)}
                      onChange={(e) =>
                        setGroup({
                          ...g,
                          contactIds: e.target.checked
                            ? [...g.contactIds, c.id]
                            : g.contactIds.filter((x) => x !== c.id),
                        })
                      }
                    />
                  )}
                />
              </div>
            </fieldset>
            {footer(() => setGroup(null))}
          </form>
        </Drawer>
      )}
    </section>
  );
}
