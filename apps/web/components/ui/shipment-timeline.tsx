import type { ReactNode } from "react";
import { BadgeCheck, Check, ChevronRight, ClipboardList, Package, PackageCheck, Truck } from "lucide-react";

export function SummaryCard({ title, children, action }: { title: ReactNode; children: ReactNode; action?: ReactNode }) {
  return <div className="relative">
    {action && <div className="absolute right-5 top-5">{action}</div>}
    <details open className="card group min-w-0 p-5 text-ink">
    <summary className="section-title flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 transition-transform group-open:rotate-90" />
      {action ? <span className="flex flex-wrap items-center gap-2 pr-16">{title}</span> : title}
    </summary>
    <div className="mt-6 text-sm [overflow-wrap:anywhere]">{children}</div>
    </details>
  </div>;
}

const milestones = [
  { label: "Request received", icon: ClipboardList, color: "bg-sky-600", tint: "bg-sky-50 text-sky-900" },
  { label: "Confirmed", icon: BadgeCheck, color: "bg-violet-600", tint: "bg-violet-50 text-violet-900" },
  { label: "Packed", icon: Package, color: "bg-amber-600", tint: "bg-amber-50 text-amber-900" },
  { label: "Shipped", icon: Truck, color: "bg-indigo-600", tint: "bg-indigo-50 text-indigo-900" },
  { label: "Delivered", icon: PackageCheck, color: "bg-emerald-600", tint: "bg-emerald-50 text-emerald-900" },
];

export function ShipmentTimeline({ current, firstLabel, received, confirmed, courier, createdAt, dispatchedOn, formatDate }: {
  current: number;
  firstLabel: string;
  received: string;
  confirmed: string;
  courier?: string | null;
  createdAt: string;
  dispatchedOn?: string | null;
  formatDate: (date: string) => string;
}) {
  const notes = [
    received,
    confirmed,
    "Package ready for dispatch",
    courier ? "Sent via " + courier : "Package dispatched",
    "Delivery confirmed",
  ];
  return <ol aria-label="Shipment progress">
    {milestones.map(({ label, icon: Icon, color, tint }, index) => {
      const active = index === current;
      const reached = index <= current;
      const date = index === 0 ? createdAt : index === 3 ? dispatchedOn : null;
      return <li key={label} aria-current={active ? "step" : undefined}
        className="relative flex items-start gap-3 pb-3 last:pb-0">
        {index < milestones.length - 1 && <span aria-hidden="true"
          className={`absolute left-[17px] top-10 -bottom-1 w-0.5 ${index < current ? "bg-gradient-to-b from-sky-400 to-emerald-400" : "bg-slate-200"}`} />}
        <span className={`relative mt-1 grid size-9 shrink-0 place-items-center rounded-full ${reached ? color + " text-white shadow-sm" : "bg-slate-100 text-slate-500"}`}>
          <Icon aria-hidden="true" className="size-[18px]" />
          {index < current && <Check aria-hidden="true" className="absolute -right-1 -bottom-1 size-4 rounded-full bg-emerald-600 p-0.5 ring-2 ring-white" />}
        </span>
        <div className={`min-w-0 flex-1 rounded-xl px-3 py-2 ${active ? tint : reached ? "text-ink" : "text-slate-500"}`}>
          <div className="flex flex-wrap items-center justify-between gap-1 font-semibold">
            {index === 0 ? firstLabel : label}
            {active && <span className="rounded-full bg-white/80 px-2 py-0.5 text-[11px]">{current === 4 ? "Complete" : "Current"}</span>}
          </div>
          {reached && <p className="mt-0.5 text-xs leading-5">{notes[index]}</p>}
          {reached && date && <time dateTime={date} className="mt-1 block text-xs font-medium">{formatDate(date)}</time>}
        </div>
      </li>;
    })}
  </ol>;
}

