import type { LucideIcon } from "lucide-react";
type Metric = { label: string; value: string; hint: string; icon: LucideIcon; color: string };
export function OverviewCards({ items, hydrated = true }: { items: Metric[]; hydrated?: boolean }) {
  return (
    <dl className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
      {items.map(({ label, value, hint, icon: Icon, color }) => (
        <div key={label} className="card min-w-0 p-4 sm:p-5">
          <dt className="flex items-center justify-between gap-2">
            <span className="eyebrow">{label}</span>
            <span className={`grid size-8 shrink-0 place-items-center rounded-full ${color}`}>
              <Icon aria-hidden="true" className="size-4" />
            </span>
          </dt>
          <dd className="display mt-2 break-words text-[25px] leading-none text-ink tabular">
            {hydrated ? value : "?"}
          </dd>
          <dd className="mt-1.5 text-[10.5px] text-muted">{hint}</dd>
        </div>
      ))}
    </dl>
  );
}
