import { LeafMark } from "@/components/icons";
import { cn } from "@/lib/utils";

interface ProductArtProps {
  name: string;
  accent: [string, string];
  className?: string;
  compact?: boolean;
}

export function ProductArt({ name, accent, className, compact = false }: ProductArtProps) {
  return (
    <div
      className={cn("relative overflow-hidden", className)}
      style={{
        background: `linear-gradient(140deg, ${accent[0]} 0%, ${accent[1]} 100%)`,
      }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_15%,rgba(255,255,255,0.34),transparent_55%),radial-gradient(circle_at_85%_90%,rgba(8,39,29,0.4),transparent_55%)]" />
      <div className="leaf-grid absolute inset-0 opacity-25" />
      <div className="absolute -right-5 -top-5 size-20 rounded-full border border-white/20" />
      <div className="absolute -bottom-8 -left-6 size-24 rounded-full border border-white/10" />
      <span
        className={cn(
          "absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white/25",
          compact ? "opacity-30" : "opacity-50",
        )}
      >
        <LeafMark className={compact ? "size-8" : "size-14"} />
      </span>
      <span
        className={cn(
          "absolute bottom-2.5 left-3 font-display font-semibold tracking-tight text-white/80",
          compact ? "text-[11px]" : "text-[13px]",
        )}
      >
        {name.split(" ").slice(0, 2).join(" ")}
      </span>
      <span className="absolute right-3 top-3 rounded-full border border-white/20 bg-white/10 px-2 py-0.5 text-[8px] font-bold uppercase tracking-[0.12em] text-white/70 backdrop-blur">
        Universal Herbal
      </span>
    </div>
  );
}
