"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Leaf,
  Loader2,
  Lock,
  Mail,
  Sparkles,
  User,
} from "lucide-react";
import { loginSchema, signupSchema } from "@herbal/validations";
import { LeafMark } from "@/components/icons";
import { loginWithApi, signupWithApi } from "@/lib/api";
import { cn } from "@/lib/utils";

type Mode = "login" | "signup";

const ease = [0.22, 1, 0.36, 1] as const;
const DEFAULT_REDIRECT = "/dashboard";

/**
 * Resolve the post-login destination without trusting the raw `next` value.
 * Backslashes and scheme-relative URLs can be normalized by `new URL()` into
 * an external origin, so the parsed origin must always match our own.
 */
function postLoginTarget(next: string | null, origin: string) {
  if (!next || !next.startsWith("/")) return DEFAULT_REDIRECT;
  try {
    const url = new URL(next, origin);
    if (url.origin !== origin || url.pathname.startsWith("/api/")) return DEFAULT_REDIRECT;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return DEFAULT_REDIRECT;
  }
}

export default function LoginPage() {
  return (
    <Suspense fallback={<p role="status" className="p-6 text-sm text-muted">Loading sign-in…</p>}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const next = useSearchParams().get("next");
  const adminSignIn = next?.split(/[?#]/, 1)[0] === "/admin";
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // `new Date()` is a runtime-only value; setting it after mount keeps this
  // route prerender-safe under Cache Components.
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setYear(new Date().getFullYear());
  }, []);

  const isSignup = !adminSignIn && mode === "signup";

  const switchMode = (next: Mode) => {
    setMode(next);
    setError("");
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setName("");
    if (next === "signup") {
      setEmail("");
    }
  };

  const finishAuth = (role?: string) => {
    const params = new URLSearchParams(window.location.search);
    const target = postLoginTarget(params.get("next"), window.location.origin);
    window.location.assign(role === "admin" && target === DEFAULT_REDIRECT ? "/admin" : target);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (isSignup) {
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
      const parsed = signupSchema.safeParse({ name, email, password, remember });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? "Check your details and try again.");
        return;
      }

      setLoading(true);
      try {
        await signupWithApi(
          parsed.data.name,
          parsed.data.email,
          parsed.data.password,
          parsed.data.remember ?? true,
        );
        finishAuth();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Could not create your account.");
        setLoading(false);
      }
      return;
    }

    const parsed = loginSchema.safeParse({ email, password, remember });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your details and try again.");
      return;
    }

    setLoading(true);
    try {
      const account = await loginWithApi(parsed.data.email, parsed.data.password, parsed.data.remember ?? true, adminSignIn);
      finishAuth(account.role);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Sign in failed. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="relative z-10 min-h-dvh bg-paper p-3 sm:p-5">
      <div className="mx-auto grid min-h-[calc(100dvh-24px)] w-full max-w-[1320px] overflow-hidden rounded-[32px] border border-line/80 bg-surface shadow-lift sm:min-h-[calc(100dvh-40px)] lg:grid-cols-[1.06fr_0.94fr]">
        <Showcase />
        <div
          className="relative flex items-center justify-center overflow-hidden px-6 py-10 sm:px-12 lg:border-l lg:border-line/60 lg:px-14"
          style={{
            backgroundImage:
              "radial-gradient(circle at 100% 0%, rgba(47,122,84,0.07), transparent 42%), linear-gradient(180deg, var(--surface-raised) 0%, var(--surface) 100%)",
          }}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-mint/40 blur-3xl"
          />
          <div className="relative w-full max-w-[400px]">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease }}
            >
              <div className="mb-8 flex items-center gap-2 lg:hidden">
                <span className="flex size-9 items-center justify-center rounded-xl bg-forest text-gold">
                  <LeafMark className="size-6" />
                </span>
                <div>
                  <p className="display text-[16px] leading-none text-ink">Universal Herbal</p>
                  <p className="mt-0.5 text-[8.5px] font-bold uppercase tracking-[0.22em] text-muted">Herbal CRM</p>
                </div>
              </div>

              <div className="mb-7 flex items-start justify-between gap-3 border-b border-line/60 pb-5">
                <div>
                  <p className="eyebrow">Your herbal workspace</p>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
                    A calm, modern home for customers, leads and stock.
                  </p>
                </div>
                <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-emerald/15 bg-mint/50 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.16em] text-forest sm:inline-flex">
                  <span className="size-1.5 rounded-full bg-emerald" /> Secure sign in
                </span>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald/15 bg-mint/50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-forest">
                <Sparkles className="size-3" /> {isSignup ? "Join the workspace" : "Welcome back"}
              </span>
              <h1 className="display mt-4 text-[38px] leading-[1.03] text-ink sm:text-[44px]">
                {adminSignIn ? "Admin sign-in" : isSignup ? (
                  <>
                    Let&apos;s grow <span className="italic text-emerald">together.</span>
                  </>
                ) : (
                  <>
                    Good things are <span className="italic text-emerald">growing</span> here.
                  </>
                )}
              </h1>
              <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
                {adminSignIn
                  ? "Use your administrator email and password to open the admin dashboard."
                  : isSignup
                  ? "Create your account to start nurturing customers, leads and every herbal remedy in stock."
                  : "Sign in to your workspace to nurture customers, move leads and keep every herbal remedy in stock."}
              </p>

              {!adminSignIn ? <div
                role="tablist"
                aria-label="Authentication mode"
                className="mt-5 grid grid-cols-2 gap-1 rounded-2xl border border-line/70 bg-paper/70 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isSignup}
                  onClick={() => switchMode("login")}
                  className={cn(
                    "h-9 rounded-xl text-[12.5px] font-bold transition",
                    !isSignup
                      ? "bg-forest text-cream shadow-sm"
                      : "text-muted hover:bg-surface hover:text-ink",
                  )}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSignup}
                  onClick={() => switchMode("signup")}
                  className={cn(
                    "h-9 rounded-xl text-[12.5px] font-bold transition",
                    isSignup
                      ? "bg-forest text-cream shadow-sm"
                      : "text-muted hover:bg-surface hover:text-ink",
                  )}
                >
                  Sign up
                </button>
              </div> : null}
            </motion.div>

            <motion.form
              onSubmit={submit}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.12, ease }}
              className="mt-8 space-y-4"
            >
              {isSignup ? (
                <div>
                  <label htmlFor="name" className="label">
                    Full name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted/70" />
                    <input
                      id="name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      className="input pl-10"
                      placeholder="Your full name"
                      required
                    />
                  </div>
                </div>
              ) : null}

              <div>
                <label htmlFor="email" className="label">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted/70" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="input pl-10"
                    placeholder="you@company.com"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="label">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted/70" />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={isSignup ? "new-password" : "current-password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="input px-10"
                    placeholder="••••••••"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted transition hover:text-ink"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {isSignup ? (
                <div>
                  <label htmlFor="confirmPassword" className="label">
                    Confirm password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted/70" />
                    <input
                      id="confirmPassword"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      className="input pl-10"
                      placeholder="••••••••"
                      required
                    />
                  </div>
                </div>
              ) : null}

              <label className="flex cursor-pointer items-center gap-2 text-[12px] font-medium text-ink-soft">
                <span className="relative flex size-4 items-center justify-center">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                    className="peer size-4 appearance-none rounded-[5px] border border-line bg-surface transition checked:border-forest checked:bg-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald/30"
                  />
                  <svg
                    viewBox="0 0 12 12"
                    className="pointer-events-none absolute size-2.5 text-cream opacity-0 peer-checked:opacity-100"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M2 6.2 4.7 9 10 3.4" />
                  </svg>
                </span>
                Keep me signed in for 7 days
              </label>

              {error ? (
                <motion.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-xl border border-clay/15 bg-clay/8 px-3 py-2 text-[11.5px] font-medium text-clay"
                >
                  {error}
                </motion.p>
              ) : null}

              <button type="submit" disabled={loading} className="btn-primary h-11 w-full text-[13.5px]">
                {loading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    {isSignup ? "Creating your account…" : "Opening workspace…"}
                  </>
                ) : (
                  <>
                    {adminSignIn ? "Open admin dashboard" : isSignup ? "Create account" : "Enter workspace"} <ArrowRight className="size-4" />
                  </>
                )}
              </button>
            </motion.form>

            <div className="mt-6 space-y-2 text-center text-[12px] text-muted">
              {!adminSignIn ? (
                <p>
                  {isSignup ? "Already have an account?" : "New to Universal Herbal?"}{" "}
                  <button
                    type="button"
                    onClick={() => switchMode(isSignup ? "login" : "signup")}
                    className="font-semibold text-emerald transition hover:text-forest"
                  >
                    {isSignup ? "Sign in" : "Create an account"}
                  </button>
                </p>
              ) : null}
              <Link href={adminSignIn ? "/login" : "/login?next=/admin"} className="font-semibold text-emerald hover:text-forest">
                {adminSignIn ? "Back to workspace sign-in" : "Admin sign-in"}
              </Link>
            </div>

            <div className="mt-8 flex items-center justify-between border-t border-line/70 pt-4 text-[10.5px] text-muted">
              <span>© {year ?? "—"} Universal Herbal</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Showcase() {
  return (
    <div className="relative hidden overflow-hidden bg-forest-deep px-10 py-10 text-cream lg:flex lg:flex-col lg:justify-between">
      <div className="grain absolute inset-0" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(63,125,91,0.5),transparent_50%),radial-gradient(circle_at_90%_80%,rgba(201,162,75,0.22),transparent_45%)]" />
      <div className="leaf-grid absolute inset-0 opacity-30" />

      <motion.div
        className="absolute -right-16 top-24 size-72 rounded-full border border-white/10"
        animate={{ rotate: 360 }}
        transition={{ duration: 46, repeat: Infinity, ease: "linear" }}
      >
        <span className="absolute -left-1 top-1/2 size-2 rounded-full bg-gold" />
        <span className="absolute left-1/3 top-0 size-1.5 rounded-full bg-mint/60" />
      </motion.div>
      <motion.div
        className="absolute -bottom-24 -left-16 size-[420px] rounded-full border border-white/[0.07]"
        animate={{ rotate: -360 }}
        transition={{ duration: 64, repeat: Infinity, ease: "linear" }}
      >
        <span className="absolute right-6 top-10 size-2 rounded-full bg-gold/80" />
      </motion.div>

      <div className="relative flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-[15px] bg-gold text-forest-deep shadow-[0_10px_30px_-12px_rgba(201,162,75,0.9)]">
          <LeafMark className="size-7" />
        </span>
        <div>
          <p className="display text-[19px] leading-none text-cream">Universal Herbal</p>
          <p className="mt-1 text-[9.5px] font-bold uppercase tracking-[0.26em] text-cream/40">
            Herbal CRM
          </p>
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.15, ease }}
        className="relative mt-10 max-w-[480px]"
      >
        <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-gold">
          <Leaf className="size-3" /> Grown with care, sold with clarity
        </p>
        <h2 className="display mt-5 text-[44px] leading-[1.02] text-cream">
          Every leaf.
          <br />
          Every customer.
          <br />
          <span className="italic text-gold">Remembered.</span>
        </h2>
        <p className="mt-4 max-w-[360px] text-[13px] leading-relaxed text-cream/55">
          One calm workspace for your customers, leads, inventory and the numbers that keep
          your herbal business blooming.
        </p>
      </motion.div>

      <div className="relative flex items-center justify-between border-t border-white/10 pt-4 text-[10.5px] text-cream/40">
        <span>Goodness, grown & given.</span>
        <span className="flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-mint" /> Workspace ready
        </span>
      </div>
    </div>
  );
}
