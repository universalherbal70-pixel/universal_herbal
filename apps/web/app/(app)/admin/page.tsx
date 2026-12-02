"use client";

import { redirect } from "next/navigation";
import { WorkspaceDashboard } from "@/components/dashboard/workspace-dashboard";
import { useCrm } from "@/lib/crm-store";

export default function AdminPage() {
  const { hydrated, user } = useCrm();

  if (!hydrated) {
    return <p role="status" className="text-sm text-muted">Checking access...</p>;
  }

  if (!user) return null;
  if (user.role !== "admin") redirect("/dashboard");

  return <WorkspaceDashboard />;
}
