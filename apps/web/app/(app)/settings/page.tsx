"use client";

import { managedRoleLabels } from "@/lib/managed-roles";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import {
  Bell,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Database,
  History,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserRound,
  Users,
} from "lucide-react";
import type {
  ChartPoint,
  LoginLogEntry,
  MetricKey,
  MonthlyTarget,
  NotificationPreferences,
  WorkspaceCharts,
} from "@herbal/types";
import { settingsSchema } from "@herbal/validations";
import { useCrm, type WorkspaceSettings } from "@/lib/crm-store";
import {
  getNotificationPreferences,
  listLoginLogs,
  logoutWithApi,
  updateNotificationPreferences,
} from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { AccountIdentity } from "@/components/ui/account-identity";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { NotificationInbox } from "@/components/settings/notification-inbox";
import { SalesAccountModal } from "@/components/settings/sales-account-modal";
import { AccountRequests } from "@/components/settings/account-requests";
import { TeamRoles } from "@/components/settings/team-roles";
import { DataJobPanel } from "@/components/settings/data-job-panel";
import { cn } from "@/lib/utils";
import { administrationTabs } from "@/lib/administration-navigation";

type Tab = (typeof administrationTabs)[number]["id"] | "data";

type PointKey = Extract<MetricKey, "weeklyRevenue" | "customerGrowth">;

const personalTabs: Array<{ id: Tab; label: string }> = [
  { id: "profile", label: "Profile" },
  { id: "business", label: "Business" },
  { id: "notifications", label: "Notifications" },
  { id: "activity", label: "Login activity" },
  { id: "data", label: "Data & metrics" },
];
const adminTabs: Array<{ id: Tab; label: string }> = [
  ...administrationTabs,
  { id: "data", label: "Data & metrics" },
];

const contactSettings = settingsSchema.pick({ name: true, email: true, phone: true });
const businessSettings = settingsSchema.pick({ businessName: true, gstin: true, address: true, currency: true });

const roleLabels: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  manager: "Manager",
  ...managedRoleLabels,
  fulfillment: "Fulfilment",
};

const metricPanels: Array<{ key: MetricKey; title: string; description: string }> = [
  {
    key: "weeklyRevenue",
    title: "Weekly revenue",
    description: "Chart points shown on the public showcase and the revenue view.",
  },
  {
    key: "monthlyTargets",
    title: "Monthly targets",
    description: "Target and achieved values used for the monthly progress views.",
  },
  {
    key: "customerGrowth",
    title: "Customer growth",
    description: "Points plotted on the customer growth area chart in reports.",
  },
];

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : "The request could not be completed.";
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageHeader eyebrow="Workspace" title="Settings" />}>
      <SettingsContent />
    </Suspense>
  );
}

