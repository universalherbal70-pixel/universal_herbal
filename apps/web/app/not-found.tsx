

import Link from "next/link";
import { ArrowLeft, Leaf, Sprout } from "lucide-react";

export default function NotFound() {
  return (
    <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-paper px-6 py-16 text-center">
      <div className="pointer-events-none absolute inset-0 opacity-60">
        <div className="absolute left-[12%] top-[18%] size-40 rounded-full bg-mint/50 blur-3xl animate-float-slow" />
        <div className="absolute right-[10%] top-[30%] size-56 rounded-full bg-gold-soft/60 blur-3xl animate-float" />
        <div className="absolute bottom-[8%] left-[38%] size-44 rounded-full bg-emerald/10 blur-3xl" />
      </div>

      <div className="relative flex size-16 items-center justify-center rounded-[22px] bg-forest text-gold shadow-[0_20px_50px_-24px_rgba(8,39,29,0.8)]">
        <Sprout className="size-8" />
      </div>
      <p className="relative mt-6 text-[10.5px] font-bold uppercase tracking-[0.24em] text-muted">
        A path less travelled
      </p>
      <h1 className="display relative mt-2 text-[56px] leading-none text-ink sm:text-[72px]">
        404
      </h1>
      <p className="relative mt-3 max-w-md text-[13px] leading-relaxed text-muted">
        This corner of the garden has not been planted yet. The page may have moved, or the
        link may have wandered off the path.
      </p>
      <div className="relative mt-6 flex flex-wrap items-center justify-center gap-2">
        <Link href="/dashboard" className="btn-primary">
          <Leaf className="size-3.5" /> Back to the workspace
        </Link>
        <Link href="/login" className="btn-secondary">
          <ArrowLeft className="size-3.5" /> Sign in
        </Link>
      </div>
      <p className="relative mt-10 text-[10px] text-muted/70">
        Universal Herbal CRM · Goodness, grown &amp; given.
      </p>
    </div>
  );
}
