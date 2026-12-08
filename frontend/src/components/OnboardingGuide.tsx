"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Circle, X, Rocket } from "lucide-react";
import { useOnboarding } from "@/hooks/useOnboarding";

const DISMISS_KEY = "smileos_onboarding_dismissed";

export default function OnboardingGuide() {
  const { data } = useOnboarding();
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  if (!data || dismissed) return null;

  const pct = data.required_total
    ? Math.round((data.required_done / data.required_total) * 100)
    : 100;

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
    setDismissed(true);
  }

  return (
    <section className="rounded-xl border border-blue-100 dark:border-blue-900/40 bg-blue-50/60 dark:bg-blue-900/10 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Rocket size={18} className="text-blue-600 dark:text-blue-400" />
          <div>
            <h2 className="font-semibold text-slate-800 dark:text-white">
              {data.all_required_done ? "¡Tu clínica está lista!" : "Primeros pasos"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              {data.required_done} de {data.required_total} pasos esenciales completos
            </p>
          </div>
        </div>
        <button
          onClick={dismiss}
          aria-label="Ocultar guía"
          title="Ocultar guía"
          className="rounded p-1 text-slate-400 hover:bg-white/70 hover:text-slate-600 dark:hover:bg-gray-700"
        >
          <X size={16} />
        </button>
      </div>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white dark:bg-gray-700">
        <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${pct}%` }} />
      </div>

      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {data.steps.map((s) => (
          <li key={s.key}>
            <Link
              href={s.href}
              className="flex items-start gap-3 rounded-lg bg-white dark:bg-gray-800 border border-slate-100 dark:border-gray-700 px-3 py-2.5 hover:border-blue-300 transition-colors"
            >
              {s.done ? (
                <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-500" />
              ) : (
                <Circle size={18} className="mt-0.5 shrink-0 text-slate-300 dark:text-gray-600" />
              )}
              <span className="min-w-0">
                <span className={`block text-sm font-medium ${s.done ? "text-slate-400 line-through" : "text-slate-800 dark:text-white"}`}>
                  {s.title}
                  {s.optional && <span className="ml-2 text-[10px] font-normal uppercase text-slate-400">opcional</span>}
                </span>
                <span className="block text-xs text-slate-500 dark:text-gray-400">
                  {s.detail ? `${s.detail} · ` : ""}{s.description}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
