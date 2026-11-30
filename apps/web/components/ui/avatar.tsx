import { cn } from "@/lib/utils";

interface AvatarProps {
  initials: string;
  name?: string;
  accent?: string;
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

export function Avatar({ initials, name, accent = "#0e3527", size = "md", className, ring }: AvatarProps) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full font-bold tracking-wide text-white/95 shadow-sm",
        ring && "ring-2 ring-surface",
        sizes[size],
        className,
      )}
      style={{
        background: `linear-gradient(145deg, ${accent} 0%, ${shade(accent, -18)} 100%)`,
      }}
      title={name}
      aria-label={name ?? initials}
    >
      <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.28),transparent_60%)]" />
      <span className="relative">{initials}</span>
    </span>
  );
}

function shade(hex: string, amount: number) {
  const normalized = hex.replace("#", "");
  const num = Number.parseInt(normalized, 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + amount));
  const b = Math.min(255, Math.max(0, (num & 0xff) + amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}
