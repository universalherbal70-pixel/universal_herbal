"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import {
  ArrowRight,
  Boxes,
  ClipboardList,
  FileCheck2,
  Eye,
  EyeOff,
  FlaskConical,
  Loader2,
  Lock,
  Mail,
  Sparkles,
  User,
} from "lucide-react";
import { brand } from "@herbal/config";
import { loginSchema, signupSchema } from "@herbal/validations";
import { SampleMark } from "@/components/icons";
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
  const [submitted, setSubmitted] = useState(false);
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
    setSubmitted(false);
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
    setSubmitted(false);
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
        await signupWithApi(parsed.data.name, parsed.data.email, parsed.data.password);
        switchMode("login");
        setSubmitted(true);
        setLoading(false);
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
    <div className="relative z-10 min-h-dvh bg-forest p-3 sm:p-5">
      <div className="mx-auto grid min-h-[calc(100dvh-24px)] w-full max-w-[1320px] overflow-hidden rounded-[32px] border border-line/80 bg-surface shadow-lift sm:min-h-[calc(100dvh-40px)] lg:grid-cols-[1.06fr_0.94fr]">
        <Showcase />
        <div
          className="chemical-auth-form relative flex items-center justify-center overflow-hidden bg-paper px-6 py-10 sm:px-12 lg:border-l lg:border-line/60 lg:px-14"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-gold-soft/45 blur-3xl"
          />
          <div className="relative w-full max-w-[400px]">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease }}
            >
              <div className="mb-8 flex items-center gap-2 lg:hidden">
                <span className="flex size-9 items-center justify-center rounded-xl bg-forest text-gold">
                  <SampleMark className="size-6" />
                </span>
                <div>
                  <p className="display text-[16px] leading-none text-ink">{brand.name}</p>
                  <p className="mt-0.5 text-[8.5px] font-bold uppercase tracking-[0.22em] text-muted">{brand.product}</p>
                </div>
              </div>

              <div className="mb-7 flex items-start justify-between gap-3 border-b border-line/60 pb-5">
                <div>
                  <p className="eyebrow">Chemical sample workspace</p>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
                    <strong className="font-semibold text-forest">Sample catalogue</strong>, stock, and customer orders.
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
                    Create your <span className="italic text-orange-ink">account.</span>
                  </>
                ) : (
                  <>
                    Sign in to your <span className="italic text-orange-ink">workspace.</span>
                  </>
                )}
              </h1>
              <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
                {adminSignIn
                  ? "Use your administrator email and password to open the admin dashboard."
                  : isSignup
                  ? "An admin must approve your request before you can sign in."
                  : "Sign in to manage chemical samples, sales enquiries, and inventory."}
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

              {!isSignup && <label className="flex cursor-pointer items-center gap-2 text-[12px] font-medium text-ink-soft">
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
              </label>}
              {submitted && (
                <p role="status" className="rounded-xl bg-mint p-3 text-sm text-forest">
                  Request sent. You can sign in with this email and password once an admin approves your account.
                </p>
              )}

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
                    {isSignup ? "Sending your request…" : "Opening workspace…"}
                  </>
                ) : (
                  <>
                    {adminSignIn ? "Open admin dashboard" : isSignup ? "Request access" : "Enter workspace"} <ArrowRight className="size-4" />
                  </>
                )}
              </button>
            </motion.form>

            <div className="mt-6 space-y-2 text-center text-[12px] text-muted">
              {!adminSignIn ? (
                <p>
                  {isSignup ? "Already have an account?" : "Need a CRM account?"}{" "}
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
              <span>© {year ?? "—"} {brand.name}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Showcase() {
  return (
    <div className="relative hidden overflow-hidden chemical-hero chemical-auth-showcase px-10 py-10 text-cream lg:flex lg:flex-col xl:px-14 xl:py-12">
      <div className="relative flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-[15px] bg-forest text-cream shadow-card">
          <SampleMark className="size-7" />
        </span>
        <div>
          <p className="display text-[19px] leading-none text-cream">{brand.name}</p>
          <p className="mt-1 text-[9.5px] font-bold uppercase tracking-[0.26em] text-mint-deep">
            {brand.product}
          </p>
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.15, ease }}
        className="relative mt-8 max-w-[500px] xl:mt-12"
      >
        <p className="inline-flex items-center gap-2 rounded-full border border-mint-deep/25 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-gold">
          <FlaskConical className="size-3" /> Chemical sample management
        </p>
        <h2 className="display mt-5 text-[clamp(2rem,3.7vw,3.375rem)] leading-[1.05] text-cream">
          Chemical samples, <span className="italic text-gold">from request to delivery.</span>
        </h2>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-mint-deep">
          Keep <strong className="font-semibold text-cream">chemical specifications</strong>, <strong className="font-semibold text-cream">sample availability</strong>, and customer requests together so your team can find the right sample and track its dispatch.
        </p>
        <ul className="mt-6 space-y-4 border-t border-mint-deep/25 pt-5">
          {[
            { icon: FileCheck2, title: "Chemical catalogue", detail: <>Find samples by <strong className="font-semibold text-gold">CAS number</strong>, grade, or batch. Keep each <strong className="font-semibold text-gold">safety data sheet</strong> with its record.</> },
            { icon: Boxes, title: "Sample inventory", detail: <>Check <strong className="font-semibold text-cream">stock by warehouse</strong> and see which samples need replenishment.</> },
            { icon: ClipboardList, title: "Enquiries and orders", detail: <>Follow customer requests from the first enquiry through <strong className="font-semibold text-cream">order fulfilment</strong>.</> },
          ].map(({ icon: Icon, title, detail }) => (
            <li key={title} className="flex items-start gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 text-gold"><Icon aria-hidden="true" className="size-4" /></span>
              <div>
                <p className="text-sm font-semibold text-cream">{title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-mint-deep">{detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </motion.div>
    </div>
  );
}
