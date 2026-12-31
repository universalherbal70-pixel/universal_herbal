"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { approveAccountRequest, declineAccountRequest, listAccountRequests, type AccountRequest } from "@/lib/api";
import { managedRoleLabels } from "@/lib/managed-roles";
import { useToast } from "@/components/ui/toast";

export function AccountRequests({ compact = false, onApproved }: { compact?: boolean; onApproved?: () => void }) {
  const [requests, setRequests] = useState<AccountRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    if (busy) return;
    let active = true;
    async function refresh() {
      try {
        const rows = await listAccountRequests();
        if (active) {
          setRequests(rows);
          setError("");
        }
      } catch {
        if (active) setError("Could not refresh account requests.");
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [busy]);

  async function review(request: AccountRequest, role?: string) {
    if (busy || (!role && !window.confirm("Decline the request from " + request.email + "?"))) return;
    setBusy(true);
    try {
      if (role) {
        await approveAccountRequest(request.id, role);
        onApproved?.();
      } else {
        await declineAccountRequest(request.id);
      }
      setRequests(rows => rows.filter(row => row.id !== request.id));
      toast({ title: role ? "Account approved" : "Request declined", description: request.email });
    } catch (cause) {
      toast({ title: cause instanceof Error ? cause.message : "Could not review request.", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  if (!requests.length) return error ? <p role="alert" className="text-sm text-clay">{error}</p> : null;
  const heading = requests.length === 1 ? "1 pending account request" : requests.length + " pending account requests";
  if (compact) return (
    <Link href="/settings?tab=team" className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-mint p-4 text-sm font-semibold text-forest">
      {heading}<span className="underline">Review requests</span>
    </Link>
  );

  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <h3 className="text-sm font-semibold">{heading}</h3>
      {error && <p role="alert" className="text-sm text-clay">{error}</p>}
      {requests.map(request => (
        <form key={request.id} className="flex flex-wrap items-center gap-3 border-b border-line py-3 last:border-0"
          onSubmit={event => {
            event.preventDefault();
            const role = new FormData(event.currentTarget).get("role");
            if (typeof role === "string" && role) void review(request, role);
          }}>
          <div className="min-w-36 flex-1 break-words text-sm">
            <strong>{request.name}</strong>
            <p className="text-xs text-muted">{request.email}</p>
          </div>
          <select required disabled={busy} name="role" aria-label={"Role for " + request.email} className="input max-w-48" defaultValue="">
            <option value="" disabled>Choose role</option>
            {Object.entries(managedRoleLabels).filter(([role]) => role !== "sales_finance").map(([role, label]) =>
              <option key={role} value={role}>{role === "sales" ? label + " (full admin access)" : label}</option>)}
          </select>
          <button className="btn-primary" type="submit" disabled={busy}>Approve</button>
          <button className="btn-secondary text-clay" type="button" disabled={busy} onClick={() => void review(request)}>Decline</button>
        </form>
      ))}
    </section>
  );
}
