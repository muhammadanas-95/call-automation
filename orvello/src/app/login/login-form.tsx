"use client";

import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { ArrowRight, Loader2, TriangleAlert } from "lucide-react";
import { login, type LoginState } from "./actions";

const field =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none " +
  "placeholder:text-slate-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-100";

/** `demo` is passed only for the built-in demo account, so the form opens ready to submit. */
export function LoginForm({ demo }: { demo: { email: string; password: string } | null }) {
  const next = useSearchParams().get("next") ?? "";
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <label className="block text-sm font-medium text-slate-700">
        Email or username
        <input
          name="email"
          type="text"
          autoCapitalize="none"
          required
          autoComplete="username"
          defaultValue={state.email ?? demo?.email ?? ""}
          className={field}
        />
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Password
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          defaultValue={demo?.password ?? ""}
          className={field}
        />
      </label>

      {state.error && (
        <p role="alert" className="flex gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {state.error}
        </p>
      )}

      <button
        disabled={pending}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-brand-700 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-900/20 transition hover:from-brand-500 disabled:opacity-60"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {pending ? "Signing in…" : "Open the dashboard"}
        {!pending && <ArrowRight className="h-4 w-4" />}
      </button>
    </form>
  );
}
