"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import {
  ChevronLeft,
  Star,
  TrendingUp,
  TrendingDown,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Zap,
  Hand,
  Flame,
  Users,
} from "lucide-react";
import { usePatient } from "@/hooks/usePatients";
import {
  useRewardsAccount,
  useRewardsTransactions,
  useAdjustRewards,
  useRewardsConfig,
  useExpireRewards,
  useGrantReferral,
} from "@/hooks/useRewards";
import { REWARDS_LEVEL_LABELS, REWARDS_LEVEL_COLORS, RewardsLevel } from "@/types";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import Spinner from "@/components/ui/Spinner";
import { cn } from "@/lib/utils";

const TX_TYPE_LABELS: Record<string, string> = {
  visit: "Visita",
  on_time: "Puntualidad",
  cleaning: "Limpieza",
  treatment_completed: "Tratamiento completado",
  referral_completed: "Referido",
  review: "Reseña",
  consecutive_semesters: "Semestral",
  welcome: "Bienvenida",
  birthday_visit: "Cumpleaños",
  adjustment: "Ajuste manual",
  points_expired: "Puntos vencidos",
};

const LEVEL_ORDER = ["starter", "bronze", "silver", "gold", "diamond"] as const;

const LEVEL_ICONS: Record<string, string> = {
  starter: "⬜",
  bronze: "🥉",
  silver: "🥈",
  gold: "🥇",
  diamond: "💎",
};

const LEVEL_BADGE_COLORS: Record<string, string> = {
  starter: "bg-slate-100 dark:bg-gray-700 border-slate-200 dark:border-gray-600 text-slate-600 dark:text-gray-300",
  bronze: "bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300",
  silver: "bg-gray-100 dark:bg-gray-700/60 border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200",
  gold: "bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800 text-yellow-800 dark:text-yellow-300",
  diamond: "bg-violet-50 dark:bg-violet-900/20 border-violet-200 dark:border-violet-800 text-violet-800 dark:text-violet-300",
};

const adjustTypeOptions = [
  { value: "manual_add", label: "Agregar puntos" },
  { value: "manual_deduct", label: "Descontar puntos" },
];

// ─── Modal de ajuste ──────────────────────────────────────────────────────────

interface AdjustModalProps {
  open: boolean;
  onClose: () => void;
  patientId: string;
}

