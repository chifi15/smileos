"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Star, Settings, ChevronDown, ChevronUp, Phone } from "lucide-react";
import { useRewardsPatientsByLevel } from "@/hooks/useRewards";
import { REWARDS_LEVEL_LABELS, REWARDS_LEVEL_COLORS, RewardsLevel } from "@/types";
import Badge from "@/components/ui/Badge";
import PatientSearch from "@/components/ui/PatientSearch";
import PlanGate from "@/components/ui/PlanGate";

const LEVELS: RewardsLevel[] = ["diamond", "gold", "silver", "bronze", "starter"];

function PatientsByLevel() {
  const { data, isLoading } = useRewardsPatientsByLevel();
  const [open, setOpen] = useState<RewardsLevel | null>(null);
  if (isLoading || !data) return null;

  return (
    <div className="mt-6 border-t border-slate-100 dark:border-gray-700 pt-5 text-left">
      <h2 className="mb-2 text-sm font-semibold text-slate-700 dark:text-gray-300">Pacientes por nivel</h2>
      <div className="rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 divide-y divide-slate-100 dark:divide-gray-700 overflow-hidden">
        {LEVELS.map((level) => {
          const list = data[level] ?? [];
          const isOpen = open === level;
          return (
            <div key={level}>
              <button
                type="button"
                disabled={list.length === 0}
                onClick={() => setOpen(isOpen ? null : level)}
                className="flex w-full items-center justify-between px-4 py-3 hover:bg-slate-50 dark:hover:bg-gray-700/50 disabled:cursor-default disabled:hover:bg-transparent transition-colors"
              >
                <Badge label={REWARDS_LEVEL_LABELS[level]} className={REWARDS_LEVEL_COLORS[level]} />
                <span className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-gray-300">
                  {list.length} {list.length === 1 ? "paciente" : "pacientes"}
                  {list.length > 0 && (isOpen ? <ChevronUp size={14} className="text-slate-400" /> : <ChevronDown size={14} className="text-slate-400" />)}
                </span>
              </button>
              {isOpen && (
                <ul className="bg-slate-50/60 dark:bg-gray-900/30 divide-y divide-slate-100 dark:divide-gray-700">
                  {list.map((p) => (
                    <li key={p.patient_id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <Link
                        href={`/patients/${p.patient_id}/rewards`}
                        className="truncate text-sm font-medium text-slate-800 dark:text-white hover:text-blue-600 transition-colors"
                      >
                        {p.full_name}
                      </Link>
                      <span className="flex shrink-0 items-center gap-3 text-xs text-slate-500 dark:text-gray-400">
                        {p.phone && (
                          <span className="flex items-center gap-1"><Phone size={11} />{p.phone}</span>
                        )}
                        <span className="font-semibold">{p.total_points.toLocaleString("es-NI")} pts</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function RewardsPage() {
  const router = useRouter();
  const [selected, setSelected] = useState<{ id: string; name: string } | null>(null);

  function handleSelect(p: { id: string; name: string } | null) {
    setSelected(p);
    if (p) router.push(`/patients/${p.id}/rewards`);
  }

  return (
    <PlanGate feature="Smile Rewards">
    <div className="flex h-full flex-col items-center overflow-y-auto p-6">
      <div className="w-full max-w-md text-center">
        <div className="mb-4 flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-yellow-50 dark:bg-yellow-900/20">
            <Star size={32} className="text-yellow-500" />
          </div>
        </div>
        <h1 className="mb-1 text-xl font-semibold text-slate-800 dark:text-white">Smile Rewards</h1>
        <p className="mb-6 text-sm text-slate-500 dark:text-gray-400">
          Busca un paciente para ver su cuenta de puntos e historial.
        </p>
        <PatientSearch
          value={selected}
          onChange={handleSelect}
          placeholder="Buscar paciente..."
        />

        <PatientsByLevel />

        <div className="mt-6 border-t border-slate-100 dark:border-gray-700 pt-5">
          <Link
            href="/rewards/config"
            className="inline-flex items-center gap-2 text-sm text-slate-500 dark:text-gray-400 hover:text-slate-800 dark:hover:text-white transition-colors rounded-lg px-4 py-2 hover:bg-slate-50 dark:hover:bg-gray-700 border border-slate-200 dark:border-gray-600"
          >
            <Settings size={15} />
            Configurar programa de puntos
          </Link>
        </div>
      </div>
    </div>
    </PlanGate>
  );
}
