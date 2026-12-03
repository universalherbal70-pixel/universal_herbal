"use client";

import { currency } from "@herbal/shared";
import { useCrm } from "@/lib/crm-store";
import { cn, formatOptionalMonth } from "@/lib/utils";

export function MonthlyTargets({ className }: { className?: string }) {
  const { monthlyTargets } = useCrm().state.insights;
  const lastTarget = monthlyTargets[monthlyTargets.length - 1];

  return (
    <div className={cn("card p-5", className)}>
      <div className="flex items-center justify-between">
        <div>
          <p className="eyebrow">Targets</p>
          <h2 className="section-title mt-1">Progress against plan</h2>
        </div>
        <span className="chip bg-mint/50 text-forest ring-emerald/10">
          {monthlyTargets.length} months
        </span>
      </div>
      <ul className="mt-4 space-y-3">
        {monthlyTargets.length === 0 ? (
          <li className="py-6 text-center text-[12px] text-muted">No targets saved yet.</li>
        ) : (
          monthlyTargets.map((item) => {
            const ratio = item.target === 0 ? 0 : (item.achieved / item.target) * 100;
            return (
              <li key={item.month}>
                <div className="flex items-baseline justify-between text-[11px]">
                  <span className="font-semibold text-ink-soft">{formatOptionalMonth(item.month)}</span>
                  <span className="text-muted">
                    {currency(item.achieved, true)}{" "}
                    <span className="text-[10px]">/ {currency(item.target, true)}</span>
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-paper-deep">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      ratio >= 100 ? "bg-emerald" : "bg-gold",
                    )}
                    style={{ width: `${Math.min(ratio, 100)}%` }}
                  />
                </div>
              </li>
            );
          })
        )}
      </ul>
      <div className="mt-4 rounded-xl bg-gold-soft/40 p-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-amber-800">Latest target</p>
        <p className="mt-1 text-[11px] leading-relaxed text-amber-900/70">
          {lastTarget
            ? `${formatOptionalMonth(lastTarget.month)} target is ${currency(lastTarget.target, true)}. ${currency(lastTarget.achieved, true)} achieved so far.`
            : "Add a monthly target in Settings → Data & metrics."}
        </p>
      </div>
    </div>
  );
}
