"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { signInAction } from "@/domains/identity/actions";

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(signInAction, undefined);
  const [showPassword, setShowPassword] = useState(false);
  const [emailValue, setEmailValue] = useState("");
  const [passwordValue, setPasswordValue] = useState("");
  const prefersReducedMotion = useReducedMotion();
  const showDemoQuickFill = process.env.NODE_ENV !== "production";

  const demoAccounts = [
    { label: "Attendee", email: "attendee.1@event-demo.local" },
    { label: "Organizer", email: "organizer.1@event-demo.local" },
    { label: "Staff", email: "staff.1@event-demo.local" },
    { label: "Admin", email: "admin.1@event-demo.local" },
  ];

  return (
    <section>
      <header>
        <p className="font-mono text-xs font-medium tracking-wider text-[#E24A22]">
          Account Access
        </p>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0B0D11]">
          Sign in
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#575B66]">
          Access your attendee tickets, organizer operations, or gate staff tools.
        </p>
      </header>

      <div className="mt-6 grid grid-cols-2 border-b border-[#E4E4DE] text-sm font-semibold">
        <span className="border-b-2 border-[#0B0D11] pb-2.5 text-center text-[#0B0D11]">
          Sign in
        </span>
        <Link
          href="/register"
          className="pb-2.5 text-center text-[#575B66] transition-colors hover:text-[#0B0D11]"
        >
          Create account
        </Link>
      </div>

      <form action={formAction} className="mt-6 space-y-5">
        <div>
          <label htmlFor="login-email" className="block text-xs font-semibold text-[#0B0D11]">
            Email address
          </label>
          <div className="relative mt-1.5 flex items-center">
            <Mail
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#575B66]"
              aria-hidden="true"
            />
            <input
              id="login-email"
              required
              name="email"
              type="email"
              autoComplete="email"
              value={emailValue}
              onChange={(e) => setEmailValue(e.target.value)}
              placeholder="name@organization.com"
              className="h-11 w-full rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] pl-10 pr-3.5 text-sm text-[#0B0D11] placeholder:text-[#575B66]/65 transition-colors focus:border-[#0B0D11] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E24A22]/25"
            />
          </div>
        </div>

        <div>
          <label htmlFor="login-password" className="block text-xs font-semibold text-[#0B0D11]">
            Password
          </label>
          <div className="relative mt-1.5 flex items-center">
            <Lock
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#575B66]"
              aria-hidden="true"
            />
            <input
              id="login-password"
              required
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={passwordValue}
              onChange={(e) => setPasswordValue(e.target.value)}
              placeholder="Enter your password"
              className="h-11 w-full rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] pl-10 pr-10 text-sm text-[#0B0D11] placeholder:text-[#575B66]/65 transition-colors focus:border-[#0B0D11] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E24A22]/25"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2.5 inline-flex h-7 w-7 items-center justify-center rounded-md text-[#575B66] transition-colors hover:bg-[#E4E4DE]/60 hover:text-[#0B0D11]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {state?.error ? (
            <motion.div
              role="alert"
              initial={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{state.error}</span>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <motion.button
          type="submit"
          disabled={pending}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
          className="group inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0B0D11] px-5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#E24A22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span>{pending ? "Signing in..." : "Sign in to workspace"}</span>
          <ArrowRight
            className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </motion.button>
      </form>

      {showDemoQuickFill ? (
        <div className="mt-5 rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-3.5">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#575B66]">
            Demo Workspace Quick-Fill (Dev/Test)
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {demoAccounts.map((account) => (
              <motion.button
                key={account.label}
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                onClick={() => {
                  setEmailValue(account.email);
                  setPasswordValue("DinkineshDemo2026!");
                }}
                className="rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B0D11] transition-colors hover:border-[#E24A22] hover:text-[#E24A22]"
              >
                {account.label}
              </motion.button>
            ))}
          </div>
        </div>
      ) : null}

      <p className="mt-6 text-center text-xs text-[#575B66]">
        New to Dinkinesh?{" "}
        <Link
          href="/register"
          className="font-semibold text-[#E24A22] transition-colors hover:text-[#C43A16]"
        >
          Create an account
        </Link>
      </p>
    </section>
  );
}
