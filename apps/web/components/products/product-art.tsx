import { cn } from "@/lib/utils";

interface ProductArtProps {
  name: string;
  className?: string;
}

export function ProductArt({ name, className }: ProductArtProps) {
  return (
    <div className={cn("chemical-product-art relative overflow-hidden", className)}>
      <span className="absolute bottom-2.5 left-3 font-display text-[13px] font-semibold tracking-tight text-white">
        {name.split(" ").slice(0, 2).join(" ")}
      </span>
    </div>
  );
}
