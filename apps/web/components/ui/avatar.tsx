import { cn } from "@/lib/utils";

interface AvatarProps {
  initials: string;
  name?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
  ring?: boolean;
}

const sizes = {
  xs: "size-6 text-[9px]",
  sm: "size-8 text-[10px]",
  md: "size-10 text-[11px]",
  lg: "size-12 text-[13px]",
  xl: "size-16 text-lg",
};

export function Avatar({ initials, name, size = "md", className, ring }: AvatarProps) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full bg-linear-to-br from-emerald to-forest font-bold tracking-wide text-white/95 shadow-sm",
        ring && "ring-2 ring-surface",
        sizes[size],
        className,
      )}
      title={name}
      aria-label={name ?? initials}
    >
      <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.28),transparent_60%)]" />
      <span className="relative">{initials}</span>
    </span>
  );
}