function SettingsContent() {
  const params = useSearchParams();
  const router = useRouter();
  const [settingsSearch, setSettingsSearch] = useState("");
  const requestedTab = params.get("tab");
  const requestedImport = params.get("import");
  const importResource = requestedImport === "leads" || requestedImport === "products" ? requestedImport : undefined;
  const {
    state,
    hydrated,
    updateSettings,
    saveMetric: saveMetricToApi,
    deleteMetric: deleteMetricFromApi,
    reloadWorkspace,
    user,
  } = useCrm();
  const isAdmin = user?.role === "admin";
  const availableTabs = isAdmin ? adminTabs : personalTabs;
  const tab = availableTabs.find((item) => item.id === requestedTab)?.id ?? "profile";
  const query = settingsSearch.trim().toLowerCase();
  const sections = [
    { title: "Your Preferences", tabs: availableTabs.filter(({ id }) => id === "profile" || id === "notifications") },
    { title: "Account Management", tabs: availableTabs.filter(({ id }) => id !== "profile" && id !== "notifications") },
  ].map((group) => ({
    ...group,
    tabs: group.tabs.map((item) => ({
      ...item, label: item.id === "profile" ? "General" : item.id === "notifications" ? "Notifications" : item.label,
    })).filter((item) => `${group.title} ${item.label} ${item.id}`.toLowerCase().includes(query)),
  }));
  const [firstName, ...surname] = user?.name.trim().split(/\s+/) ?? [];
  const team = state.insights.team.filter((member) => member.role === "sales");
  const warehouse = state.products[0]?.warehouse ?? "—";
  const { toast } = useToast();
  const [form, setForm] = useState<WorkspaceSettings>(state.settings);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [approvedCount, setApprovedCount] = useState(0);
  const [createSalesOpen, setCreateSalesOpen] = useState(false);
  const [reloadOpen, setReloadOpen] = useState(false);

  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences | null>(null);
  const [notificationError, setNotificationError] = useState("");
  const [loadingPrefs, setLoadingPrefs] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [loginLogs, setLoginLogs] = useState<LoginLogEntry[]>([]);
  const [loginLogsTotal, setLoginLogsTotal] = useState(0);
  const [loginLogsLoading, setLoginLogsLoading] = useState(false);
  const [loginLogsError, setLoginLogsError] = useState("");

  const [metricDraft, setMetricDraft] = useState<WorkspaceCharts>(state.metrics);
  const [metricBusy, setMetricBusy] = useState<MetricKey | null>(null);
  const [metricNotice, setMetricNotice] = useState("");
  const [metricError, setMetricError] = useState("");

  const [syncedSettings, setSyncedSettings] = useState(state.settings);
  if (state.settings !== syncedSettings) {
    setSyncedSettings(state.settings);
    setForm((draft) => ({
      ...state.settings,
      ...Object.fromEntries(Object.entries(draft).filter(([key, value]) =>
        value !== syncedSettings[key as keyof WorkspaceSettings],
      )),
    }));
  }

  const [syncedMetrics, setSyncedMetrics] = useState(state.metrics);
  if (state.metrics !== syncedMetrics) {
    setSyncedMetrics(state.metrics);
    setMetricDraft(state.metrics);
  }

  const loadLoginLogs = async () => {
    setLoginLogsLoading(true);
    setLoginLogsError("");
    try {
      const result = await listLoginLogs(50);
      setLoginLogs(result.data ?? []);
      setLoginLogsTotal(result.total ?? 0);
    } catch (caught) {
      setLoginLogsError(messageOf(caught));
    } finally {
      setLoginLogsLoading(false);
    }
  };

  const loadNotificationPrefs = async () => {
    setLoadingPrefs(true);
    setNotificationError("");
    try {
      setNotificationPrefs(await getNotificationPreferences());
    } catch (caught) {
      setNotificationError(messageOf(caught));
    } finally {
      setLoadingPrefs(false);
    }
  };

  const changeTab = (next: Tab) => {
    const url = new URL(window.location.href);
    if (next === "profile") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (tab === "activity") void loadLoginLogs();
    if (tab === "notifications") void loadNotificationPrefs();
  }, [tab]);

  const settingsSection = tab === "business" ? businessSettings : contactSettings;
  const changedFields = Object.keys(settingsSection.shape).filter((field) => {
    const key = field as keyof WorkspaceSettings;
    return form[key] !== state.settings[key];
  });
  const dirty = changedFields.length > 0;

  const set = <K extends keyof WorkspaceSettings>(key: K, value: WorkspaceSettings[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const save = async () => {
    const parsed = settingsSection.safeParse(form);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    setSaving(true);
    try {
      const patch = Object.fromEntries(Object.entries(parsed.data).filter(([key]) => changedFields.includes(key)));
      await updateSettings(patch);
      setErrors({});
      toast({ title: "Settings saved", description: "Your workspace preferences are up to date." });
    } catch (caught) {
      setErrors({ form: messageOf(caught) });
    } finally {
      setSaving(false);
    }
  };

  const replaceMetric = (key: MetricKey, points: WorkspaceCharts[MetricKey]) => {
    setMetricDraft((current) => ({ ...current, [key]: points }) as WorkspaceCharts);
  };

  const updatePoint = (key: PointKey, index: number, patch: Partial<ChartPoint>) => {
    setMetricDraft((current) => ({
      ...current,
      [key]: current[key].map((point, pointIndex) =>
        pointIndex === index ? { ...point, ...patch } : point,
      ),
    }) as WorkspaceCharts);
  };

  const updateTarget = (index: number, patch: Partial<MonthlyTarget>) => {
    setMetricDraft((current) => ({
      ...current,
      monthlyTargets: current.monthlyTargets.map((target, targetIndex) =>
        targetIndex === index ? { ...target, ...patch } : target,
      ),
    }));
  };

  const addPoint = (key: PointKey) => {
    setMetricDraft((current) => ({
      ...current,
      [key]: [...current[key], { label: "", value: 0 }],
    }) as WorkspaceCharts);
  };

  const addTarget = () => {
    setMetricDraft((current) => ({
      ...current,
      monthlyTargets: [
        ...current.monthlyTargets,
        {
          month: new Date().toISOString().slice(0, 7),
          target: 0,
          achieved: 0,
        },
      ],
    }));
  };

  const persistMetric = async (key: MetricKey, points: WorkspaceCharts[MetricKey], removed: boolean) => {
    setMetricBusy(key);
    setMetricNotice("");
    setMetricError("");
    try {
      if (removed && points.length === 0) {
        await deleteMetricFromApi(key);
      } else {
        await saveMetricToApi(key, points);
      }
      replaceMetric(key, points);
      setMetricNotice(
        points.length === 0 ? "Metric cleared." : `${metricPanels.find((panel) => panel.key === key)?.title ?? "Metric"} saved.`,
      );
    } catch (caught) {
      setMetricError(messageOf(caught));
      setMetricDraft(state.metrics);
    } finally {
      setMetricBusy(null);
    }
  };

  const removeRow = (key: MetricKey, index: number) => {
    if (key === "monthlyTargets") {
      void persistMetric(key, metricDraft.monthlyTargets.filter((_, rowIndex) => rowIndex !== index), true);
      return;
    }
    if (key === "weeklyRevenue") {
      void persistMetric(key, metricDraft.weeklyRevenue.filter((_, rowIndex) => rowIndex !== index), true);
      return;
    }
    void persistMetric(key, metricDraft.customerGrowth.filter((_, rowIndex) => rowIndex !== index), true);
  };

  const clearMetric = (key: MetricKey) => {
    void persistMetric(key, [], true);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Settings"
        title={tab === "profile" ? "General" : availableTabs.find((item) => item.id === tab)?.label ?? "Settings"}
        description="Manage workspace details, notifications, and account access."
        actions={
          isAdmin && (tab === "profile" || tab === "business") ? (
            <button type="button" onClick={() => void save()} disabled={!hydrated || saving || !dirty} className={dirty ? "btn-primary" : "btn-secondary"}>
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : dirty ? <Save className="size-3.5" /> : <Check className="size-3.5" />}
              {saving ? "Saving…" : !hydrated ? "Loading…" : dirty ? "Save changes" : "Up to date"}
            </button>
          ) : null
        }
      />

      <section className="grid items-start gap-4 xl:grid-cols-[minmax(15rem,17.5rem)_minmax(0,1fr)]">
        <aside className="contents xl:block xl:min-w-0 xl:space-y-4" aria-label="Settings navigation">
          <div className="card p-4">
            <button type="button" className="mb-3 flex cursor-pointer items-center gap-1 text-sm font-semibold text-forest"
              onClick={() => window.history.length > 1 ? router.back() : router.push(isAdmin ? "/admin" : "/dashboard")}>
              <ChevronLeft className="size-4" /> Back
            </button>
            <div className="relative">
              <input type="search" className="input w-full rounded-full pr-9" aria-label="Search settings"
                placeholder="Search settings" value={settingsSearch} onChange={(event) => setSettingsSearch(event.target.value)} />
              {!settingsSearch && <Search aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />}
            </div>
            <nav aria-label="Settings sections" className="scroll-thin mt-4 max-h-44 space-y-4 overflow-y-auto xl:max-h-[48dvh]">
              {sections.map((group) => group.tabs.length > 0 && (
                <div key={group.title}>
                  <h2 className="mb-1 px-2 text-sm font-semibold text-ink">{group.title}</h2>
                  {group.tabs.map((item) => (
                    <button type="button" key={item.id} aria-current={tab === item.id ? "page" : undefined}
                      className={cn("block w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm hover:bg-mint/50",
                        tab === item.id ? "bg-mint font-semibold text-forest" : "text-ink-soft")}
                      onClick={() => changeTab(item.id)}>{item.label}</button>
                  ))}
                </div>
              ))}
              {sections.every((group) => !group.tabs.length) && <p className="text-sm text-muted">No matching settings.</p>}
            </nav>
          </div>

          <div className="card order-last p-2">
            <h2 className="px-3 pb-1 pt-2 text-xs font-semibold text-ink">Quick links</h2>
            <ul className="space-y-0.5">
              {isAdmin ? (
                <li>
                  <Link href="/admin" className="flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold text-forest transition hover:bg-mint/40">
                    <ShieldCheck className="size-3.5" />
                    Admin dashboard
                    <ChevronRight className="ml-auto size-3 text-muted/60" />
                  </Link>
                </li>
              ) : null}
              {[
                { label: "Reload workspace data", icon: <RotateCcw className="size-3.5" />, action: () => setReloadOpen(true) },
                { label: "Sign out", icon: <LogOut className="size-3.5" />, action: async () => {
                  await logoutWithApi();
                  window.location.assign(new URL("/login", window.location.origin));
                } },
              ].map((item) => (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => void item.action()}
                    className={cn(
                      "flex min-h-10 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-xs font-medium transition",
                      item.label === "Sign out" ? "text-clay hover:bg-clay/10" : "text-ink-soft hover:bg-mint/40 hover:text-forest",
                    )}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <div className="min-w-0 space-y-3.5">
          <div className="card overflow-hidden">
            <div className="border-b border-line/70 bg-paper/40 p-2.5 sm:p-3">
              <Tabs
                items={[...availableTabs].sort((a, b) => Number(b.id === "profile") - Number(a.id === "profile"))}
                value={tab}
                onChange={(value) => changeTab(value as Tab)}
                layoutId="settings-tabs"
                className="max-w-full"
              />
            </div>

            {tab === "profile" ? (
              <motion.div
                key="profile"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="space-y-5 p-5"
              >
                <AccountIdentity account={user} size="lg" />
                <div className="grid max-w-xl gap-4">
                  <Field label="First name"><input className="input" readOnly value={firstName ?? ""} /></Field>
                  <Field label="Last name"><input className="input" readOnly value={surname.join(" ")} /></Field>
                  <Field label="Account email"><input className="input" readOnly value={user?.email ?? ""} /></Field>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                  <span>{form.businessName}</span><span>{form.currency}</span>
                  {isAdmin && <span>Sales team ({team.length})</span>}
                </div>
                {isAdmin && <>
                  <SectionHeading icon={<UserRound className="size-4" />} title="Workspace contact" description="These shared details are used for workspace correspondence." />
                  {errors.form ? <InlineError message={errors.form} /> : null}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Full name" error={errors.name}>
                      <input value={form.name} onChange={(event) => set("name", event.target.value)} className="input" placeholder="Your full name" />
                    </Field>
                    <Field label="Email" error={errors.email}>
                      <input value={form.email} onChange={(event) => set("email", event.target.value)} type="email" className="input" placeholder="you@company.com" />
                    </Field>
                    <Field label="Phone" error={errors.phone}>
                      <input value={form.phone} onChange={(event) => set("phone", event.target.value)} className="input" placeholder="Your contact number" />
                    </Field>
                    <Field label="Role">
                      <div className="input flex cursor-not-allowed items-center gap-2 bg-paper/60 text-muted">
                        <ShieldCheck className="size-3.5" />{" "}
                        {user ? roleLabels[user.role] ?? user.role : "—"}
                      </div>
                    </Field>
                  </div>

                  <div className="rounded-2xl border border-line/70 bg-paper/30 p-3.5">
                    <p className="text-[11.5px] font-bold text-ink">Signature</p>
                    <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
                      Warm regards,<br />
                      <span className="font-semibold text-ink-soft">{form.name || "—"}</span><br />
                      {form.businessName || "—"}
                    </p>
                  </div>

                </>}
                <div className="flex items-start gap-2.5 rounded-2xl border border-line/70 p-3.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-sky/10 text-sky">
                    <ShieldCheck className="size-3.5" />
                  </span>
                  <div>
                    <p className="text-[11.5px] font-bold text-ink">Password & security</p>
                    <p className="text-[10.5px] text-muted">
                      Managed by your workspace administrator.
                    </p>
                  </div>
                </div>
              </motion.div>
            ) : null}

            {tab === "business" ? (
              <motion.div
                key="business"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="space-y-5 p-5"
              >
                <SectionHeading icon={<Building2 className="size-4" />} title="Business details" description="Printed on every invoice, order confirmation and shipping label." />
                {errors.form ? <InlineError message={errors.form} /> : null}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Business name" error={errors.businessName}>
                    <input value={form.businessName} onChange={(event) => set("businessName", event.target.value)} className="input" placeholder="Your business name" />
                  </Field>
                  <Field label="GSTIN" error={errors.gstin}>
                    <input value={form.gstin} onChange={(event) => set("gstin", event.target.value)} className="input font-mono text-[12px]" placeholder="—" />
                  </Field>
                  <Field label="Currency">
                    <select value={form.currency} onChange={(event) => set("currency", event.target.value)} className="select">
                      <option value="INR">Indian rupee (₹)</option>
                      <option value="USD">US dollar ($)</option>
                      <option value="AED">UAE dirham (د.إ)</option>
                    </select>
                  </Field>
                  <Field label="Warehouse">
                    <div className="input flex items-center gap-2 bg-paper/60 text-muted">{warehouse}</div>
                  </Field>
                </div>
                <Field label="Registered address" error={errors.address}>
                  <textarea value={form.address} onChange={(event) => set("address", event.target.value)} className="textarea" placeholder="Your registered address" />
                </Field>
                <div className="rounded-2xl border border-emerald/15 bg-mint/25 p-3.5">
                  <p className="flex items-center gap-1.5 text-[11.5px] font-bold text-forest">
                    <Check className="size-3.5" /> Invoice preview
                  </p>
                  <div className="mt-2 rounded-xl border border-emerald/10 bg-surface p-3 text-[10.5px] leading-relaxed text-ink-soft">
                    <p className="font-bold text-ink">{form.businessName || "—"}</p>
                    <p className="text-muted">{form.address || "—"}</p>
                    <p className="mt-1 text-muted">GSTIN {form.gstin || "—"} · {form.phone || "—"}</p>
                  </div>
                </div>
              </motion.div>
            ) : null}

            {tab === "notifications" ? (
              <motion.div
                key="notifications"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="space-y-4 p-5"
              >
                <SectionHeading icon={<Bell className="size-4" />} title="Notifications" description="Manage delivery preferences and review your inbox." />
                {notificationError ? <InlineError message={notificationError} /> : null}

                <div className="space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Delivery</p>
                  {loadingPrefs ? <p className="text-sm text-muted">Loading preferences…</p> : null}
                  {!loadingPrefs && !notificationPrefs && notificationError ? (
                    <button type="button" className="btn-secondary" onClick={() => void loadNotificationPrefs()}>Retry</button>
                  ) : null}
                  {notificationPrefs ? [
                    {
                      key: "inApp" as const,
                      title: "In-app notifications",
                      detail: "Keep delivered events in your workspace inbox.",
                      icon: <Bell className="size-3.5" />,
                    },
                    {
                      key: "email" as const,
                      title: "Email mirror",
                      detail: "Send a copy of new in-app notifications when email delivery is configured.",
                      icon: <Mail className="size-3.5" />,
                    },
                  ].map((item) => (
                    <div key={item.key} className="flex items-start justify-between gap-4 rounded-2xl border border-line/70 p-3.5">
                      <div className="flex items-start gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-mint/50 text-forest">
                          {item.icon}
                        </span>
                        <div>
                          <p className="text-[12px] font-bold text-ink">{item.title}</p>
                          <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">{item.detail}</p>
                        </div>
                      </div>
                      <Toggle
                        label={item.title}
                        checked={notificationPrefs[item.key]}
                        disabled={loadingPrefs || savingPrefs || (item.key === "email" && !notificationPrefs.inApp)}
                        onChange={async (value) => {
                          setSavingPrefs(true);
                          setNotificationError("");
                          try {
                            setNotificationPrefs(await updateNotificationPreferences({ [item.key]: value }));
                            toast({
                              title: `${item.title} ${value ? "on" : "off"}`,
                              tone: "info",
                            });
                          } catch (caught) {
                            setNotificationError(messageOf(caught));
                          } finally {
                            setSavingPrefs(false);
                          }
                        }}
                      />
                    </div>
                  )) : null}
                </div>

                <NotificationInbox />

              </motion.div>
            ) : null}

            {isAdmin && tab === "team" ? (
              <motion.div
                key="team"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="space-y-4 p-5"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <SectionHeading icon={<Users className="size-4" />} title="Workspace accounts" description="Add, rename or delete workspace accounts." />
                  <button type="button" onClick={() => setCreateSalesOpen(true)} className="btn-primary shrink-0 text-[11.5px]">
                    <Plus className="size-3.5" /> Add account
                  </button>
                </div>
                <AccountRequests onApproved={() => {
                  setApprovedCount(count => count + 1);
                  void reloadWorkspace();
                }} />
                <TeamRoles onChanged={reloadWorkspace} key={String(createSalesOpen) + approvedCount} />
              </motion.div>
            ) : null}

            {tab === "roles" ? (
              <div className="space-y-4 p-5">
                <SectionHeading icon={<ShieldCheck className="size-4" />} title="Workspace roles" description="Permissions are assigned by account role." />
                <dl className="space-y-3 text-sm">
                  <div><dt className="font-semibold">Admin</dt><dd className="text-muted">Manage workspace accounts and company settings.</dd></div>
                  <div><dt className="font-semibold">Sales Executive</dt><dd className="text-muted">Create leads and deals, move stages, update notes and add or import new products.</dd></div>
                  <div><dt className="font-semibold">All other roles</dt><dd className="text-muted">View the shared dashboard and workspace records.</dd></div>
                </dl>
              </div>
            ) : null}

            {tab === "teams" ? (
              <div className="space-y-4 p-5">
                <SectionHeading icon={<Users className="size-4" />} title="Workspace team" description="View accounts and their roles." />
                <TeamRoles />
              </div>
            ) : null}

            {tab === "custom-fields" || tab === "integrations" ? (
              <p className="p-5 text-sm text-muted">
                {tab === "custom-fields" ? "Custom field configuration is unavailable in this workspace." : "Integration setup is unavailable in this workspace."}
              </p>
            ) : null}

            {tab === "activity" ? (
              <motion.div
                key="activity"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="space-y-4 p-5"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <SectionHeading
                    icon={<History className="size-4" />}
                    title="Login activity"
                    description={`${isAdmin ? "Workspace sign-ins" : "Your sign-ins"} · ${loginLogsTotal} total`}
                  />
                  <button
                    type="button"
                    onClick={() => void loadLoginLogs()}
                    disabled={loginLogsLoading}
                    className="btn-secondary shrink-0 text-[11px]"
                  >
                    {loginLogsLoading ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="size-3.5" />
                    )}
                    Refresh
                  </button>
                </div>

                {loginLogsError ? <InlineError message={loginLogsError} /> : null}

                {loginLogsLoading && loginLogs.length === 0 ? (
                  <p className="rounded-2xl border border-line/70 bg-paper/30 p-5 text-center text-[12px] text-muted">
                    Loading sign-ins…
                  </p>
                ) : loginLogs.length === 0 ? (
                  <p className="rounded-2xl border border-line/70 bg-paper/30 p-5 text-center text-[12px] text-muted">
                    No sign-ins recorded yet. They appear here after someone signs in.
                  </p>
                ) : (
                  <ul className="divide-y divide-line/60">
                    {loginLogs.map((entry) => (
                      <li key={entry.id} className="flex items-center gap-3 py-3">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-mint/50 text-forest">
                          <LogIn className="size-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-bold text-ink">
                            {entry.name} <span className="font-normal text-muted">· {entry.email}</span>
                          </p>
                          <p className="truncate text-[10.5px] text-muted">
                            {new Date(entry.loggedInAt).toLocaleString("en-IN", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                            {entry.ip ? ` · ${entry.ip}` : ""}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "chip capitalize",
                            entry.role === "owner"
                              ? "bg-gold-soft/60 text-amber-800 ring-amber-600/15"
                              : "bg-paper text-muted ring-line",
                          )}
                        >
                          {roleLabels[entry.role] ?? entry.role}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="rounded-2xl border border-line/70 bg-paper/30 p-3.5">
                  <p className="text-[10.5px] leading-relaxed text-muted">
                    Every successful sign-in is stored as a document in the MongoDB
                    <span className="font-semibold text-ink-soft"> users </span>
                    collection, so you can check who logged in and when. Failed attempts are
                    not recorded.
                  </p>
                </div>
              </motion.div>
            ) : null}

            {tab === "data" ? (
              <motion.div
                key="data"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="space-y-4 p-5"
              >
                <SectionHeading icon={<Database className="size-4" />} title="Data & metrics" description="Records, chart metrics and sign-ins are managed by the CRM APIs." />
                <DataJobPanel key={importResource ?? "data"} initialImportResource={importResource} />
                <div className="grid gap-3 sm:grid-cols-4">
                  {[
                    { label: "Customers", value: state.customers.length },
                    { label: "Orders", value: state.orders.length },
                    { label: "Products", value: state.products.length },
                    { label: "Chart metrics", value: metricPanels.filter((panel) => metricDraft[panel.key].length > 0).length },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl border border-line/70 bg-paper/30 p-3">
                      <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-muted">{item.label}</p>
                      <p className="display mt-1 text-[22px] leading-none text-ink tabular">{item.value}</p>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void reloadWorkspace();
                      toast({ title: "Reloading workspace", description: "The latest API data is being fetched.", tone: "info" });
                    }}
                    className="btn-secondary text-[11px]"
                  >
                    <RotateCcw className="size-3.5" /> Reload data
                  </button>
                </div>

                {metricNotice ? <p className="rounded-xl bg-mint/40 px-3 py-2 text-[11px] font-medium text-forest">{metricNotice}</p> : null}
                {metricError ? <InlineError message={metricError} /> : null}

                {metricPanels.map((panel) => {
                  const pointKey = panel.key as PointKey;
                  return (
                  <fieldset key={panel.key} disabled={panel.key === "monthlyTargets" && !isAdmin} className="min-w-0 rounded-2xl border border-line/70 p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[12px] font-bold text-ink">{panel.title}</p>
                        <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">{panel.description}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void persistMetric(panel.key, metricDraft[panel.key], false)}
                          disabled={metricBusy === panel.key}
                          className="btn-secondary text-[10.5px]"
                        >
                          {metricBusy === panel.key ? <Loader2 className="size-3 animate-spin" /> : <Save className="size-3" />}
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => clearMetric(panel.key)}
                          disabled={metricBusy === panel.key}
                          className="btn-ghost text-[10.5px] text-clay"
                        >
                          <Trash2 className="size-3" /> Clear all
                        </button>
                      </div>
                    </div>

                    {panel.key === "monthlyTargets" ? (
                      <>
                        <div className="mt-3 overflow-x-auto">
                          <table className="data-table min-w-[420px]">
                            <thead>
                              <tr>
                                <th>Month</th>
                                <th className="text-right">Target</th>
                                <th className="text-right">Achieved</th>
                                <th />
                              </tr>
                            </thead>
                            <tbody>
                              {metricDraft.monthlyTargets.length === 0 ? (
                                <tr><td colSpan={4} className="py-5 text-center text-muted">No monthly targets saved.</td></tr>
                              ) : (
                                metricDraft.monthlyTargets.map((target, index) => (
                                  <tr key={`${target.month}-${index}`}>
                                    <td>
                                      <input
                                        type="month"
                                        value={target.month}
                                        onChange={(event) => updateTarget(index, { month: event.target.value })}
                                        className="input h-8 px-2 text-[11px]"
                                        aria-label={`Target month ${index + 1}`}
                                      />
                                    </td>
                                    <td>
                                      <input
                                        type="number"
                                        min={0}
                                        value={target.target}
                                        onChange={(event) => updateTarget(index, { target: Number(event.target.value) || 0 })}
                                        className="input h-8 px-2 text-right text-[11px] tabular"
                                        aria-label={`Target amount ${index + 1}`}
                                      />
                                    </td>
                                    <td>
                                      <input
                                        type="number"
                                        min={0}
                                        value={target.achieved}
                                        onChange={(event) => updateTarget(index, { achieved: Number(event.target.value) || 0 })}
                                        className="input h-8 px-2 text-right text-[11px] tabular"
                                        aria-label={`Achieved amount ${index + 1}`}
                                      />
                                    </td>
                                    <td className="text-right">
                                      <button
                                        type="button"
                                        onClick={() => removeRow(panel.key, index)}
                                        className="icon-btn text-clay"
                                        aria-label={`Remove target ${index + 1}`}
                                      >
                                        <Trash2 className="size-3" />
                                      </button>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                        <button type="button" onClick={addTarget} className="mt-3 text-[11px] font-bold text-forest hover:underline">
                          <Plus className="mr-1 inline size-3" /> Add target
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="mt-3 overflow-x-auto">
                          <table className="data-table min-w-[480px]">
                            <thead>
                              <tr>
                                <th>Label</th>
                                <th className="text-right">Value</th>
                                <th className="text-right">Previous</th>
                                <th />
                              </tr>
                            </thead>
                            <tbody>
                              {metricDraft[pointKey].length === 0 ? (
                                <tr><td colSpan={4} className="py-5 text-center text-muted">No points saved.</td></tr>
                              ) : (
                                metricDraft[pointKey].map((point, index) => (
                                  <tr key={`${point.label}-${index}`}>
                                    <td>
                                      <input
                                        value={point.label}
                                        onChange={(event) => updatePoint(pointKey, index, { label: event.target.value })}
                                        className="input h-8 px-2 text-[11px]"
                                        aria-label={`Point label ${index + 1}`}
                                      />
                                    </td>
                                    <td>
                                      <input
                                        type="number"
                                        value={point.value}
                                        onChange={(event) => updatePoint(pointKey, index, { value: Number(event.target.value) || 0 })}
                                        className="input h-8 px-2 text-right text-[11px] tabular"
                                        aria-label={`Point value ${index + 1}`}
                                      />
                                    </td>
                                    <td>
                                      <input
                                        type="number"
                                        value={point.secondary ?? 0}
                                        onChange={(event) => updatePoint(pointKey, index, { secondary: Number(event.target.value) || 0 })}
                                        className="input h-8 px-2 text-right text-[11px] tabular"
                                        aria-label={`Previous value ${index + 1}`}
                                      />
                                    </td>
                                    <td className="text-right">
                                      <button
                                        type="button"
                                        onClick={() => removeRow(pointKey, index)}
                                        className="icon-btn text-clay"
                                        aria-label={`Remove point ${index + 1}`}
                                      >
                                        <Trash2 className="size-3" />
                                      </button>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                        <button type="button" onClick={() => addPoint(pointKey)} className="mt-3 text-[11px] font-bold text-forest hover:underline">
                          <Plus className="mr-1 inline size-3" /> Add point
                        </button>
                      </>
                    )}
                  </fieldset>
                  );
                })}

              </motion.div>
            ) : null}
          </div>
        </div>
      </section>

      {isAdmin && createSalesOpen ? (
        <SalesAccountModal onClose={() => setCreateSalesOpen(false)} onCreated={reloadWorkspace} />
      ) : null}

      <Modal
        open={reloadOpen}
        onClose={() => setReloadOpen(false)}
        title="Reload workspace data?"
        description="Customers, orders, products and settings are fetched again from the API."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setReloadOpen(false)} className="btn-ghost">
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                void reloadWorkspace();
                setReloadOpen(false);
                toast({ title: "Workspace refreshed", description: "Data was reloaded from the CRM API.", tone: "info" });
              }}
              className="btn-primary"
            >
              <RotateCcw className="size-3.5" /> Reload data
            </button>
          </>
        }
      >
        <p className="text-[12px] leading-relaxed text-muted">
          The latest customers, leads, products, orders, settings and chart metrics will be
          fetched again. Unsaved edits in this page will be replaced.
        </p>
      </Modal>
    </div>
  );
}

function SectionHeading({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-mint/50 text-forest">
        {icon}
      </span>
      <div>
        <h2 className="text-[13px] font-bold text-ink">{title}</h2>
        <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">{description}</p>
      </div>
    </div>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-[10.5px] font-medium text-clay">{error}</span> : null}
    </label>
  );
}

function InlineError({ message }: { message: string }) {
  return (
    <p className="rounded-xl border border-clay/15 bg-clay/8 px-3 py-2 text-[11px] font-medium text-clay">
      {message}
    </p>
  );
}

function Toggle({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-50",
        checked ? "bg-forest" : "bg-line",
      )}
    >
      <motion.span
        layout
        transition={{ type: "spring", stiffness: 500, damping: 34 }}
        className={cn(
          "absolute top-0.5 size-5 rounded-full bg-surface shadow-sm",
          checked ? "left-[22px]" : "left-0.5",
        )}
      />
    </button>
  );
}
