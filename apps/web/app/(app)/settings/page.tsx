"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Bell,
  Building2,
  Check,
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
  ShieldCheck,
  Sparkles,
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
import { Avatar } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { NotificationInbox } from "@/components/settings/notification-inbox";
import { DataJobPanel } from "@/components/settings/data-job-panel";
import { cn } from "@/lib/utils";

type Tab = "profile" | "business" | "notifications" | "team" | "activity" | "data";

type PointKey = Extract<MetricKey, "weeklyRevenue" | "customerGrowth">;

const tabs: Array<{ id: Tab; label: string }> = [
  { id: "profile", label: "Profile" },
  { id: "business", label: "Business" },
  { id: "notifications", label: "Notifications" },
  { id: "team", label: "Team" },
  { id: "activity", label: "Login activity" },
  { id: "data", label: "Data & metrics" },
];

const roleLabels: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  manager: "Manager",
  sales: "Sales",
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
  const {
    state,
    updateSettings,
    saveMetric: saveMetricToApi,
    deleteMetric: deleteMetricFromApi,
    reloadWorkspace,
    user,
  } = useCrm();
  const team = state.insights.team;
  const warehouse = state.products[0]?.warehouse ?? "—";
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>("profile");
  const [form, setForm] = useState<WorkspaceSettings>(state.settings);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [reloadOpen, setReloadOpen] = useState(false);

  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>({
    inApp: true,
    email: false,
  });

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
    setForm(state.settings);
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
    try {
      setNotificationPrefs(await getNotificationPreferences());
    } catch (caught) {
      setErrors({ form: messageOf(caught) });
    }
  };

  const changeTab = (next: Tab) => {
    setTab(next);
    if (next === "activity") void loadLoginLogs();
    if (next === "notifications") void loadNotificationPrefs();
  };

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("tab") as Tab | null;
    // Only honor the incoming deep link on first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (requested && tabs.some((item) => item.id === requested)) changeTab(requested);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dirty = useMemo(
    () => (Object.keys(form) as Array<keyof WorkspaceSettings>).some((key) => form[key] !== state.settings[key]),
    [form, state.settings],
  );

  const set = <K extends keyof WorkspaceSettings>(key: K, value: WorkspaceSettings[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const save = async () => {
    const parsed = settingsSchema.safeParse(form);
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
      await updateSettings(parsed.data);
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
        eyebrow="Workspace"
        title="Settings"
        description="Your name, your business, the little preferences that make the workspace feel like yours."
        actions={
          tab === "profile" || tab === "business" ? (
            <button type="button" onClick={() => void save()} disabled={saving || !dirty} className="btn-primary">
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
              {saving ? "Saving…" : dirty ? "Save changes" : "Saved"}
            </button>
          ) : null
        }
      />

      <section className="grid gap-3.5 xl:grid-cols-[300px_1fr]">
        <div className="space-y-3.5">
          <div className="card relative overflow-hidden p-5">
            <div className="pointer-events-none absolute -right-8 -top-10 size-32 rounded-full bg-mint/50 blur-2xl" />
            <div className="relative flex items-center gap-3">
              <Avatar
                initials={user?.initials ?? "—"}
                name={user?.name ?? form.name}
                accent={user?.avatarColor}
                size="xl"
              />
              <div className="min-w-0">
                <p className="truncate text-[14px] font-bold text-ink">{(user?.name ?? form.name) || "Your profile"}</p>
                <p className="truncate text-[11px] text-muted">{(user?.email ?? form.email) || "—"}</p>
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-gold-soft/60 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-amber-800">
                  <ShieldCheck className="size-2.5" /> {user ? roleLabels[user.role] ?? user.role : "—"}
                </span>
              </div>
            </div>
            <dl className="relative mt-4 space-y-2.5 border-t border-line/60 pt-3 text-[11px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Workspace</dt>
                <dd className="truncate font-semibold text-ink">{form.businessName || "—"}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Currency</dt>
                <dd className="font-semibold text-ink">{form.currency || "—"}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Team</dt>
                <dd className="font-semibold text-ink">{team.length} members</dd>
              </div>
            </dl>
            <div className="relative mt-4 rounded-xl bg-mint/30 p-3">
              <p className="flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[0.12em] text-forest">
                <Sparkles className="size-3" /> Little tip
              </p>
              <p className="mt-1 text-[10.5px] leading-relaxed text-forest/70">
                A complete business address makes invoices feel more trustworthy. It takes
                two minutes and pays back in small ways.
              </p>
            </div>
          </div>

          <div className="card p-4">
            <p className="eyebrow">Quick links</p>
            <ul className="mt-2 space-y-1">
              {[
                { label: "Reload workspace data", icon: <RotateCcw className="size-3.5" />, action: () => setReloadOpen(true) },
                { label: "Invite a teammate", icon: <Users className="size-3.5" />, action: () => { setTab("team"); setInviteOpen(true); } },
                { label: "Sign out", icon: <LogOut className="size-3.5" />, action: async () => {
                  await logoutWithApi();
                  window.location.assign(new URL("/login", window.location.origin));
                } },
              ].map((item) => (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => void item.action()}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[11.5px] font-semibold text-ink-soft transition hover:bg-paper hover:text-forest"
                  >
                    <span className="text-muted">{item.icon}</span>
                    {item.label}
                    <ChevronRight className="ml-auto size-3 text-muted/60" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="space-y-3.5">
          <div className="card overflow-hidden">
            <div className="border-b border-line/70 p-3">
              <Tabs
                items={tabs}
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
                <SectionHeading icon={<UserRound className="size-4" />} title="Your profile" description="How you appear across the workspace and on customer emails." />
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
                <SectionHeading icon={<Bell className="size-4" />} title="Notifications" description="Gentle nudges, never noise. Choose what reaches you." />
                {errors.form ? <InlineError message={errors.form} /> : null}

                <div className="space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Delivery</p>
                  {[
                    {
                      key: "inApp" as const,
                      title: "In-app notifications",
                      detail: "Keep delivered events in your workspace inbox.",
                      icon: <Bell className="size-3.5" />,
                    },
                    {
                      key: "email" as const,
                      title: "Email mirror",
                      detail: "Forward in-app events to your configured webhook or mail provider.",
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
                        checked={notificationPrefs[item.key]}
                        onChange={async (value) => {
                          const previous = notificationPrefs;
                          setNotificationPrefs((current) => ({ ...current, [item.key]: value }));
                          try {
                            await updateNotificationPreferences({ [item.key]: value });
                            toast({
                              title: `${item.title} ${value ? "on" : "off"}`,
                              tone: "info",
                            });
                          } catch (caught) {
                            setNotificationPrefs(previous);
                            setErrors({ form: messageOf(caught) });
                          }
                        }}
                      />
                    </div>
                  ))}
                </div>

                <NotificationInbox />

                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Workspace events</p>
                {[
                  {
                    key: "lowStockAlerts" as const,
                    title: "Low stock alerts",
                    detail: "When a product drops to its reorder level or runs out.",
                    icon: <Bell className="size-3.5" />,
                  },
                  {
                    key: "weeklyDigest" as const,
                    title: "Weekly harvest digest",
                    detail: "A Monday summary of revenue, orders and customer movement.",
                    icon: <Mail className="size-3.5" />,
                  },
                  {
                    key: "orderNotifications" as const,
                    title: "Order updates",
                    detail: "When an order is placed, paid, packed or delivered.",
                    icon: <Sparkles className="size-3.5" />,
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
                      checked={form[item.key]}
                      onChange={async (value) => {
                        set(item.key, value);
                        try {
                          await updateSettings({ [item.key]: value });
                          toast({
                            title: `${item.title} ${value ? "on" : "off"}`,
                            description: value ? "You will hear about it when it matters." : "The workspace will stay quiet about this.",
                            tone: "info",
                          });
                        } catch {
                          set(item.key, !value);
                          setErrors({ form: `Could not save ${item.title.toLowerCase()}.` });
                        }
                      }}
                    />
                  </div>
                ))}
                <div className="rounded-2xl bg-paper/50 p-3.5">
                  <p className="text-[10.5px] leading-relaxed text-muted">
                    In-app events are stored in PostgreSQL. Email mirroring is sent to the server&apos;s
                    configured webhook (set <span className="font-mono">NOTIFICATION_EMAIL_WEBHOOK_URL</span>);
                    leave it unset to keep everything in-app. Workspace contact:{" "}
                    <span className="font-semibold text-ink-soft">{form.email || "—"}</span>.
                  </p>
                </div>
              </motion.div>
            ) : null}

            {tab === "team" ? (
              <motion.div
                key="team"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="space-y-4 p-5"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <SectionHeading icon={<Users className="size-4" />} title="Team" description="The people who tend the shop with you." />
                  <button type="button" onClick={() => setInviteOpen(true)} className="btn-primary shrink-0 text-[11.5px]">
                    <Users className="size-3.5" /> Invite teammate
                  </button>
                </div>
                {team.length === 0 ? (
                  <p className="rounded-2xl border border-line/70 bg-paper/30 p-5 text-center text-[12px] text-muted">
                    Team members will appear here once they are added to the workspace.
                  </p>
                ) : (
                  <ul className="divide-y divide-line/60">
                    {team.map((member) => (
                      <li key={member.id} className="flex items-center gap-3 py-3">
                        <Avatar initials={member.initials} name={member.name} accent={member.avatarColor} size="md" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12.5px] font-bold text-ink">{member.name}</p>
                          <p className="truncate text-[10.5px] text-muted">{member.email}</p>
                        </div>
                        <div className="hidden text-right sm:block">
                          <p className="text-[10.5px] font-semibold capitalize text-ink-soft">{roleLabels[member.role] ?? member.role}</p>
                          <p className="text-[9.5px] text-muted">{member.territory || "—"}</p>
                        </div>
                        <span
                          className={cn(
                            "chip capitalize",
                            member.role === "owner"
                              ? "bg-gold-soft/60 text-amber-800 ring-amber-600/15"
                              : "bg-paper text-muted ring-line",
                          )}
                        >
                          {roleLabels[member.role] ?? member.role}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="rounded-2xl border border-line/70 bg-paper/30 p-3.5">
                  <p className="text-[11.5px] font-bold text-ink">Roles, simply put</p>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
                    Owners see everything. Managers run customers and leads. Sales focus on
                    pipeline. Fulfilment owns stock and dispatch.
                  </p>
                </div>
              </motion.div>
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
                    description={`Recent sign-ins stored in MongoDB · ${loginLogsTotal} total`}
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
                <DataJobPanel />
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
                  <div key={panel.key} className="rounded-2xl border border-line/70 p-3.5">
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
                  </div>
                  );
                })}

              </motion.div>
            ) : null}
          </div>
        </div>
      </section>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite a teammate"
        description="Invitations are coordinated with your workspace administrator."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setInviteOpen(false)} className="btn-ghost">
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setInviteOpen(false);
                toast({
                  title: "Invitation details captured",
                  description: "Your administrator will complete the invitation.",
                  tone: "info",
                });
              }}
              className="btn-primary"
            >
              <Mail className="size-3.5" /> Continue
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Email address">
            <input className="input" type="email" placeholder="teammate@company.com" autoFocus />
          </Field>
          <Field label="Role">
            <select className="select" defaultValue="sales">
              <option value="manager">Manager</option>
              <option value="sales">Sales</option>
              <option value="fulfillment">Fulfilment</option>
            </select>
          </Field>
          <p className="text-[10.5px] leading-relaxed text-muted">
            Invitations can be revoked at any time. New accounts appear in the sign-in register
            after their first login.
          </p>
        </div>
      </Modal>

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
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200",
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
