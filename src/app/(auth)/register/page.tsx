"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import { signUpAction } from "@/domains/identity/actions";

export default function RegisterPage() {
  const [state, formAction, pending] = useActionState(signUpAction, undefined);
  const [showPassword, setShowPassword] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  return (
    <section>
      <header>
        <p className="font-mono text-xs font-medium tracking-wider text-[#E24A22]">
          New Account
        </p>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[#0B0D11]">
          Create account
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#575B66]">
          Book passes or launch your organizer hub across regional events.
        </p>
      </header>

      <div className="mt-6 grid grid-cols-2 border-b border-[#E4E4DE] text-sm font-semibold">
        <Link
          href="/login"
          className="pb-2.5 text-center text-[#575B66] transition-colors hover:text-[#0B0D11]"
        >
          Sign in
        </Link>
        <span className="border-b-2 border-[#0B0D11] pb-2.5 text-center text-[#0B0D11]">
          Create account
        </span>
      </div>

      <form action={formAction} className="mt-6 space-y-4">
        <div>
          <label htmlFor="register-name" className="block text-xs font-semibold text-[#0B0D11]">
            Full name
          </label>
          <div className="relative mt-1.5 flex items-center">
            <User
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#575B66]"
              aria-hidden="true"
            />
            <input
              id="register-name"
              required
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Amina Bekele"
              className="h-11 w-full rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] pl-10 pr-3.5 text-sm text-[#0B0D11] placeholder:text-[#575B66]/65 transition-colors focus:border-[#0B0D11] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E24A22]/25"
            />
          </div>
        </div>

        <div>
          <label htmlFor="register-email" className="block text-xs font-semibold text-[#0B0D11]">
            Email address
          </label>
          <div className="relative mt-1.5 flex items-center">
            <Mail
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#575B66]"
              aria-hidden="true"
            />
            <input
              id="register-email"
              required
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@organization.com"
              className="h-11 w-full rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] pl-10 pr-3.5 text-sm text-[#0B0D11] placeholder:text-[#575B66]/65 transition-colors focus:border-[#0B0D11] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E24A22]/25"
            />
          </div>
        </div>

        <div>
          <label htmlFor="register-password" className="block text-xs font-semibold text-[#0B0D11]">
            Password
          </label>
          <div className="relative mt-1.5 flex items-center">
            <Lock
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#575B66]"
              aria-hidden="true"
            />
            <input
              id="register-password"
              required
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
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

        <button
          type="submit"
          disabled={pending}
          className="group inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#E24A22] px-5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#C43A16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E24A22] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span>{pending ? "Creating account..." : "Create account"}</span>
          <ArrowRight
            className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-[#575B66]">
        Already registered?{" "}
        <Link
          href="/login"
          className="font-semibold text-[#0B0D11] transition-colors hover:text-[#E24A22]"
        >
          Sign in instead
        </Link>
      </p>
    </section>
  );
}
