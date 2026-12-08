"use client";

import { useEffect, useState } from "react";
import type { User } from "@herbal/types";
import { listManagedAccounts } from "@/lib/api";

export function TeamRoles() {
  const [accounts, setAccounts] = useState<User[]>();
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    listManagedAccounts().then(
      (result) => { if (mounted) setAccounts(result); },
      (cause) => { if (mounted) setError(cause instanceof Error ? cause.message : "Could not load team accounts."); },
    );
    return () => { mounted = false; };
  }, []);

  return <div className="space-y-3">
    {error && <p role="alert" className="text-sm text-rose">{error}</p>}
    {!accounts && !error && <p role="status" className="text-sm text-muted">Loading team accounts…</p>}
    {accounts?.length === 0 && <p className="text-sm text-muted">No sales accounts yet.</p>}
    <ul className="divide-y divide-line">
      {accounts?.map((account) => (
        <li key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div><p className="text-sm font-semibold">{account.name}</p><p className="text-xs text-muted">{account.email}</p></div>
          <span className="chip bg-mint text-forest">Sales</span>
        </li>
      ))}
    </ul>
  </div>;
}
