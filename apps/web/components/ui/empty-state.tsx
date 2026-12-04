import type { ReactNode } from "react";
import { PackageOpen } from "lucide-react";

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}

export function EmptyState({ title, description, action, icon }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[22px] border border-dashed border-line bg-paper/40 px-6 py-14 text-center">
      <div className="relative mb-4 flex size-14 items-center justify-center rounded-2xl bg-mint/60 text-forest">
        <span className="absolute inset-0 rounded-2xl bg-mint/40 blur-md" />
        <span className="relative">{icon ?? <PackageOpen className="size-6" />}</span>
      </div>
      <p className="text-sm font-bold text-ink">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
