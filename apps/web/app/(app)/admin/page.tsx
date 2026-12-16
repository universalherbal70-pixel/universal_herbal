"use client";

import { redirect } from "next/navigation";
import { AccountRequests } from "@/components/settings/account-requests";
import { WorkspaceDashboard } from "@/components/dashboard/workspace-dashboard";
import { useCrm } from "@/lib/crm-store";
import { useHasHydrated } from "@/lib/use-has-hydrated";

export default function AdminPage() {
  const { hydrated, user } = useCrm();

  const hasHydrated = useHasHydrated();

  if (!hasHydrated || !hydrated) {
    return <p role="status" className="text-sm text-muted">Checking access...</p>;
  }

  if (!user) return null;
  if (user.role !== "admin") redirect("/dashboard");

  return <><AccountRequests compact /><WorkspaceDashboard /></>;
}