function AdjustModal({ open, onClose, patientId }: AdjustModalProps) {
  const [txType, setTxType] = useState<"manual_add" | "manual_deduct">("manual_add");
  const [points, setPoints] = useState("");
  const [description, setDescription] = useState("");

  const adjust = useAdjustRewards(patientId, () => {
    setPoints("");
    setDescription("");
    setTxType("manual_add");
    onClose();
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const p = parseInt(points, 10);
    if (!p || p <= 0) return;
    adjust.mutate({ transaction_type: txType, points: p, description: description.trim() });
  }

  function handleClose() {
    setPoints("");
    setDescription("");
    setTxType("manual_add");
    onClose();
  }

  return (
    <Modal open={open} onClose={handleClose} title="Ajuste manual de puntos" size="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Select
          label="Tipo de ajuste"
          value={txType}
          onChange={(e) => setTxType(e.target.value as "manual_add" | "manual_deduct")}
          options={adjustTypeOptions}
        />
        <Input
          label="Puntos *"
          type="number"
          min="1"
          value={points}
          onChange={(e) => setPoints(e.target.value)}
          placeholder="Ej: 50"
          required
        />
        <Input
          label="Descripción *"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Motivo del ajuste..."
          required
        />
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={handleClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            loading={adjust.isPending}
            disabled={!points || !description.trim()}
          >
            Aplicar ajuste
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Panel "Cómo funciona el programa" ───────────────────────────────────────

function ProgramInfoPanel() {
  const [open, setOpen] = useState(false);
  const { data: config, isLoading } = useRewardsConfig();

  const autoTypes = config?.points_table.filter((e) => e.trigger === "auto") ?? [];
  const manualTypes = config?.points_table.filter((e) => e.trigger === "manual") ?? [];

  return (
    <div className="rounded-xl bg-white dark:bg-gray-800 shadow-sm border border-slate-100 dark:border-gray-700 overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-gray-700 transition-colors"
      >
        <div className="flex items-center gap-2">
          <Star size={16} className="text-yellow-500" />
          <span className="font-semibold text-slate-800 dark:text-white text-sm">Cómo funciona el programa</span>
        </div>
        {open ? <ChevronUp size={16} className="text-slate-400 dark:text-gray-500" /> : <ChevronDown size={16} className="text-slate-400 dark:text-gray-500" />}
      </button>

      {open && (
        <div className="border-t border-slate-100 dark:border-gray-700 px-5 py-4 space-y-5">
          {isLoading ? (
            <div className="flex justify-center py-4"><Spinner /></div>
          ) : (
            <>
              {/* Niveles con beneficios */}
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide mb-2">Niveles y beneficios</p>
                <div className="space-y-2">
                  {config?.level_thresholds.map((lvl) => (
                    <div
                      key={lvl.level}
                      className={`rounded-lg border px-3 py-2.5 ${LEVEL_BADGE_COLORS[lvl.level]}`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-base">{LEVEL_ICONS[lvl.level]}</span>
                          <span className="text-sm font-semibold">{lvl.label}</span>
                          {lvl.discount_pct > 0 && (
                            <span className="rounded-full bg-white/60 dark:bg-black/20 px-2 py-0.5 text-xs font-bold">
                              {lvl.discount_pct}% descuento
                            </span>
                          )}
                        </div>
                        <span className="text-xs opacity-70">{lvl.threshold.toLocaleString("es-NI")} pts</span>
                      </div>
                      {lvl.perks.length > 0 && (
                        <ul className="mt-1.5 space-y-0.5">
                          {lvl.perks.map((perk, i) => (
                            <li key={i} className="flex items-start gap-1.5 text-xs opacity-80">
                              <span className="mt-0.5 shrink-0">✓</span>
                              <span>{perk}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Política de inactividad */}
              <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/30 px-3 py-2.5">
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-0.5">Política de inactividad</p>
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Si un paciente no tiene visitas durante <strong>12 meses consecutivos</strong>,
                  sus puntos se vencen automáticamente y regresa al nivel Starter.
                </p>
              </div>

              {/* Puntos automáticos */}
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <Zap size={13} className="text-amber-500" />
                  <p className="text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">Puntos automáticos</p>
                </div>
                <div className="divide-y divide-slate-50 dark:divide-gray-700 rounded-lg border border-slate-100 dark:border-gray-700 overflow-hidden">
                  {autoTypes.map((entry) => (
                    <div key={entry.key} className="flex items-center justify-between px-3 py-2 bg-white dark:bg-gray-800">
                      <span className="text-sm text-slate-700 dark:text-gray-300">{entry.label}</span>
                      <span className="text-sm font-semibold text-green-600 dark:text-green-400">+{entry.points} pts</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bonos manuales */}
              {manualTypes.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <Hand size={13} className="text-violet-500" />
                    <p className="text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">Bonos manuales</p>
                  </div>
                  <div className="divide-y divide-slate-50 dark:divide-gray-700 rounded-lg border border-slate-100 dark:border-gray-700 overflow-hidden">
                    {manualTypes.map((entry) => (
                      <div key={entry.key} className="flex items-center justify-between px-3 py-2 bg-white dark:bg-gray-800">
                        <span className="text-sm text-slate-700 dark:text-gray-300">{entry.label}</span>
                        <span className="text-sm font-semibold text-violet-600 dark:text-violet-400">+{entry.points} pts</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function PatientRewardsPage() {
  const { id } = useParams<{ id: string }>();
  const { data: patient } = usePatient(id);
  const { data: account, isLoading: loadingAccount } = useRewardsAccount(id);
  const [page, setPage] = useState(1);
  const { data: txData, isLoading: loadingTx } = useRewardsTransactions(id, page);
  const [showAdjust, setShowAdjust] = useState(false);
  const expire = useExpireRewards(id);
  const grantReferral = useGrantReferral(id);

  const transactions = txData?.data ?? [];
  const meta = txData?.meta;

  return (
    <div className="p-6 space-y-5">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between">
        <div>
          <Link
            href={`/patients/${id}`}
            className="inline-flex items-center gap-1.5 text-sm text-slate-500 dark:text-gray-400 hover:text-slate-700 dark:hover:text-gray-300 transition-colors"
          >
            <ChevronLeft size={16} />
            {patient?.full_name ?? "Paciente"}
          </Link>
          <h1 className="mt-2 text-xl font-semibold text-slate-800 dark:text-white">Smile Rewards</h1>
        </div>
        {account && (
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setShowAdjust(true)}>
              <SlidersHorizontal size={15} />
              Ajuste manual
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={grantReferral.isPending}
              onClick={() => {
                if (window.confirm(
                  `¿Otorgar bono de referido a ${patient?.full_name}?\n\nSe acreditarán los puntos de "Referido completado" a este paciente.`
                )) {
                  grantReferral.mutate();
                }
              }}
            >
              <Users size={15} />
              Referido
            </Button>
            {account.total_points > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
                loading={expire.isPending}
                onClick={() => {
                  if (window.confirm(
                    `¿Expirar los ${account.total_points.toLocaleString("es-NI")} puntos de ${patient?.full_name}?\n\nEsto los dejará en 0 y regresará al nivel Starter. Esta acción no se puede deshacer.`
                  )) {
                    expire.mutate();
                  }
                }}
              >
                <Flame size={15} />
                Expirar puntos
              </Button>
            )}
          </div>
        )}
      </div>

      {loadingAccount ? (
        <div className="flex justify-center py-10"><Spinner /></div>
      ) : !account ? (
        <div className="rounded-xl bg-white dark:bg-gray-800 p-8 text-center text-slate-400 dark:text-gray-500 shadow-sm border border-slate-100 dark:border-gray-700">
          Este paciente no tiene cuenta Smile Rewards.
        </div>
      ) : (
        <>
          {/* Cuenta */}
          <div className="rounded-xl bg-white dark:bg-gray-800 p-6 shadow-sm border border-slate-100 dark:border-gray-700">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-yellow-50 dark:bg-yellow-900/20">
                  <Star size={28} className="text-yellow-500" />
                </div>
                <div>
                  <Badge
                    label={REWARDS_LEVEL_LABELS[account.level as RewardsLevel]}
                    className={`text-sm px-3 py-1 ${REWARDS_LEVEL_COLORS[account.level as RewardsLevel]}`}
                  />
                  <p className="mt-1 text-3xl font-bold text-slate-800 dark:text-white">
                    {account.total_points.toLocaleString("es-NI")}
                    <span className="ml-2 text-base font-normal text-slate-400 dark:text-gray-500">puntos</span>
                  </p>
                </div>
              </div>

              {account.progress.next_level && (
                <div className="w-64">
                  <div className="flex justify-between text-xs text-slate-500 dark:text-gray-400 mb-1">
                    <span>Hacia {REWARDS_LEVEL_LABELS[account.progress.next_level as RewardsLevel]}</span>
                    <span>{account.progress.progress_pct}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-gray-700">
                    <div
                      className="h-2 rounded-full bg-yellow-400 transition-all"
                      style={{ width: `${account.progress.progress_pct}%` }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-400 dark:text-gray-500">
                    Faltan {account.progress.points_needed?.toLocaleString("es-NI")} puntos
                  </p>
                </div>
              )}
            </div>

            {account.benefits_suspended && (
              <div className="mt-4 rounded-lg bg-amber-50 dark:bg-amber-900/20 px-4 py-2.5 text-sm text-amber-700 dark:text-amber-400">
                Beneficios suspendidos por inactividad mayor a 12 meses.
              </div>
            )}

            {account.last_visit_date && (
              <p className="mt-3 text-xs text-slate-400 dark:text-gray-500">
                Última visita: {format(parseISO(account.last_visit_date), "d 'de' MMMM yyyy", { locale: es })}
              </p>
            )}
          </div>

          {/* Historial de transacciones */}
          <div className="rounded-xl bg-white dark:bg-gray-800 shadow-sm border border-slate-100 dark:border-gray-700 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-gray-700">
              <h2 className="font-semibold text-slate-800 dark:text-white">Historial de transacciones</h2>
            </div>

            {loadingTx ? (
              <div className="flex justify-center py-10"><Spinner /></div>
            ) : transactions.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400 dark:text-gray-500">
                Sin transacciones registradas.
              </div>
            ) : (
              <>
                <div className="divide-y divide-slate-50 dark:divide-gray-700">
                  {transactions.map((tx) => (
                    <div key={tx.id} className="flex items-center gap-4 px-5 py-3.5">
                      <div
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                          tx.points > 0
                            ? "bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400"
                            : "bg-red-50 dark:bg-red-900/20 text-red-500"
                        )}
                      >
                        {tx.points > 0 ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-800 dark:text-white">
                          {TX_TYPE_LABELS[tx.transaction_type] ?? tx.transaction_type}
                        </p>
                        {tx.description && (
                          <p className="text-xs text-slate-400 dark:text-gray-500 truncate">{tx.description}</p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={cn(
                            "text-sm font-semibold",
                            tx.points > 0 ? "text-green-600 dark:text-green-400" : "text-red-500"
                          )}
                        >
                          {tx.points > 0 ? "+" : ""}{tx.points}
                        </p>
                        <p className="text-xs text-slate-400 dark:text-gray-500">
                          {tx.balance_after.toLocaleString("es-NI")} total
                        </p>
                      </div>
                      <div className="text-right text-xs text-slate-400 dark:text-gray-500 shrink-0 w-20">
                        {format(parseISO(tx.created_at), "dd/MM/yy", { locale: es })}
                      </div>
                    </div>
                  ))}
                </div>

                {meta && meta.pages > 1 && (
                  <div className="flex items-center justify-between border-t border-slate-100 dark:border-gray-700 px-5 py-3">
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      Página {page} de {meta.pages}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={page === 1}
                        onClick={() => setPage((p) => p - 1)}
                      >
                        ← Anterior
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={page === meta.pages}
                        onClick={() => setPage((p) => p + 1)}
                      >
                        Siguiente →
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}

      {/* Panel "Cómo funciona" siempre visible */}
      <ProgramInfoPanel />

      <AdjustModal
        open={showAdjust}
        onClose={() => setShowAdjust(false)}
        patientId={id}
      />
    </div>
  );
}
