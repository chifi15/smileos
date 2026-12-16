"use client";

import FinanceSummaryPanel from "@/components/finance/FinanceSummaryPanel";
import TransactionModal from "@/components/finance/TransactionModal";
import React, { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { colorForProduct, materialColor, altFinanceColor } from "@/lib/material-colors";
import { useCostTreatments, useCostProducts, type ApiTreatment } from "@/hooks/useCostos";
import {
  TrendingUp,
  TrendingDown,
  Plus,
  Trash2,
  Download,
  ChevronLeft,
  ChevronRight,
  X,
  Camera,
  FileImage,
  User,
  Pencil,
  Package,
  Check,
  ChevronDown,
  ChevronUp,
  Settings2,
  Search,
  Eye,
  EyeOff,
  RotateCcw,
} from "lucide-react";
import toast from "react-hot-toast";
import apiClient from "@/lib/api-client";
import {
  useFinanceSummary,
  useTransactions,
  useCreateTransaction,
  useUpdateTransaction,
  useDeleteTransaction,
  useBulkDeleteTransactions,
  useExchangeRate,
  useUpdateExchangeRate,
  useIncomeByPatient,
  usePatientTransactions,
  useUploadReceipt,
  useDeleteReceipt,
  useExpenseCategories,
  useCreateExpenseCategory,
  useUpdateExpenseCategory,
  useDeleteExpenseCategory,
  useHonorarios,
  useDoctors,
  useGananciaBreakdown,
  useDeletedTransactions,
  useRestoreTransaction,
  type ExpenseCategoryItem,
  type HonorariosProcedure,
  type HonorariosDoctor,
  type GananciaByProcedure,
  type GananciaByDoctor,
} from "@/hooks/useFinances";
import { usePatientSearch } from "@/hooks/usePatients";
import {
  FinanceTransaction,
  FinanceType,
  FinanceCategory,
  INCOME_CATEGORY_LABELS,
  EXPENSE_CATEGORY_LABELS,
  ALL_CATEGORY_LABELS,
  TransactionCreatePayload,
} from "@/types";
import { fmtDate, useEscapeKey, normalizeSearch } from "@/lib/utils";

const MONTHS_ES = [
  "", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

// ─── Date input DD/MM/AAAA ────────────────────────────────────────────────────

function procedureNames(
  tx: { cost_treatment?: { name: string } | null; procedure?: { name: string } | null; extra_procedures?: { cost_treatment_id?: string; procedure_id?: string }[] | null },
  treatments: ApiTreatment[],
): string[] {
  const names: string[] = [];
  const main = tx.cost_treatment?.name ?? tx.procedure?.name;
  if (main) names.push(main);
  for (const ep of tx.extra_procedures ?? []) {
    const id = ep.cost_treatment_id ?? ep.procedure_id;
    const name = treatments.find((t) => t.id === id)?.name;
    if (name) names.push(name);
  }
  return names;
}

function ProcedureCell({ names }: { names: string[] }) {
  if (names.length === 0) return <>—</>;
  return (
    <>
      {names.map((n, i) => (
        <div key={i}>{n}</div>
      ))}
    </>
  );
}

function fmt(n: number) {
  return new Intl.NumberFormat("es-NI", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
}


// ─── Summary Card ─────────────────────────────────────────────────────────────


function SummaryCard({ label, value, color, sub }: {
  label: string; value: number; color: string; sub?: string;
}) {
  return (
    <div className={`rounded-xl border p-4 ${color}`}>
      <p className="text-xs font-medium text-slate-500 dark:text-gray-300 mb-1">{label}</p>
      <p className="text-xl font-bold text-slate-800 dark:text-white">C$ {fmt(value)}</p>
      {sub && <p className="text-xs text-slate-400 dark:text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

// ─── Patient Combobox ──────────────────────────────────────────────────────────

/** Multiplicador efectivo de honorarios y costos fijos: lo escrito, o la cantidad si se deja vacío. */
// ─── Authenticated Image (fetches with JWT) ───────────────────────────────────

function AuthenticatedImage({ path, className }: { path: string; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let url: string;
    apiClient.get(path, { responseType: "blob" })
      .then((res) => {
        url = URL.createObjectURL(res.data);
        setSrc(url);
      })
      .catch(() => setError(true));
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [path]);

  if (error) return (
    <div className="flex items-center justify-center h-32 rounded-xl bg-slate-100 text-slate-400 text-sm">
      No se pudo cargar la imagen
    </div>
  );
  if (!src) return (
    <div className="flex items-center justify-center h-32 rounded-xl bg-slate-100 text-slate-400 text-sm animate-pulse">
      Cargando…
    </div>
  );
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="Comprobante" className={className} />;
}

// ─── Receipt Modal ─────────────────────────────────────────────────────────────

function ReceiptModal({ tx, year, month, onClose }: {
  tx: FinanceTransaction; year: number; month: number; onClose: () => void;
}) {
  useEscapeKey(onClose);
  const upload = useUploadReceipt(year, month);
  const del = useDeleteReceipt(year, month);
  const fileRef = useRef<HTMLInputElement>(null);

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    upload.mutate({ txId: tx.id, file }, { onSuccess: onClose });
  }

  function downloadReceipt() {
    if (!tx.receipt_url) return;
    apiClient.get(tx.receipt_url, { responseType: "blob" }).then((res) => {
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `comprobante-${tx.id.slice(0, 8)}`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  const isPdf = tx.receipt_url?.includes(".pdf");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-800 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-gray-700">
          <div>
            <h3 className="font-semibold text-slate-800 dark:text-white">Comprobante</h3>
            <p className="text-xs text-slate-400 dark:text-gray-500 truncate max-w-[280px]">{tx.description}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X size={18} /></button>
        </div>

        <div className="p-5 space-y-4">
          {tx.receipt_url ? (
            <div className="space-y-3">
              {isPdf ? (
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-gray-600 p-4 bg-slate-50 dark:bg-gray-700">
                  <FileImage size={28} className="text-slate-400 dark:text-gray-500" />
                  <div>
                    <p className="text-sm font-medium text-slate-700 dark:text-gray-300">Documento PDF</p>
                    <p className="text-xs text-slate-400 dark:text-gray-500">Descarga el archivo para abrirlo</p>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-gray-600 bg-slate-50 dark:bg-gray-700">
                  <AuthenticatedImage
                    path={tx.receipt_url}
                    className="w-full max-h-72 object-contain"
                  />
                </div>
              )}
              <div className="flex gap-2">
                <button
                  onClick={downloadReceipt}
                  className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-gray-600 py-2 text-sm text-slate-600 dark:text-gray-400 hover:bg-slate-50 dark:hover:bg-gray-700"
                >
                  <Download size={14} /> Descargar
                </button>
                <button
                  onClick={() => { fileRef.current!.value = ""; fileRef.current?.click(); }}
                  disabled={upload.isPending}
                  className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 py-2 text-sm text-blue-700 hover:bg-blue-100 disabled:opacity-60"
                >
                  <Camera size={14} /> Reemplazar
                </button>
                <button
                  onClick={() => del.mutate(tx.id, { onSuccess: onClose })}
                  disabled={del.isPending}
                  className="flex items-center justify-center rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600 hover:bg-red-100 disabled:opacity-60"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ) : (
            <div
              onClick={() => fileRef.current?.click()}
              className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-slate-200 dark:border-gray-600 p-10 cursor-pointer hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-gray-700/50 transition-colors"
            >
              <Camera size={32} className="text-slate-300 dark:text-gray-600" />
              <div className="text-center">
                <p className="text-sm font-medium text-slate-600 dark:text-gray-400">Subir comprobante</p>
                <p className="text-xs text-slate-400 dark:text-gray-500 mt-0.5">JPEG, PNG, WebP o PDF — máx. 10 MB</p>
              </div>
            </div>
          )}
          {upload.isPending && (
            <p className="text-xs text-center text-blue-600 animate-pulse">Subiendo comprobante…</p>
          )}
        </div>

        <input ref={fileRef} type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="hidden" onChange={handleFile} />
      </div>
    </div>
  );
}

// ─── Expense Category Manager ─────────────────────────────────────────────────

function ExpenseCategoryManager({ onClose }: { onClose: () => void }) {
  useEscapeKey(onClose);
  const { data: cats = [], isLoading } = useExpenseCategories();
  const createCat = useCreateExpenseCategory();
  const updateCat = useUpdateExpenseCategory();
  const deleteCat = useDeleteExpenseCategory();
  const [newLabel, setNewLabel] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState("");

  function handleCreate() {
    const label = newLabel.trim();
    if (!label) return;
    createCat.mutate(label, { onSuccess: () => setNewLabel("") });
  }

  function startEdit(cat: ExpenseCategoryItem) {
    setEditingId(cat.id);
    setEditingLabel(cat.label);
  }

  function saveEdit() {
    if (!editingId || !editingLabel.trim()) return;
    updateCat.mutate({ id: editingId, label: editingLabel.trim() }, { onSuccess: () => setEditingId(null) });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-800 shadow-xl flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-gray-700 px-6 py-4 shrink-0">
          <h2 className="font-semibold text-slate-800 dark:text-white">Categorías de egreso</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-gray-700"><X size={16} /></button>
        </div>

        <div className="overflow-y-auto flex-1 divide-y divide-slate-50 dark:divide-gray-700">
          {isLoading ? (
            <p className="px-6 py-8 text-center text-sm text-slate-400 dark:text-gray-500">Cargando...</p>
          ) : cats.map((cat) => (
            <div key={cat.id} className="flex items-center gap-3 px-5 py-3 group">
              {editingId === cat.id ? (
                <>
                  <input
                    autoFocus
                    value={editingLabel}
                    onChange={(e) => setEditingLabel(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") saveEdit(); if (e.key === "Escape") setEditingId(null); }}
                    className="flex-1 rounded-lg border border-blue-400 dark:border-blue-500 dark:bg-gray-700 dark:text-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button onClick={saveEdit} className="rounded p-1 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20"><Check size={15} /></button>
                  <button onClick={() => setEditingId(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-gray-700"><X size={15} /></button>
                </>
              ) : (
                <>
                  <span className="flex-1 text-sm text-slate-700 dark:text-gray-300">{cat.label}</span>
                  <label
                    className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-gray-400 cursor-pointer select-none"
                    title="Se registra con su monto y fecha, pero no se resta de la utilidad porque ya está incluido en honorarios, costos fijos o materiales de los tratamientos"
                  >
                    <input
                      type="checkbox"
                      checked={!!cat.covered_by_op_costs}
                      onChange={(e) => updateCat.mutate({ id: cat.id, covered_by_op_costs: e.target.checked })}
                      className="rounded border-slate-300 dark:border-gray-600"
                    />
                    Ya cubierta
                  </label>
                  <label
                    className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-gray-400 cursor-pointer select-none"
                    title="Los egresos de esta categoría con un doctor marcado cuentan como pago por tratamientos en la Cuenta del doctor (Reportes)"
                  >
                    <input
                      type="checkbox"
                      checked={!!cat.is_doctor_payment}
                      onChange={(e) => updateCat.mutate({ id: cat.id, is_doctor_payment: e.target.checked })}
                      className="rounded border-slate-300 dark:border-gray-600"
                    />
                    Pago a doctor
                  </label>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => startEdit(cat)} className="rounded p-1.5 text-slate-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:text-blue-500" title="Editar"><Pencil size={13} /></button>
                    <button
                      onClick={() => { if (confirm(`¿Eliminar "${cat.label}"? Las transacciones existentes conservarán la clave.`)) deleteCat.mutate(cat.id); }}
                      className="rounded p-1.5 text-slate-400 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-500" title="Eliminar"
                    ><Trash2 size={13} /></button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>

        <div className="border-t border-slate-100 dark:border-gray-700 px-5 py-4 shrink-0">
          <p className="mb-3 text-[11px] leading-snug text-slate-400 dark:text-gray-500">
            <strong>Pago a doctor</strong>: marca la categoría que usas para pagar tratamientos a un doctor (y elige al doctor en cada egreso); alimenta la Cuenta del doctor en Reportes. <strong>Ya cubierta</strong>: marca las categorías cuyo gasto ya está incluido en honorarios, costos fijos o materiales de los tratamientos (luz, doctor, asistente, limpieza, materiales…). Se siguen registrando con su monto y fecha exactos, pero no se restan otra vez en la utilidad.
          </p>
          <div className="flex gap-2">
            <input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleCreate(); }}
              placeholder="Nueva categoría..."
              className="flex-1 rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={handleCreate}
              disabled={!newLabel.trim() || createCat.isPending}
              className="flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              <Plus size={15} /> Agregar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}


function DeleteModal({ tx, year, month, onClose }: {
  tx: FinanceTransaction; year: number; month: number; onClose: () => void;
}) {
  useEscapeKey(onClose);
  const del = useDeleteTransaction(year, month);

  function handleConfirm() {
    del.mutate(tx.id, {
      onSuccess: () => {
        onClose();
      },
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-gray-800 p-6 shadow-2xl">
        <h3 className="font-semibold text-slate-800 dark:text-white mb-2">Eliminar transacción</h3>
        <p className="text-sm text-slate-500 dark:text-gray-400 mb-4">
          ¿Eliminar <strong>{tx.description}</strong> (C$ {fmt(tx.amount_cordobas)})?
          Esta acción no se puede deshacer.
        </p>
        <div className="flex gap-3">
          <button onClick={onClose}
            className="flex-1 rounded-lg border border-slate-200 dark:border-gray-600 py-2 text-sm font-medium text-slate-600 dark:text-gray-400 hover:bg-slate-50 dark:hover:bg-gray-700">
            Cancelar
          </button>
          <button onClick={handleConfirm} disabled={del.isPending}
            className="flex-1 rounded-lg bg-red-600 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">
            {del.isPending ? "Eliminando…" : "Eliminar"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Exchange Rate Editor ──────────────────────────────────────────────────────

function ExchangeRateEditor({ rate }: { rate: number }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(String(rate));
  const update = useUpdateExchangeRate();

  const save = () => {
    const n = parseFloat(val);
    if (isNaN(n) || n <= 0) { toast.error("Tasa inválida"); return; }
    update.mutate(n, { onSuccess: () => setEditing(false) });
  };

  if (editing) {
    return (
      <span className="flex items-center gap-1">
        <span className="text-xs text-slate-500 dark:text-gray-400">C$</span>
        <input type="number" step="0.01" value={val} onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }}
          className="w-20 rounded border border-slate-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-2 py-0.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
          autoFocus />
        <button onClick={save} className="text-xs text-blue-600 hover:underline">OK</button>
        <button onClick={() => setEditing(false)} className="text-xs text-slate-400 hover:underline">✕</button>
      </span>
    );
  }
  return (
    <button onClick={() => { setVal(String(rate)); setEditing(true); }}
      className="text-xs text-slate-500 dark:text-gray-400 hover:text-blue-600 underline">
      Tasa USD: C${fmt(rate)} — Editar
    </button>
  );
}

// ─── Transactions Table ────────────────────────────────────────────────────────

function TransactionsTab({ year, month }: { year: number; month: number }) {
  const [tab, setTab] = useState<"all" | "ingreso" | "egreso">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showTrash, setShowTrash] = useState(false);
  const { data: txs = [], isLoading } = useTransactions(year, month, tab === "all" ? undefined : tab);
  const { data: deletedTxs = [], isLoading: loadingDeleted } = useDeletedTransactions(year, month);
  const { data: apiTreatments = [] } = useCostTreatments();
  const { data: exchangeRate = 37 } = useExchangeRate();
  const { data: expenseCats = [] } = useExpenseCategories();
  const dynamicCategoryLabels = Object.fromEntries(expenseCats.map((c) => [c.key, c.label]));
  const [toDelete, setToDelete] = useState<FinanceTransaction | null>(null);
  const [receiptTx, setReceiptTx] = useState<FinanceTransaction | null>(null);
  const [editTx, setEditTx] = useState<FinanceTransaction | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmBulk, setConfirmBulk] = useState(false);
  const bulkDelete = useBulkDeleteTransactions(year, month);
  const restore = useRestoreTransaction(year, month);

  // Clear selection when tab changes
  const prevTab = useRef(tab);
  if (prevTab.current !== tab) {
    prevTab.current = tab;
    setSelectedIds(new Set());
  }

  const filteredTxs = useMemo(() => {
    const q = normalizeSearch(searchQuery.trim());
    if (!q) return txs;
    return txs.filter((tx) => {
      return (
        normalizeSearch(tx.patient?.full_name ?? "").includes(q) ||
        normalizeSearch(tx.description ?? "").includes(q) ||
        normalizeSearch(tx.invoice_number ?? "").includes(q) ||
        normalizeSearch(procedureNames(tx, apiTreatments).join(" ")).includes(q) ||
        normalizeSearch(tx.notes ?? "").includes(q) ||
        normalizeSearch(ALL_CATEGORY_LABELS[tx.category] ?? dynamicCategoryLabels[tx.category] ?? tx.category).includes(q)
      );
    });
  }, [txs, searchQuery, dynamicCategoryLabels]);

  const allSelected = filteredTxs.length > 0 && filteredTxs.every((tx) => selectedIds.has(tx.id));
  const someSelected = selectedIds.size > 0;

  function toggleAll() {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredTxs.map((tx) => tx.id)));
    }
  }

  function toggleOne(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function handleBulkDelete() {
    bulkDelete.mutate([...selectedIds], {
      onSuccess: () => {
        setSelectedIds(new Set());
        setConfirmBulk(false);
      },
    });
  }

  return (
    <>
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-slate-200 dark:border-gray-700 overflow-clip">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-gray-700 pr-3">
          <div className="flex">
            {(["all", "ingreso", "egreso"] as const).map((t) => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-5 py-3 text-sm font-medium transition-colors ${
                  tab === t ? "border-b-2 border-blue-600 text-blue-600" : "text-slate-500 dark:text-gray-400 hover:text-slate-700 dark:hover:text-gray-300"
                }`}>
                {t === "all" ? "Todos" : t === "ingreso" ? "Ingresos" : "Egresos"}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 pr-1">
            {someSelected && !showTrash && (
              <>
                <span className="text-xs text-slate-500 dark:text-gray-400">{selectedIds.size} seleccionada{selectedIds.size !== 1 ? "s" : ""}</span>
                <button
                  onClick={() => setConfirmBulk(true)}
                  className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                >
                  <Trash2 size={12} /> Eliminar seleccionadas
                </button>
                <button
                  onClick={() => setSelectedIds(new Set())}
                  className="text-slate-400 hover:text-slate-600"
                  title="Cancelar selección"
                >
                  <X size={14} />
                </button>
              </>
            )}
            <button
              onClick={() => setShowTrash((v) => !v)}
              title={showTrash ? "Ver transacciones activas" : "Ver eliminadas"}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                showTrash
                  ? "border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-700"
                  : "border-slate-200 dark:border-gray-600 text-slate-500 dark:text-gray-400 hover:border-slate-300 dark:hover:border-gray-500"
              }`}
            >
              {showTrash ? <RotateCcw size={12} /> : <Trash2 size={12} />}
              {showTrash ? "Ver activas" : `Papelera${deletedTxs.length > 0 ? ` (${deletedTxs.length})` : ""}`}
            </button>
          </div>
        </div>

        {/* Search bar */}
        <div className="px-4 py-2.5 border-b border-slate-100 dark:border-gray-700 bg-slate-50 dark:bg-gray-800/60">
          <div className="relative max-w-sm">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-gray-500 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por paciente, descripción, factura…"
              className="w-full pl-8 pr-8 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-slate-800 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-gray-300"
              >
                <X size={13} />
              </button>
            )}
          </div>
          {searchQuery.trim() && (
            <p className="mt-1 text-xs text-slate-400 dark:text-gray-500">
              {filteredTxs.length} resultado{filteredTxs.length !== 1 ? "s" : ""} de {txs.length}
            </p>
          )}
        </div>

        {showTrash ? (
          <div>
            {loadingDeleted ? (
              <div className="p-8 text-center text-slate-400 dark:text-gray-500 text-sm">Cargando…</div>
            ) : deletedTxs.length === 0 ? (
              <div className="p-12 text-center text-slate-400 dark:text-gray-500">
                <Trash2 size={36} className="mx-auto mb-3 opacity-30" />
                <p className="font-medium">Papelera vacía</p>
                <p className="text-sm mt-1">No hay transacciones eliminadas este mes.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-gray-700">
                {deletedTxs.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between px-4 py-3 opacity-70 hover:opacity-100 transition-opacity">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${tx.type === "ingreso" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"}`}>
                          {tx.type === "ingreso" ? "Ingreso" : "Egreso"}
                        </span>
                        <span className="text-sm font-medium text-slate-700 dark:text-gray-200 truncate">{tx.description}</span>
                      </div>
                      <p className="text-xs text-slate-400 dark:text-gray-500 mt-0.5">
                        {tx.patient?.full_name && <span>{tx.patient.full_name} · </span>}
                        {new Date(tx.transaction_date).toLocaleDateString("es-NI")} · C${tx.amount_cordobas.toLocaleString()}
                      </p>
                    </div>
                    <button
                      onClick={() => restore.mutate(tx.id)}
                      disabled={restore.isPending}
                      className="ml-3 flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-700 bg-blue-50 dark:bg-blue-900/20 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 disabled:opacity-50 transition-colors shrink-0"
                    >
                      <RotateCcw size={12} />
                      Restaurar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : isLoading ? (
          <div className="p-8 text-center text-slate-400 dark:text-gray-500 text-sm">Cargando transacciones…</div>
        ) : filteredTxs.length === 0 ? (
          <div className="p-12 text-center text-slate-400 dark:text-gray-500">
            {searchQuery.trim() ? (
              <>
                <Search size={40} className="mx-auto mb-3 opacity-30" />
                <p className="font-medium">Sin resultados</p>
                <p className="text-sm mt-1">No hay transacciones que coincidan con &ldquo;{searchQuery}&rdquo;.</p>
              </>
            ) : (
              <>
                <TrendingUp size={40} className="mx-auto mb-3 opacity-30" />
                <p className="font-medium">Sin transacciones este mes</p>
                <p className="text-sm mt-1">Usa los botones de arriba para registrar ingresos o egresos.</p>
              </>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-gray-700 text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">
                  <th className="pl-4 pr-2 py-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                  </th>
                  <th className="px-3 py-3 text-left">Fecha</th>
                  <th className="px-3 py-3 text-left">Tipo</th>
                  <th className="px-3 py-3 text-left">Categoría</th>
                  <th className="px-3 py-3 text-left">Descripción</th>
                  <th className="px-3 py-3 text-left">Paciente</th>
                  <th className="px-3 py-3 text-left">Doctor</th>
                  <th className="px-3 py-3 text-left">Procedimiento</th>
                  <th className="px-3 py-3 text-left">Factura</th>
                  <th className="px-3 py-3 text-right">Monto C$</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap min-w-[115px]">Costo Op.</th>
                  <th className="sticky right-0 bg-white dark:bg-gray-800 px-3 py-3 w-24" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-gray-700">
                {filteredTxs.map((tx, i) => {
                  const isSelected = selectedIds.has(tx.id);
                  return (
                    <tr key={tx.id} className={`transition-colors ${isSelected ? "bg-blue-50 dark:bg-blue-900/20" : i % 2 !== 0 ? "bg-slate-50/40 dark:bg-gray-700/20 hover:bg-slate-50 dark:hover:bg-gray-700" : "hover:bg-slate-50 dark:hover:bg-gray-700"}`}>
                      <td className="pl-4 pr-2 py-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleOne(tx.id)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-slate-600 dark:text-gray-400 text-xs">
                        {fmtDate(tx.transaction_date)}
                      </td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                          tx.type === "ingreso" ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400" : "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400"
                        }`}>
                          {tx.type === "ingreso" ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                          {tx.type === "ingreso" ? "Ingreso" : "Egreso"}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-slate-600 dark:text-gray-400 text-xs">{ALL_CATEGORY_LABELS[tx.category] ?? dynamicCategoryLabels[tx.category] ?? tx.category}</td>
                      <td className="px-3 py-3 text-slate-800 dark:text-gray-200 text-xs w-[130px] max-w-[130px] truncate">{tx.description}</td>
                      <td className="px-3 py-3 text-xs">
                        {tx.patient ? (
                          <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-medium">
                            <User size={10} />
                            {tx.patient.full_name}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-gray-500">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs">
                        {tx.doctor ? (
                          <span className="text-violet-700 dark:text-violet-400 font-medium">{tx.doctor.full_name}</span>
                        ) : (
                          <span className="text-slate-400 dark:text-gray-500">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-slate-500 dark:text-gray-400 text-xs"><ProcedureCell names={procedureNames(tx, apiTreatments)} /></td>
                      <td className="px-3 py-3 text-slate-500 dark:text-gray-400 text-xs">{tx.invoice_number ?? "—"}</td>
                      <td className={`px-3 py-3 text-right font-mono text-sm font-semibold ${
                        tx.type === "ingreso" ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400"
                      }`}>
                        C${fmt(tx.amount_cordobas)}
                        {tx.original_currency === "USD" && tx.original_amount != null && (
                          <div className="text-[10px] font-normal text-slate-400 dark:text-gray-500 whitespace-nowrap">
                            US${fmt(tx.original_amount)}{tx.exchange_rate_used ? ` × ${fmt(tx.exchange_rate_used)}` : ""}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-xs text-amber-700 dark:text-amber-400 whitespace-nowrap min-w-[115px]">
                        {tx.operational_cost_snapshot ? `C$${fmt(tx.operational_cost_snapshot)}` : "—"}
                      </td>
                      <td className={`sticky right-0 px-3 py-3 shadow-[-6px_0_6px_-6px_rgba(0,0,0,0.12)] ${isSelected ? "bg-blue-50 dark:bg-blue-900/20" : i % 2 !== 0 ? "bg-slate-50/40 dark:bg-gray-700/20" : "bg-white dark:bg-gray-800"}`}>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setReceiptTx(tx)}
                            title={tx.receipt_url ? "Ver comprobante" : "Subir comprobante"}
                            className={`rounded-lg p-1 transition-colors ${
                              tx.receipt_url
                                ? "text-green-600 bg-green-50 hover:bg-green-100 dark:text-green-400 dark:bg-green-900/30 dark:hover:bg-green-900/50"
                                : "text-slate-300 hover:text-blue-500 hover:bg-blue-50 dark:text-gray-600 dark:hover:text-blue-400 dark:hover:bg-blue-900/30"
                            }`}
                          >
                            <Camera size={14} />
                          </button>
                          <button onClick={() => setEditTx(tx)}
                            className="text-slate-300 hover:text-blue-500 transition-colors" title="Editar">
                            <Pencil size={14} />
                          </button>
                          <button onClick={() => setToDelete(tx)}
                            className="text-slate-300 hover:text-red-500 transition-colors" title="Eliminar">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bulk delete confirmation */}
      {confirmBulk && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-gray-800 p-6 shadow-2xl">
            <h3 className="font-semibold text-slate-800 dark:text-white mb-2">Eliminar {selectedIds.size} transacción{selectedIds.size !== 1 ? "es" : ""}</h3>
            <p className="text-sm text-slate-500 dark:text-gray-400 mb-4">
              Esta acción no se puede deshacer. ¿Confirmas que deseas eliminar las {selectedIds.size} transacciones seleccionadas?
            </p>
            <div className="flex gap-3">
              <button onClick={() => setConfirmBulk(false)}
                className="flex-1 rounded-lg border border-slate-200 dark:border-gray-600 py-2 text-sm font-medium text-slate-600 dark:text-gray-400 hover:bg-slate-50 dark:hover:bg-gray-700">
                Cancelar
              </button>
              <button onClick={handleBulkDelete} disabled={bulkDelete.isPending}
                className="flex-1 rounded-lg bg-red-600 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">
                {bulkDelete.isPending ? "Eliminando…" : "Eliminar todas"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toDelete && (
        <DeleteModal tx={toDelete} year={year} month={month} onClose={() => setToDelete(null)} />
      )}
      {receiptTx && (
        <ReceiptModal tx={receiptTx} year={year} month={month} onClose={() => setReceiptTx(null)} />
      )}
      {editTx && (
        <TransactionModal
          type={editTx.type}
          year={year}
          month={month}
          exchangeRate={exchangeRate}
          editTx={editTx}
          onClose={() => setEditTx(null)}
        />
      )}
    </>
  );
}

// ─── Patient Transactions Modal ────────────────────────────────────────────────

function PatientTransactionsModal({ patientId, patientName, onClose }: {
  patientId: string; patientName: string; onClose: () => void;
}) {
  useEscapeKey(onClose);
  const { data: txs = [], isLoading } = usePatientTransactions(patientId);
  const { data: apiTreatments = [] } = useCostTreatments();

  const totalIngresos = txs.filter(t => t.type === "ingreso").reduce((s, t) => s + t.amount_cordobas, 0);
  const totalEgresos = txs.filter(t => t.type === "egreso").reduce((s, t) => s + t.amount_cordobas, 0);
  const countIngresos = txs.filter(t => t.type === "ingreso").length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-gray-800 shadow-2xl flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
              <User size={16} className="text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 dark:text-white">{patientName}</h3>
              <p className="text-xs text-slate-400 dark:text-gray-500">Historial de transacciones</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X size={18} /></button>
        </div>

        {/* Summary strip */}
        <div className="grid grid-cols-3 divide-x divide-slate-100 dark:divide-gray-700 border-b border-slate-100 dark:border-gray-700 shrink-0">
          <div className="px-5 py-3 text-center">
            <p className="text-xs text-slate-400 dark:text-gray-500 mb-0.5">Total ingresos</p>
            <p className="text-base font-bold text-green-700 dark:text-green-400">C$ {fmt(totalIngresos)}</p>
          </div>
          <div className="px-5 py-3 text-center">
            <p className="text-xs text-slate-400 dark:text-gray-500 mb-0.5">Pagos realizados</p>
            <p className="text-base font-bold text-slate-700 dark:text-gray-300">{countIngresos}</p>
          </div>
          <div className="px-5 py-3 text-center">
            <p className="text-xs text-slate-400 dark:text-gray-500 mb-0.5">Total egresos</p>
            <p className="text-base font-bold text-red-600 dark:text-red-400">C$ {fmt(totalEgresos)}</p>
          </div>
        </div>

        {/* Transaction list */}
        <div className="overflow-y-auto flex-1">
          {isLoading ? (
            <div className="p-8 text-center text-slate-400 dark:text-gray-500 text-sm">Cargando…</div>
          ) : txs.length === 0 ? (
            <div className="p-12 text-center text-slate-400 dark:text-gray-500">
              <p className="text-sm">Sin transacciones registradas para este paciente.</p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white dark:bg-gray-800 border-b border-slate-100 dark:border-gray-700">
                <tr className="text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">
                  <th className="px-5 py-2.5 text-left">Fecha</th>
                  <th className="px-5 py-2.5 text-left">Categoría</th>
                  <th className="px-5 py-2.5 text-left">Descripción</th>
                  <th className="px-5 py-2.5 text-left">Procedimiento</th>
                  <th className="px-5 py-2.5 text-right">Monto C$</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-gray-700">
                {txs.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-gray-700">
                    <td className="px-5 py-3 text-xs text-slate-500 dark:text-gray-400 whitespace-nowrap">
                      {fmtDate(tx.transaction_date)}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600 dark:text-gray-400">
                      {ALL_CATEGORY_LABELS[tx.category] ?? tx.category}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-800 dark:text-gray-200 max-w-[200px] truncate">
                      {tx.description}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500 dark:text-gray-400">
                      <ProcedureCell names={procedureNames(tx, apiTreatments)} />
                    </td>
                    <td className={`px-5 py-3 text-right font-mono text-sm font-semibold ${
                      tx.type === "ingreso" ? "text-green-700 dark:text-green-400" : "text-red-600 dark:text-red-400"
                    }`}>
                      {tx.type === "egreso" ? "-" : ""}C${fmt(tx.amount_cordobas)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── By Patient Tab ────────────────────────────────────────────────────────────

function ByPatientTab({ year, month }: { year: number; month: number }) {
  const [scope, setScope] = useState<"month" | "year" | "all">("month");
  const [selected, setSelected] = useState<{ id: string; name: string } | null>(null);
  const { data = [], isLoading } = useIncomeByPatient(
    scope === "all" ? undefined : year,
    scope === "month" ? month : undefined,
  );

  const max = data[0]?.total ?? 1;

  return (
    <>
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-slate-200 dark:border-gray-700 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100 dark:border-gray-700">
          <h3 className="text-sm font-semibold text-slate-700 dark:text-gray-300">Ingresos por paciente</h3>
          <div className="flex gap-1">
            {(["month", "year", "all"] as const).map((s) => (
              <button key={s} onClick={() => setScope(s)}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                  scope === s ? "bg-blue-600 text-white" : "text-slate-500 dark:text-gray-400 hover:bg-slate-100 dark:hover:bg-gray-700"
                }`}>
                {s === "month" ? "Este mes" : s === "year" ? `Año ${year}` : "Todo"}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-slate-400 dark:text-gray-500 text-sm">Cargando…</div>
        ) : data.length === 0 ? (
          <div className="p-12 text-center text-slate-400 dark:text-gray-500">
            <User size={36} className="mx-auto mb-2 opacity-30" />
            <p className="text-sm font-medium">Sin ingresos vinculados a pacientes</p>
            <p className="text-xs mt-1">
              {scope === "month" ? "en este mes" : scope === "year" ? `en el año ${year}` : "aún"}
            </p>
            <p className="text-xs text-slate-300 dark:text-gray-600 mt-3">
              Al registrar un ingreso, selecciona un paciente para verlo aquí.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-50 dark:divide-gray-700">
            {data.map((row, i) => (
              <button
                key={row.patient_id}
                onClick={() => setSelected({ id: row.patient_id, name: row.patient_name })}
                className="w-full flex items-center gap-4 px-5 py-3.5 hover:bg-blue-50 dark:hover:bg-gray-700 transition-colors text-left"
              >
                <span className={`w-6 text-center text-sm font-bold shrink-0 ${
                  i === 0 ? "text-yellow-500" : i === 1 ? "text-slate-400 dark:text-gray-400" : i === 2 ? "text-amber-700 dark:text-amber-500" : "text-slate-300 dark:text-gray-600"
                }`}>
                  {i + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-sm font-medium text-slate-800 dark:text-gray-200 truncate">{row.patient_name}</span>
                    <span className="text-sm font-bold text-green-700 dark:text-green-400 ml-4 shrink-0">C$ {fmt(row.total)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-gray-700 overflow-hidden">
                    <div className="h-full rounded-full bg-green-400 transition-all"
                      style={{ width: `${(row.total / max) * 100}%` }} />
                  </div>
                </div>
                <span className="text-xs text-slate-400 dark:text-gray-500 shrink-0 w-16 text-right">
                  {row.count} {row.count === 1 ? "pago" : "pagos"}
                </span>
                <ChevronRight size={14} className="text-slate-300 dark:text-gray-600 shrink-0" />
              </button>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <PatientTransactionsModal
          patientId={selected.id}
          patientName={selected.name}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}

// ─── Honorarios Tab ───────────────────────────────────────────────────────────

function HonorariosTab({ year, month }: { year: number; month: number }) {
  const { data, isLoading } = useHonorarios(year, month);
  const [view, setView] = useState<"doctor" | "procedure">("doctor");

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-12 rounded-xl bg-slate-100 dark:bg-gray-700 animate-pulse" />
        ))}
      </div>
    );
  }

  if (!data || data.by_procedure.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-10 text-center">
        <p className="text-slate-500 dark:text-gray-400 text-sm">
          No hay honorarios registrados para este mes.
        </p>
        <p className="text-slate-400 dark:text-gray-500 text-xs mt-1">
          Los honorarios se calculan desde los procedimientos con costo en el módulo de Costos.
        </p>
      </div>
    );
  }

  const maxProc = data.by_procedure[0]?.total_honorarios ?? 1;
  const maxDoc = data.by_doctor[0]?.total_honorarios ?? 1;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex gap-1 bg-slate-100 dark:bg-gray-700 rounded-xl p-1 w-fit">
          <button onClick={() => setView("doctor")}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
              view === "doctor" ? "bg-white dark:bg-gray-800 text-slate-800 dark:text-white shadow-sm" : "text-slate-500 dark:text-gray-400 hover:text-slate-700 dark:hover:text-gray-300"
            }`}>
            Por doctor
          </button>
          <button onClick={() => setView("procedure")}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
              view === "procedure" ? "bg-white dark:bg-gray-800 text-slate-800 dark:text-white shadow-sm" : "text-slate-500 dark:text-gray-400 hover:text-slate-700 dark:hover:text-gray-300"
            }`}>
            Por procedimiento
          </button>
        </div>
        <span className="text-sm font-semibold text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-900/30 border border-purple-200 dark:border-purple-800 px-3 py-1 rounded-full">
          Total mes: C$ {fmt(data.total_honorarios)}
        </span>
      </div>

      {view === "doctor" ? (
        <div className="space-y-4">
          {data.by_doctor.map((doc: HonorariosDoctor) => (
            <div key={doc.doctor_id ?? "__sin_doctor__"} className="rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
              <div className="px-5 py-3 bg-purple-50 dark:bg-purple-900/20 border-b border-purple-100 dark:border-purple-800/40 flex items-center justify-between">
                <span className="font-semibold text-slate-800 dark:text-gray-200 text-sm">{doc.doctor_name}</span>
                <div className="flex items-center gap-3">
                  <div className="flex-1 w-32 h-2 bg-purple-100 dark:bg-purple-800/40 rounded-full overflow-hidden">
                    <div className="h-full bg-purple-500 dark:bg-purple-400 rounded-full"
                      style={{ width: `${(doc.total_honorarios / maxDoc) * 100}%` }} />
                  </div>
                  <span className="text-sm font-bold text-purple-700 dark:text-purple-400 whitespace-nowrap">
                    C$ {fmt(doc.total_honorarios)}
                  </span>
                </div>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-gray-700 text-xs text-slate-500 dark:text-gray-400">
                    <th className="px-5 py-2 text-left font-medium">Procedimiento</th>
                    <th className="px-4 py-2 text-right font-medium">Honorario/u.</th>
                    <th className="px-4 py-2 text-right font-medium">Cant.</th>
                    <th className="px-5 py-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {doc.procedures.map((p, i) => (
                    <tr key={i} className="border-b border-slate-50 dark:border-gray-700/50 hover:bg-slate-50 dark:hover:bg-gray-700/30">
                      <td className="px-5 py-2.5 text-slate-700 dark:text-gray-300">{p.procedure_name}</td>
                      <td className="px-4 py-2.5 text-right text-slate-500 dark:text-gray-400">C$ {fmt(p.fee_per_unit)}</td>
                      <td className="px-4 py-2.5 text-right text-slate-500 dark:text-gray-400">{p.quantity}</td>
                      <td className="px-5 py-2.5 text-right font-semibold text-purple-700 dark:text-purple-400">C$ {fmt(p.total_honorarios)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 dark:border-gray-700 text-xs text-slate-500 dark:text-gray-400">
                <th className="px-5 py-2.5 text-left font-medium">Procedimiento</th>
                <th className="px-4 py-2.5 text-right font-medium">Honorario / unidad</th>
                <th className="px-4 py-2.5 text-right font-medium">Cantidad</th>
                <th className="px-5 py-2.5 text-right font-medium">Total honorarios</th>
                <th className="px-5 py-2.5 text-right font-medium w-40">Distribución</th>
              </tr>
            </thead>
            <tbody>
              {data.by_procedure.map((row: HonorariosProcedure) => (
                <tr key={row.procedure_id} className="border-b border-slate-50 dark:border-gray-700/50 hover:bg-slate-50 dark:hover:bg-gray-700/30">
                  <td className="px-5 py-3 font-medium text-slate-800 dark:text-gray-200">{row.procedure_name}</td>
                  <td className="px-4 py-3 text-right text-slate-600 dark:text-gray-400">C$ {fmt(row.fee_per_unit)}</td>
                  <td className="px-4 py-3 text-right text-slate-600 dark:text-gray-400">{row.quantity}</td>
                  <td className="px-5 py-3 text-right font-semibold text-purple-700 dark:text-purple-400">C$ {fmt(row.total_honorarios)}</td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-slate-100 dark:bg-gray-700 rounded-full overflow-hidden">
                        <div className="h-full bg-purple-500 dark:bg-purple-400 rounded-full"
                          style={{ width: `${(row.total_honorarios / maxProc) * 100}%` }} />
                      </div>
                      <span className="text-xs text-slate-400 dark:text-gray-500 w-8 text-right">
                        {Math.round((row.total_honorarios / data.total_honorarios) * 100)}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-purple-50 dark:bg-purple-900/20">
                <td colSpan={3} className="px-5 py-3 text-sm font-bold text-slate-700 dark:text-gray-300">Total</td>
                <td className="px-5 py-3 text-right text-base font-bold text-purple-700 dark:text-purple-400">
                  C$ {fmt(data.total_honorarios)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Ganancias Tab ────────────────────────────────────────────────────────────

function GananciasTab({ year, month }: { year: number; month: number }) {
  const { data, isLoading } = useGananciaBreakdown(year, month);
  const [view, setView] = useState<"doctor" | "procedure">("doctor");

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-12 rounded-xl bg-slate-100 dark:bg-gray-700 animate-pulse" />
        ))}
      </div>
    );
  }

  if (!data || data.by_procedure.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-10 text-center text-sm text-slate-400 dark:text-gray-500">
        No hay ingresos con costo operativo registrado este mes.
      </div>
    );
  }

  const maxProc = data.by_procedure[0]?.ganancia ?? 1;
  const maxDoc = data.by_doctor[0]?.total_ganancia ?? 1;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/20 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed space-y-1.5">
        <p><strong>¿De dónde sale la ganancia?</strong> Al guardar una transacción, el costo operativo almacenado ya incluye el margen clínico. Ejemplo:</p>
        <p className="pl-2 border-l-2 border-emerald-300 dark:border-emerald-600 space-y-0.5">
          <span className="block">Materiales <strong>C$200</strong> + Honorarios <strong>C$150</strong> + Costos fijos <strong>C$150</strong> = Subtotal <strong>C$500</strong></span>
          <span className="block">Subtotal <strong>C$500</strong> × 1.15 = Costo operativo guardado <strong>C$575</strong></span>
        </p>
        <p>Para extraer la ganancia del snapshot se usa{" "}
          <code className="bg-emerald-100 dark:bg-emerald-800/50 px-1 rounded">snapshot × margen / (1 + margen)</code>
          {" "}→ C$575 × 0.15 / 1.15 = <strong>C$75</strong> — así se recupera el 15% exacto del subtotal, sin contarlo dos veces.
        </p>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex gap-1 bg-slate-100 dark:bg-gray-700 rounded-xl p-1 w-fit">
          <button onClick={() => setView("doctor")}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
              view === "doctor" ? "bg-white dark:bg-gray-800 text-slate-800 dark:text-white shadow-sm" : "text-slate-500 dark:text-gray-400 hover:text-slate-700 dark:hover:text-gray-300"
            }`}>
            Por doctor
          </button>
          <button onClick={() => setView("procedure")}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
              view === "procedure" ? "bg-white dark:bg-gray-800 text-slate-800 dark:text-white shadow-sm" : "text-slate-500 dark:text-gray-400 hover:text-slate-700 dark:hover:text-gray-300"
            }`}>
            Por procedimiento
          </button>
        </div>
        <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 px-3 py-1 rounded-full">
          Total mes: C$ {fmt(data.total_ganancia)}
        </span>
      </div>

      {view === "doctor" ? (
        <div className="space-y-4">
          {data.by_doctor.map((doc: GananciaByDoctor) => (
            <div key={doc.doctor_id ?? "__sin_doctor__"} className="rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
              <div className="px-5 py-3 bg-emerald-50 dark:bg-emerald-900/20 border-b border-emerald-100 dark:border-emerald-800/40 flex items-center justify-between">
                <span className="font-semibold text-slate-800 dark:text-gray-200 text-sm">{doc.doctor_name}</span>
                <div className="flex items-center gap-3">
                  <div className="flex-1 w-32 h-2 bg-emerald-100 dark:bg-emerald-800/40 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 dark:bg-emerald-400 rounded-full"
                      style={{ width: `${(doc.total_ganancia / maxDoc) * 100}%` }} />
                  </div>
                  <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                    C$ {fmt(doc.total_ganancia)}
                  </span>
                </div>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-gray-700 text-xs text-slate-500 dark:text-gray-400">
                    <th className="px-5 py-2 text-left font-medium">Procedimiento</th>
                    <th className="px-4 py-2 text-right font-medium">Cant.</th>
                    <th className="px-5 py-2 text-right font-medium">Ganancia</th>
                  </tr>
                </thead>
                <tbody>
                  {doc.procedures.map((p, i) => (
                    <tr key={i} className="border-b border-slate-50 dark:border-gray-700/50 hover:bg-slate-50 dark:hover:bg-gray-700/30">
                      <td className="px-5 py-2.5 text-slate-700 dark:text-gray-300">{p.procedure_name}</td>
                      <td className="px-4 py-2.5 text-right text-slate-500 dark:text-gray-400">{p.count}</td>
                      <td className="px-5 py-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-400">C$ {fmt(p.ganancia)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 dark:border-gray-700 text-xs text-slate-500 dark:text-gray-400">
                <th className="px-5 py-2.5 text-left font-medium">Procedimiento</th>
                <th className="px-4 py-2.5 text-right font-medium">Cantidad</th>
                <th className="px-4 py-2.5 text-right font-medium">Ingreso total</th>
                <th className="px-4 py-2.5 text-right font-medium">Costo op.</th>
                <th className="px-4 py-2.5 text-right font-medium">Margen</th>
                <th className="px-5 py-2.5 text-right font-medium">Ganancia</th>
                <th className="px-5 py-2.5 text-right font-medium w-40">Distribución</th>
              </tr>
            </thead>
            <tbody>
              {data.by_procedure.map((row: GananciaByProcedure) => (
                <tr key={row.procedure_id ?? "__none__"} className="border-b border-slate-50 dark:border-gray-700/50 hover:bg-slate-50 dark:hover:bg-gray-700/30">
                  <td className="px-5 py-3 font-medium text-slate-800 dark:text-gray-200">{row.procedure_name}</td>
                  <td className="px-4 py-3 text-right text-slate-600 dark:text-gray-400">{row.count}</td>
                  <td className="px-4 py-3 text-right text-slate-600 dark:text-gray-400 whitespace-nowrap">C$ {fmt(row.total_ingreso)}</td>
                  <td className="px-4 py-3 text-right text-amber-700 dark:text-amber-400 whitespace-nowrap">C$ {fmt(row.total_op_cost)}</td>
                  <td className="px-4 py-3 text-right text-slate-500 dark:text-gray-500">{Math.round(row.margin_pct * 100)}%</td>
                  <td className="px-5 py-3 text-right font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">C$ {fmt(row.ganancia)}</td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-slate-100 dark:bg-gray-700 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500 dark:bg-emerald-400 rounded-full"
                          style={{ width: `${(row.ganancia / maxProc) * 100}%` }} />
                      </div>
                      <span className="text-xs text-slate-400 dark:text-gray-500 w-8 text-right">
                        {Math.round((row.ganancia / data.total_ganancia) * 100)}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-emerald-50 dark:bg-emerald-900/20">
                <td colSpan={5} className="px-5 py-3 text-sm font-bold text-slate-700 dark:text-gray-300">Total</td>
                <td className="px-5 py-3 text-right text-base font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                  C$ {fmt(data.total_ganancia)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function FinancesPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [mainTab, setMainTab] = useState<"transactions" | "patients" | "honorarios" | "ganancias">("transactions");
  const [modal, setModal] = useState<"ingreso" | "egreso" | null>(null);
  const [showCatManager, setShowCatManager] = useState(false);
  const [showSummary, setShowSummary] = useState(true);

  // Recordar si el resumen estaba oculto (se guarda en este navegador)
  useEffect(() => {
    try {
      if (localStorage.getItem("smileos-finances-hide-summary") === "1") setShowSummary(false);
    } catch {}
  }, []);

  function toggleSummary() {
    const next = !showSummary;
    setShowSummary(next);
    try {
      localStorage.setItem("smileos-finances-hide-summary", next ? "0" : "1");
    } catch {}
  }
  const { data: summary, isLoading: loadingSummary } = useFinanceSummary(year, month);
  const { data: honorariosData } = useHonorarios(year, month);
  const { data: egresoTxs = [] } = useTransactions(year, month, "egreso");
  const { data: catsForSummary = [] } = useExpenseCategories();
  const egresoBreakdown = (() => {
    const meta = new Map(catsForSummary.map((c) => [c.key, c]));
    const acc = new Map<string, { key: string; label: string; total: number; covered: boolean }>();
    for (const t of egresoTxs) {
      const m = meta.get(t.category);
      const row = acc.get(t.category) ?? { key: t.category, label: m?.label ?? String(t.category), total: 0, covered: !!m?.covered_by_op_costs };
      row.total += Number(t.amount_cordobas) || 0;
      acc.set(t.category, row);
    }
    return Array.from(acc.values());
  })();
  const { data: exchangeRate = 37 } = useExchangeRate();

  const prevMonth = useCallback(() => {
    if (month === 1) { setYear(y => y - 1); setMonth(12); }
    else setMonth(m => m - 1);
  }, [month]);

  const nextMonth = useCallback(() => {
    if (month === 12) { setYear(y => y + 1); setMonth(1); }
    else setMonth(m => m + 1);
  }, [month]);

  return (
    <div className="p-4 sm:p-6 space-y-5 sm:space-y-6 max-w-7xl mx-auto">
      {/* ── Barra sticky ── */}
      <div className="sticky top-0 z-20 -mx-6 px-6 -mt-6 pt-4 pb-4 bg-slate-50/95 dark:bg-gray-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-gray-800">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-slate-800 dark:text-white">Finanzas</h1>
              <button
                onClick={toggleSummary}
                title={showSummary ? "Ocultar resumen financiero" : "Mostrar resumen financiero"}
                className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 text-sm font-medium text-slate-500 dark:text-gray-400 hover:bg-slate-100 dark:hover:bg-gray-700"
              >
                {showSummary ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <ExchangeRateEditor rate={exchangeRate} />
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2 bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-xl px-3 py-2">
              <button onClick={prevMonth} className="text-slate-400 dark:text-gray-500 hover:text-slate-700 dark:hover:text-gray-300"><ChevronLeft size={16} /></button>
              <span className="text-sm font-semibold text-slate-700 dark:text-gray-300 w-36 text-center">
                {MONTHS_ES[month]} {year}
              </span>
              <button onClick={nextMonth} className="text-slate-400 dark:text-gray-500 hover:text-slate-700 dark:hover:text-gray-300"><ChevronRight size={16} /></button>
            </div>
            <button onClick={() => setModal("ingreso")}
              className="flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700">
              <Plus size={16} /> Ingreso
            </button>
            <div className="flex items-center gap-1">
              <button onClick={() => setModal("egreso")}
                className="flex items-center gap-2 rounded-l-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">
                <Plus size={16} /> Egreso
              </button>
              <button onClick={() => setShowCatManager(true)} title="Gestionar categorías de egreso"
                className="flex items-center rounded-r-xl border-l border-red-700 bg-red-600 px-2 py-2 text-white hover:bg-red-700">
                <Settings2 size={15} />
              </button>
            </div>
            <button
              onClick={() => {
                window.open(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}/api/v1/finances/export/excel?year=${year}&month=${month}`, "_blank");
              }}
              className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-800 px-4 py-2 text-sm font-medium text-slate-600 dark:text-gray-400 hover:bg-slate-50 dark:hover:bg-gray-700">
              <Download size={16} /> Excel
            </button>
          </div>
        </div>
      </div>

      {/* ── Cuadros de resumen ── */}
      {loadingSummary ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => <div key={i} className="h-20 rounded-xl bg-slate-100 dark:bg-gray-700 animate-pulse" />)}
        </div>
      ) : summary && showSummary ? (
        <FinanceSummaryPanel
          ingresos={summary.ingresos_brutos}
          egresos={summary.egresos}
          egresosCubiertos={summary.egresos_cubiertos ?? 0}
          costosOp={summary.costos_operativos}
          countIngresos={summary.count_ingresos}
          countEgresos={summary.count_egresos}
          breakdown={egresoBreakdown}
          extras={
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SummaryCard label="Ganancia Clínica (15%)" value={summary.ganancia_clinica ?? 0}
                color="bg-emerald-50 border-emerald-200 dark:bg-emerald-900/40 dark:border-emerald-700" sub="Margen sobre costos operativos" />
              <SummaryCard label="Honorarios Dr." value={honorariosData?.total_honorarios ?? 0}
                color="bg-purple-50 border-purple-200 dark:bg-purple-900/40 dark:border-purple-700" sub="De tratamientos facturados" />
            </div>
          }
        />
      ) : null}

      <div className="flex gap-1 bg-slate-100 dark:bg-gray-700 rounded-xl p-1 w-fit">
        <button onClick={() => setMainTab("transactions")}
          className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
            mainTab === "transactions" ? "bg-white dark:bg-gray-800 text-slate-800 dark:text-white shadow-sm" : "text-slate-500 dark:text-gray-400 hover:text-slate-700 dark:hover:text-gray-300"
          }`}>
          Transacciones
        </button>
        <button onClick={() => setMainTab("patients")}
          className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
            mainTab === "patients" ? "bg-white dark:bg-gray-800 text-slate-800 dark:text-white shadow-sm" : "text-slate-500 dark:text-gray-400 hover:text-slate-700 dark:hover:text-gray-300"
          }`}>
          Por paciente
        </button>
        <button onClick={() => setMainTab("honorarios")}
          className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
            mainTab === "honorarios" ? "bg-white dark:bg-gray-800 text-slate-800 dark:text-white shadow-sm" : "text-slate-500 dark:text-gray-400 hover:text-slate-700 dark:hover:text-gray-300"
          }`}>
          Honorarios Dr.
        </button>
        <button onClick={() => setMainTab("ganancias")}
          className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
            mainTab === "ganancias" ? "bg-white dark:bg-gray-800 text-slate-800 dark:text-white shadow-sm" : "text-slate-500 dark:text-gray-400 hover:text-slate-700 dark:hover:text-gray-300"
          }`}>
          Ganancias
        </button>
      </div>

      {mainTab === "transactions" ? (
        <TransactionsTab year={year} month={month} />
      ) : mainTab === "patients" ? (
        <ByPatientTab year={year} month={month} />
      ) : mainTab === "honorarios" ? (
        <HonorariosTab year={year} month={month} />
      ) : (
        <GananciasTab year={year} month={month} />
      )}

      {modal && (
        <TransactionModal
          type={modal}
          year={year}
          month={month}
          exchangeRate={exchangeRate}
          onClose={() => setModal(null)}
        />
      )}
      {showCatManager && <ExpenseCategoryManager onClose={() => setShowCatManager(false)} />}
    </div>
  );
}
