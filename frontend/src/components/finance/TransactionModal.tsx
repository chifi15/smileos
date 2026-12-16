"use client";

import FinanceSummaryPanel from "@/components/finance/FinanceSummaryPanel";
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


function toDisplay(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

function toISO(display: string): string {
  const match = display.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return "";
  const [, d, m, y] = match;
  return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

function DateInput({ value, onChange, className }: { value: string; onChange: (iso: string) => void; className?: string }) {
  const [raw, setRaw] = useState(() => toDisplay(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setRaw(toDisplay(value));
  }, [value]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const v = e.target.value;
    setRaw(v);
    const iso = toISO(v);
    if (iso) onChange(iso);
  }

  return (
    <input
      type="text"
      value={raw}
      onChange={handleChange}
      onFocus={() => { focused.current = true; }}
      onBlur={() => { focused.current = false; setRaw(toDisplay(value)); }}
      placeholder="DD/MM/AAAA"
      maxLength={10}
      className={className}
    />
  );
}

function fmt(n: number) {
  return new Intl.NumberFormat("es-NI", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
}


// ─── Summary Card ─────────────────────────────────────────────────────────────

function feeQtyOf(feeMult: string, qty: number): number {
  const n = parseFloat(feeMult.replace(",", "."));
  return !isNaN(n) && n > 0 ? n : qty;
}

export interface PatientRef { id: string; name: string }

function PatientSelect({
  value,
  onChange,
}: {
  value: PatientRef | null;
  onChange: (v: PatientRef | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { data: results = [], isFetching } = usePatientSearch(query);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  function select(p: { id: string; full_name: string }) {
    onChange({ id: p.id, name: p.full_name });
    setQuery("");
    setOpen(false);
  }

  function clear() {
    onChange(null);
    setQuery("");
    setOpen(false);
  }

  if (value) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-gray-600 bg-slate-50 dark:bg-gray-700 px-3 py-2">
        <span className="text-sm text-slate-800 dark:text-white">{value.name}</span>
        <button type="button" onClick={clear} className="ml-2 text-slate-400 hover:text-red-500">
          <X size={14} />
        </button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <input
        type="text"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
        placeholder="Buscar paciente por nombre…"
        className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      {open && query.trim().length >= 2 && (
        <div className="absolute z-50 mt-1 w-full rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-800 shadow-lg max-h-52 overflow-y-auto">
          {isFetching ? (
            <p className="px-3 py-2 text-xs text-slate-400 dark:text-gray-500">Buscando…</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-2 text-xs text-slate-400 dark:text-gray-500">Sin resultados</p>
          ) : (
            results.map((p) => (
              <button
                key={p.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => select(p)}
                className="flex w-full flex-col items-start px-3 py-2 text-left hover:bg-blue-50 dark:hover:bg-gray-700 transition-colors"
              >
                <span className="text-sm font-medium text-slate-800 dark:text-white">{p.full_name}</span>
                {p.phone && <span className="text-xs text-slate-400 dark:text-gray-500">{p.phone}</span>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}


// ─── Transaction Form Modal ────────────────────────────────────────────────────

interface FormState {
  category: FinanceCategory;
  description: string;
  original_amount: string;
  original_currency: "NIO" | "USD";
  exchange_rate: string; // tasa C$/USD de esta transacción; "" = tasa actual
  patient: PatientRef | null;
  cost_treatment_id: string;
  appointment_id: string;
  quantity: string;
  sessions: string;
  fee_mult: string; // multiplicador de honorarios y costos fijos; "" = igual a la cantidad
  n_piezas: string;
  doctor_id: string;
  invoice_number: string;
  transaction_date: string;
  notes: string;
  receiptFile: File | null;
}

const _now = new Date();
const today = `${_now.getFullYear()}-${String(_now.getMonth() + 1).padStart(2, "0")}-${String(_now.getDate()).padStart(2, "0")}`;

function emptyForm(type: FinanceType): FormState {
  return {
    category: type === "ingreso" ? "pago_tratamiento" : "laboratorio",
    description: "",
    original_amount: "",
    original_currency: "NIO",
    exchange_rate: "",
    patient: null,
    cost_treatment_id: "",
    appointment_id: "",
    quantity: "1",
    sessions: "1",
    fee_mult: "",
    n_piezas: "1",
    doctor_id: "",
    invoice_number: "",
    transaction_date: today,
    notes: "",
    receiptFile: null,
  };
}

function formFromTx(tx: FinanceTransaction): FormState {
  return {
    category: tx.category,
    description: tx.description,
    original_amount: String(tx.original_amount ?? tx.amount_cordobas),
    original_currency: (tx.original_currency as "NIO" | "USD") ?? "NIO",
    exchange_rate: tx.exchange_rate_used ? String(tx.exchange_rate_used) : "",
    patient: tx.patient ? { id: tx.patient.id, name: tx.patient.full_name } : null,
    cost_treatment_id: tx.cost_treatment_id ?? "",
    appointment_id: tx.cost_appointment_id ?? "",
    quantity: String(tx.procedure_quantity ?? 1),
    sessions: "1",
    fee_mult: tx.fee_multiplier ? String(tx.fee_multiplier) : (tx.scale_fees_by_quantity ?? true) ? "" : "1",
    n_piezas: "1",
    doctor_id: tx.doctor?.id ?? "",
    invoice_number: tx.invoice_number ?? "",
    transaction_date: tx.transaction_date,
    notes: tx.notes ?? "",
    receiptFile: null,
  };
}

export default function TransactionModal({ type, year, month, exchangeRate, editTx, initialPatient, onClose }: {
  type: FinanceType; year: number; month: number; exchangeRate: number;
  editTx?: FinanceTransaction; initialPatient?: PatientRef; onClose: () => void;
}) {
  useEscapeKey(onClose);
  const isEdit = !!editTx;
  const [form, setForm] = useState<FormState>(isEdit ? formFromTx(editTx!) : { ...emptyForm(type), patient: initialPatient ?? null });
  const create = useCreateTransaction(year, month);
  const update = useUpdateTransaction(year, month);
  const uploadReceipt = useUploadReceipt(year, month);
  const { data: apiTreatments = [] } = useCostTreatments();
  const { data: apiProducts = [] } = useCostProducts();
  const isIngreso = type === "ingreso";

  const { data: expenseCats = [] } = useExpenseCategories();
  const { data: doctors = [] } = useDoctors();
  const incomeCategories = INCOME_CATEGORY_LABELS;
  const expenseCategoryMap = Object.fromEntries(expenseCats.map((c) => [c.key, c.label]));

  // Set default egreso category once dynamic list loads (if not editing)
  useEffect(() => {
    if (!isIngreso && !isEdit && expenseCats.length > 0 && form.category === "laboratorio") {
      set("category", expenseCats[0].key as FinanceCategory);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expenseCats.length]);
  const fileRef = useRef<HTMLInputElement>(null);

  // Materials actually used — initialized from the linked treatment template, editable by the user
  type UsedMaterial = { productId: string; qty: number; altGroup?: string | null; sharedBy?: number };
  const [usedMaterials, setUsedMaterials] = useState<UsedMaterial[] | null>(null);
  const [matMult, setMatMult] = useState("2");
  const [materialsOpen, setMaterialsOpen] = useState(false);
  const [addMatSearch, setAddMatSearch] = useState("");
  const [addMatOpen, setAddMatOpen] = useState(false);

  // Extra procedures for multi-procedure visits
  type ExtraProc = { cost_treatment_id: string; appointment_id: string };
  const [extraProcedures, setExtraProcedures] = useState<ExtraProc[]>([]);

  // En modo edición, restaurar extra procedures y materiales cuando cargan los tratamientos
  useEffect(() => {
    if (isEdit && form.cost_treatment_id && apiTreatments.length > 0 && usedMaterials === null) {
      // Restaurar procedimientos extra guardados
      if (editTx?.extra_procedures && editTx.extra_procedures.length > 0) {
        const extras = editTx.extra_procedures.map((ep) => ({
          cost_treatment_id: ep.cost_treatment_id ?? ep.procedure_id ?? "",
          appointment_id: ep.appointment_id,
        }));
        setExtraProcedures(extras);
      }
      // Si la transacción ya tiene un snapshot guardado, usarlo en vez del template
      if (editTx?.deducted_materials && editTx.deducted_materials.length >= 0) {
        setUsedMaterials(editTx.deducted_materials.map((m) => ({ productId: m.productId, qty: m.qty, altGroup: m.altGroup ?? null })));
        setMaterialsOpen(true);
      } else if (form.appointment_id) {
        initMaterialsFromAppointment(form.cost_treatment_id, form.appointment_id);
      } else {
        initMaterialsFromTreatment(form.cost_treatment_id);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiTreatments.length, isEdit, form.cost_treatment_id]);

  function getMaterialsForSpec(costTreatmentId: string, appointmentId: string): { productId: string; qty: number; altGroup: string | null }[] {
    const treatment = apiTreatments.find((t) => t.id === costTreatmentId);
    if (!treatment) return [];
    if (appointmentId) {
      const apt = treatment.appointments.find((a) => a.id === appointmentId);
      if (!apt) return [];
      return apt.materials.map((m) => ({ productId: m.productId, qty: m.quantity, altGroup: m.altGroup ?? null }));
    }
    const totals = new Map<string, number>();
    const groups = new Map<string, string | null>();
    for (const apt of treatment.appointments) {
      for (const m of apt.materials) {
        totals.set(m.productId, (totals.get(m.productId) ?? 0) + m.quantity);
        if (!groups.has(m.productId)) groups.set(m.productId, m.altGroup ?? null);
      }
    }
    return Array.from(totals.entries()).map(([productId, qty]) => ({ productId, qty, altGroup: groups.get(productId) ?? null }));
  }

  function mergeMaterialSpecs(specs: { cost_treatment_id: string; appointment_id: string }[]): UsedMaterial[] {
    const maxQty = new Map<string, number>();
    const groups = new Map<string, string | null>();
    const countByProduct = new Map<string, number>();
    // Cuántos specs tienen al menos un material de cada altGroup
    const countByAltGroup = new Map<string, number>();
    const validIds = new Set(apiProducts.map((p) => p.id));

    for (const spec of specs) {
      if (!spec.cost_treatment_id) continue;
      const mats = getMaterialsForSpec(spec.cost_treatment_id, spec.appointment_id);
      const seenAltGroupsInSpec = new Set<string>();
      for (const m of mats) {
        if (!validIds.has(m.productId)) continue;
        maxQty.set(m.productId, Math.max(maxQty.get(m.productId) ?? 0, m.qty));
        if (!groups.has(m.productId)) groups.set(m.productId, m.altGroup ?? null);
        countByProduct.set(m.productId, (countByProduct.get(m.productId) ?? 0) + 1);
        // contar el altGroup una sola vez por spec
        if (m.altGroup && !seenAltGroupsInSpec.has(m.altGroup)) {
          countByAltGroup.set(m.altGroup, (countByAltGroup.get(m.altGroup) ?? 0) + 1);
          seenAltGroupsInSpec.add(m.altGroup);
        }
      }
    }

    return Array.from(maxQty.entries()).map(([productId, qty]) => {
      const altGroup = groups.get(productId) ?? null;
      // sharedBy: el mayor entre coincidencias exactas de producto y coincidencias de altGroup
      const byProduct = countByProduct.get(productId) ?? 1;
      const byAltGroup = altGroup ? (countByAltGroup.get(altGroup) ?? 1) : 1;
      return { productId, qty, altGroup, sharedBy: Math.max(byProduct, byAltGroup) };
    });
  }

  function autoSelectAltGroups(materials: UsedMaterial[]): UsedMaterial[] {
    // Determinar el ganador de cada altGroup (el más caro; si empatan, el primero)
    const winners = new Map<string, UsedMaterial>();
    for (const m of materials) {
      if (!m.altGroup) continue;
      const existing = winners.get(m.altGroup);
      const price = apiProducts.find((p) => p.id === m.productId)?.unit_price ?? 0;
      const existingPrice = existing ? (apiProducts.find((p) => p.id === existing.productId)?.unit_price ?? 0) : -1;
      if (!existing || price > existingPrice) winners.set(m.altGroup, m);
    }
    // Recorrer en orden original: incluir no-alt siempre, y alt solo si es el ganador (una vez)
    const seenGroups = new Set<string>();
    return materials.filter((m) => {
      if (!m.altGroup) return true;
      if (seenGroups.has(m.altGroup)) return false;
      if (winners.get(m.altGroup)?.productId === m.productId) {
        seenGroups.add(m.altGroup);
        return true;
      }
      return false;
    });
  }

  function recomputeMerged(mainCtId: string, mainAptId: string, extras: ExtraProc[], _nPiezas = 1) {
    const allSpecs = [{ cost_treatment_id: mainCtId, appointment_id: mainAptId }, ...extras];
    const hasAny = allSpecs.some((s) => !!s.cost_treatment_id);
    if (!hasAny) { setUsedMaterials(null); return; }
    const merged = mergeMaterialSpecs(allSpecs);
    setUsedMaterials(merged.length > 0 ? merged : []);
    setMaterialsOpen(true);
  }

  // Costo combinado correcto:
  // Para cada spec calcula el costo base (mat + honorarios + fijos) respetando
  // si se eligió una cita específica o el tratamiento completo.
  type SpecBreakdown = {
    procName: string;
    citaLabel: string | null;
    matCost: number;
    honCost: number;
    fixedCost: number;
    subtotal: number;
  };

  function specBreakdown(s: { cost_treatment_id: string; appointment_id: string }): SpecBreakdown {
    const treatment = apiTreatments.find((t) => t.id === s.cost_treatment_id);
    const matCost = calcMaterialsCost(getMaterialsForSpec(s.cost_treatment_id, s.appointment_id));
    const procName = treatment?.name ?? "Procedimiento";
    let citaLabel: string | null = null;
    if (s.appointment_id && treatment) {
      const apt = treatment.appointments.find((a) => a.id === s.appointment_id);
      citaLabel = apt ? `Cita ${apt.number}${apt.name ? `: ${apt.name}` : ""}` : null;
    }
    if (treatment) {
      const profFees = (treatment.professional_fee_per_hour || 0) * (treatment.total_hours || 0);
      const fixed = treatment.fixed_costs || 0;
      const n = treatment.appointments.length || 1;
      const honCost = s.appointment_id ? profFees / n : profFees;
      const fixedCost = s.appointment_id ? fixed : fixed * n;
      return { procName, citaLabel, matCost, honCost, fixedCost, subtotal: matCost + honCost + fixedCost };
    }
    return { procName, citaLabel, matCost, honCost: 0, fixedCost: 0, subtotal: matCost };
  }

  function calcCombinedOpCost(
    mainCtId: string,
    mainAptId: string,
    extras: ExtraProc[],
    merged: UsedMaterial[]
  ): { total: number; savings: number; individualSum: number; breakdowns: SpecBreakdown[] } {
    const allSpecs = [{ cost_treatment_id: mainCtId, appointment_id: mainAptId }, ...extras]
      .filter((s) => !!s.cost_treatment_id);

    const breakdowns = allSpecs.map(specBreakdown);
    const individualSum = breakdowns.reduce((s, b) => s + b.subtotal, 0);

    const individualMatCost = breakdowns.reduce((s, b) => s + b.matCost, 0);
    const mergedMatCost = calcMaterialsCost(merged);
    const savings = Math.max(0, individualMatCost - mergedMatCost);

    const maxIndividual = breakdowns.reduce((max, b) => Math.max(max, b.subtotal), 0);

    const mainTreatment = apiTreatments.find((t) => t.id === mainCtId);
    const marginPct = mainTreatment?.clinic_margin_pct ?? 0.15;
    const subtotal = Math.max(individualSum - savings, maxIndividual);
    const total = Math.round(subtotal * (1 + marginPct) * 100) / 100;
    return { total, savings, individualSum, breakdowns };
  }

  function initMaterialsFromTreatment(ctId: string) {
    if (!ctId) { setUsedMaterials(null); return; }
    recomputeMerged(ctId, "", extraProcedures, parseInt(form.n_piezas) || 1);
  }

  function initMaterialsFromAppointment(ctId: string, aptId: string) {
    recomputeMerged(ctId, aptId, extraProcedures, parseInt(form.n_piezas) || 1);
  }

  function addExtraProcedure() {
    setExtraProcedures((prev) => [...prev, { cost_treatment_id: "", appointment_id: "" }]);
  }

  function removeExtraProcedure(idx: number) {
    const updated = extraProcedures.filter((_, i) => i !== idx);
    setExtraProcedures(updated);
    recomputeMerged(form.cost_treatment_id, form.appointment_id, updated, parseInt(form.n_piezas) || 1);
  }

  function updateExtraProc(idx: number, field: keyof ExtraProc, value: string) {
    const updated = extraProcedures.map((ep, i) => i === idx ? { ...ep, [field]: value, ...(field === "cost_treatment_id" ? { appointment_id: "" } : {}) } : ep);
    setExtraProcedures(updated);
    recomputeMerged(form.cost_treatment_id, form.appointment_id, updated, parseInt(form.n_piezas) || 1);
  }

  // Color asignado al material en el/los tratamientos seleccionados (Costos Operativos)
  function colorOfMaterial(productId: string) {
    const ids = [form.cost_treatment_id, ...extraProcedures.map((ep) => ep.cost_treatment_id)].filter(Boolean);
    for (const id of ids) {
      const c = colorForProduct(apiTreatments.find((t) => t.id === id), productId);
      if (c) return materialColor(c);
    }
    return null;
  }

  function calcMaterialsCost(materials: { productId: string; qty: number }[]): number {
    return materials.reduce((sum, m) => {
      const product = apiProducts.find((p) => p.id === m.productId);
      return sum + (product ? product.unit_price * m.qty : 0);
    }, 0);
  }

  function set<K extends keyof FormState>(key: K, val: FormState[K]) {
    setForm((f) => ({ ...f, [key]: val }));
  }

  const effectiveRate = parseFloat(form.exchange_rate) > 0 ? parseFloat(form.exchange_rate) : exchangeRate;
  const amountNIO =
    form.original_currency === "USD" && form.original_amount
      ? parseFloat(form.original_amount || "0") * effectiveRate
      : parseFloat(form.original_amount || "0");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (form.original_amount.trim() === "" || !form.description.trim()) {
      toast.error("Completa los campos obligatorios.");
      return;
    }

    const qty = Math.max(1, parseInt(form.quantity) || 1);
    const sessions = Math.max(1, parseInt(form.sessions) || 1);
    const isMultiProc = extraProcedures.some((ep) => !!ep.cost_treatment_id);

    // Resolver alternativos antes de calcular costos para que ambos sean consistentes
    const resolvedMaterials = usedMaterials ? autoSelectAltGroups(usedMaterials) : null;

    // Los egresos no llevan costo operativo: ya se cobra dentro del ingreso.
    let opCostOverride: number | null = null;
    if (!isIngreso) {
      opCostOverride = null;
    } else if (isMultiProc && resolvedMaterials) {
      opCostOverride = calcCombinedOpCost(form.cost_treatment_id, form.appointment_id, extraProcedures, resolvedMaterials).total;
    } else if (form.appointment_id && resolvedMaterials) {
      const apptTreatment = apiTreatments.find((t) => t.id === form.cost_treatment_id);
      const materialCost = calcMaterialsCost(resolvedMaterials);
      if (apptTreatment) {
        const profFees = (apptTreatment.professional_fee_per_hour || 0) * (apptTreatment.total_hours || 0);
        const fixedCosts = apptTreatment.fixed_costs || 0;
        const marginPct = apptTreatment.clinic_margin_pct || 0;
        const totalApts = apptTreatment.appointments.length || 1;
        const feeQty = feeQtyOf(form.fee_mult, qty);
        const subtotal = materialCost + (profFees / totalApts) * feeQty + fixedCosts * feeQty;
        opCostOverride = Math.round(subtotal * (1 + marginPct) * 100) / 100;
      } else {
        opCostOverride = materialCost;
      }
    } else if (form.cost_treatment_id && resolvedMaterials) {
      const apptTreatment = apiTreatments.find((t) => t.id === form.cost_treatment_id);
      const materialCost = calcMaterialsCost(resolvedMaterials);
      if (apptTreatment) {
        const profFees = (apptTreatment.professional_fee_per_hour || 0) * (apptTreatment.total_hours || 0);
        const fixedCosts = apptTreatment.fixed_costs || 0;
        const marginPct = apptTreatment.clinic_margin_pct || 0;
        const totalApts = apptTreatment.appointments.length || 1;
        const feeQty = feeQtyOf(form.fee_mult, qty);
        const subtotal = materialCost + ((profFees + fixedCosts * totalApts) * feeQty) / sessions;
        opCostOverride = Math.round(subtotal * (1 + marginPct) * 100) / 100;
      } else {
        opCostOverride = materialCost;
      }
    }

    if (isEdit) {
      const payload: Record<string, unknown> = {
        category: form.category,
        description: form.description.trim(),
        original_amount: parseFloat(form.original_amount),
        original_currency: form.original_currency,
        exchange_rate: form.original_currency === "USD" && parseFloat(form.exchange_rate) > 0 ? parseFloat(form.exchange_rate) : undefined,
        transaction_date: form.transaction_date,
        patient_id: form.patient?.id ?? null,
        cost_treatment_id: form.cost_treatment_id || null,
        cost_appointment_id: form.appointment_id || null,
        quantity: qty,
        sessions,
        scale_fees_by_quantity: feeQtyOf(form.fee_mult, qty) > 1,
        fee_multiplier: feeQtyOf(form.fee_mult, qty),
        doctor_id: form.doctor_id || null,
        invoice_number: form.invoice_number.trim() || null,
        notes: form.notes.trim() || null,
      };
      // Solo sobreescribir materiales/extras si fueron inicializados en este modal;
      // de lo contrario, el backend mantiene los valores guardados.
      if (resolvedMaterials !== null) {
        payload.deducted_materials = resolvedMaterials.map((m) => ({ productId: m.productId, qty: m.qty, altGroup: m.altGroup ?? null }));
        payload.extra_procedures = extraProcedures.filter((ep) => !!ep.cost_treatment_id).map((ep) => ({ cost_treatment_id: ep.cost_treatment_id, appointment_id: ep.appointment_id }));
      }
      if (opCostOverride !== null) payload.operational_cost_override = opCostOverride;
      update.mutate({ txId: editTx!.id, payload }, {
        onSuccess: async () => {
          if (form.receiptFile) {
            try {
              await new Promise<void>((resolve, reject) => {
                uploadReceipt.mutate(
                  { txId: editTx!.id, file: form.receiptFile! },
                  { onSuccess: () => resolve(), onError: reject },
                );
              });
            } catch {
              toast.error("Los cambios fueron guardados pero el comprobante no se pudo subir.");
            }
          }
          onClose();
        },
      });
      return;
    }

    const payload: TransactionCreatePayload = {
      type,
      category: form.category,
      description: form.description.trim(),
      original_amount: parseFloat(form.original_amount),
      original_currency: form.original_currency,
        exchange_rate: form.original_currency === "USD" && parseFloat(form.exchange_rate) > 0 ? parseFloat(form.exchange_rate) : undefined,
      transaction_date: form.transaction_date,
      doctor_id: form.doctor_id || null,
    };

    if (form.patient?.id) payload.patient_id = form.patient.id;
    if (form.cost_treatment_id) {
      payload.cost_treatment_id = form.cost_treatment_id;
      if (form.appointment_id) payload.cost_appointment_id = form.appointment_id;
      payload.quantity = qty;
      payload.scale_fees_by_quantity = feeQtyOf(form.fee_mult, qty) > 1;
      payload.fee_multiplier = feeQtyOf(form.fee_mult, qty);
      if (sessions > 1) payload.sessions = sessions;
      if (opCostOverride !== null) payload.operational_cost_override = opCostOverride;
    }
    if (form.invoice_number.trim()) payload.invoice_number = form.invoice_number.trim();
    if (form.notes.trim()) payload.notes = form.notes.trim();
    if (resolvedMaterials !== null) {
      payload.deducted_materials = resolvedMaterials.map((m) => ({ productId: m.productId, qty: m.qty, altGroup: m.altGroup ?? null }));
    }
    const filteredExtras = extraProcedures.filter((ep) => !!ep.cost_treatment_id);
    if (filteredExtras.length > 0) {
      payload.extra_procedures = filteredExtras.map((ep) => ({ cost_treatment_id: ep.cost_treatment_id, appointment_id: ep.appointment_id }));
    }

    create.mutate(payload, {
      onSuccess: async (tx: FinanceTransaction) => {
        try {
          if (form.receiptFile) {
            try {
              await new Promise<void>((resolve, reject) => {
                uploadReceipt.mutate(
                  { txId: tx.id, file: form.receiptFile! },
                  { onSuccess: () => resolve(), onError: reject }
                );
              });
            } catch {
              toast.error("La transacción fue guardada pero el comprobante no se pudo subir.");
            }
          }
        } finally {
          onClose();
        }
      },
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-gray-800 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className={`flex items-center justify-between rounded-t-2xl px-6 py-4 sticky top-0 z-10 ${isIngreso ? "bg-green-600" : "bg-red-600"}`}>
          <h2 className="text-base font-semibold text-white">
            {isEdit
              ? isIngreso ? "Editar Ingreso" : "Editar Egreso"
              : isIngreso ? "Registrar Ingreso" : "Registrar Egreso"}
          </h2>
          <button onClick={onClose} className="text-white/70 hover:text-white"><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {isIngreso && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">Paciente</label>
              <PatientSelect value={form.patient} onChange={(v) => set("patient", v)} />
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">Categoría *</label>
              <select value={form.category}
                onChange={(e) => set("category", e.target.value as FinanceCategory)}
                className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                {isIngreso
                  ? Object.entries(incomeCategories).map(([k, v]) => <option key={k} value={k}>{v}</option>)
                  : expenseCats.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)
                }
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">Fecha *</label>
              <DateInput value={form.transaction_date} onChange={(iso) => set("transaction_date", iso)}
                className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">Descripción *</label>
            <textarea rows={2} value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="Ej: Pago de tratamiento de ortodoncia"
              className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">Monto *</label>
              <input type="number" step="0.01" min="0" value={form.original_amount}
                onChange={(e) => set("original_amount", e.target.value)}
                placeholder="0.00"
                className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">Moneda</label>
              <select value={form.original_currency}
                onChange={(e) => set("original_currency", e.target.value as "NIO" | "USD")}
                className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option value="NIO">Córdobas (C$)</option>
                <option value="USD">Dólares ($)</option>
              </select>
            </div>
          </div>

          {form.original_currency === "USD" && (
            <div className="-mt-2 space-y-1">
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-600 dark:text-gray-400 whitespace-nowrap">Tasa de cambio (C$/USD)</label>
                <input type="number" step="0.0001" min="0" value={form.exchange_rate}
                  onChange={(e) => set("exchange_rate", e.target.value)}
                  placeholder={isEdit ? String(exchangeRate) : `${exchangeRate} (actual)`}
                  className="w-32 rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              {form.original_amount && (
                <p className="text-xs text-slate-500">
                  ≈ C$ {fmt(amountNIO)} (tasa: C${fmt(effectiveRate)}/USD)
                </p>
              )}
            </div>
          )}

          {!isIngreso && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">Paciente</label>
              <PatientSelect value={form.patient} onChange={(v) => set("patient", v)} />
            </div>
          )}

          {/* ── Procedimiento(s) ── */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-600 dark:text-gray-400">Procedimiento</label>
              {form.cost_treatment_id && extraProcedures.length === 0 && (
                <button
                  type="button"
                  onClick={addExtraProcedure}
                  className="flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300"
                >
                  <Plus size={11} /> Agregar otro procedimiento
                </button>
              )}
            </div>

            {/* Tratamiento principal */}
            <select value={form.cost_treatment_id}
              onChange={(e) => {
                set("cost_treatment_id", e.target.value);
                set("appointment_id", "");
                set("quantity", "1");
                set("sessions", "1");
                recomputeMerged(e.target.value, "", extraProcedures);
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">— Sin tratamiento —</option>
              {apiTreatments.map((t, i) => (
                <option key={t.id} value={t.id}>{i + 1}. {t.name}</option>
              ))}
            </select>

            {/* Selector de cita para el tratamiento principal (multi-sesión) */}
            {form.cost_treatment_id && (() => {
              const treatment = apiTreatments.find((t) => t.id === form.cost_treatment_id);
              if (!treatment || treatment.appointments.length <= 1) return null;
              return (
                <select
                  value={form.appointment_id}
                  onChange={(e) => {
                    const aptId = e.target.value;
                    set("appointment_id", aptId);
                    recomputeMerged(form.cost_treatment_id, aptId, extraProcedures, parseInt(form.n_piezas) || 1);
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">— Todas las citas —</option>
                  {treatment.appointments
                    .slice().sort((a, b) => a.number - b.number)
                    .map((apt) => (
                      <option key={apt.id} value={apt.id}>
                        Cita {apt.number}{apt.name ? `: ${apt.name}` : ""} ({apt.materials.length} mat.)
                      </option>
                    ))}
                </select>
              );
            })()}

            {/* Procedimientos extra */}
            {extraProcedures.map((ep, idx) => {
              const extraTreatment = ep.cost_treatment_id
                ? apiTreatments.find((t) => t.id === ep.cost_treatment_id)
                : null;
              return (
                <div key={idx} className="space-y-1.5 rounded-xl bg-blue-50/60 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800/30 p-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wide">+ Tratamiento {idx + 2}</span>
                    <button
                      type="button"
                      onClick={() => removeExtraProcedure(idx)}
                      className="ml-auto text-slate-400 hover:text-red-500 transition-colors"
                    >
                      <X size={13} />
                    </button>
                  </div>
                  <select
                    value={ep.cost_treatment_id}
                    onChange={(e) => updateExtraProc(idx, "cost_treatment_id", e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">— Seleccionar —</option>
                    {apiTreatments.map((t, i) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  {ep.cost_treatment_id && extraTreatment && extraTreatment.appointments.length > 1 && (
                    <select
                      value={ep.appointment_id}
                      onChange={(e) => updateExtraProc(idx, "appointment_id", e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">— Todas las citas —</option>
                      {extraTreatment.appointments
                        .slice().sort((a, b) => a.number - b.number)
                        .map((apt) => (
                          <option key={apt.id} value={apt.id}>
                            Cita {apt.number}{apt.name ? `: ${apt.name}` : ""} ({apt.materials.length} mat.)
                          </option>
                        ))}
                    </select>
                  )}
                </div>
              );
            })}

            {/* Botón agregar más procedimientos (cuando ya hay al menos uno extra) */}
            {form.cost_treatment_id && extraProcedures.length > 0 &&
              extraProcedures.every((ep) => !!ep.cost_treatment_id) &&
              (extraProcedures.length + 1) < apiTreatments.length && (
              <button
                type="button"
                onClick={addExtraProcedure}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-blue-200 dark:border-blue-700 py-2 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
              >
                <Plus size={12} /> Agregar otro procedimiento
              </button>
            )}
          </div>

          {/* ── Cantidad / Sesiones / Costo preview ── */}
          {isIngreso && form.cost_treatment_id && (() => {
            const isMultiProc = extraProcedures.some((ep) => !!ep.cost_treatment_id);
            const treatment = apiTreatments.find((t) => t.id === form.cost_treatment_id);
            const qty = Math.max(1, parseInt(form.quantity) || 1);
            const sess = Math.max(1, parseInt(form.sessions) || 1);
            const resolvedForPreview = usedMaterials ? autoSelectAltGroups(usedMaterials) : null;
            const matCost = form.appointment_id && resolvedForPreview ? calcMaterialsCost(resolvedForPreview) : null;

            let costPreview: number;
            let costLabel: React.ReactNode;
            if (isMultiProc && resolvedForPreview) {
              const { total, savings, individualSum, breakdowns } = calcCombinedOpCost(
                form.cost_treatment_id, form.appointment_id, extraProcedures, resolvedForPreview
              );
              costPreview = total;
              const marginPctMulti = treatment?.clinic_margin_pct ?? 0.15;
              const subtotalMulti = Math.max(individualSum - savings, 0);
              const gananciaMulti = subtotalMulti * marginPctMulti;
              costLabel = (
                <span className="flex flex-col gap-1 w-full text-xs">
                  {breakdowns.map((bd, i) => (
                    <span key={i} className="flex flex-wrap gap-x-1 items-center">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {bd.procName}{bd.citaLabel ? ` (${bd.citaLabel})` : ""}:
                      </span>
                      <span>Mat. <strong>C${fmt(bd.matCost)}</strong></span>
                      <span className="text-slate-400">+</span>
                      <span>Hon. <strong>C${fmt(bd.honCost)}</strong></span>
                      <span className="text-slate-400">+</span>
                      <span>Fijos <strong>C${fmt(bd.fixedCost)}</strong></span>
                      <span className="text-slate-400">=</span>
                      <strong>C${fmt(bd.subtotal)}</strong>
                    </span>
                  ))}
                  {savings > 0 && (() => {
                    const sharedMats = (usedMaterials ?? resolvedForPreview ?? []).filter((m) => (m.sharedBy ?? 1) > 1);
                    return (
                      <span className="flex flex-wrap gap-1 items-center pl-1">
                        <span className="text-green-700 dark:text-green-400 font-medium">Mat. compartidos:</span>
                        {sharedMats.map((m) => {
                          const p = apiProducts.find((ap) => ap.id === m.productId);
                          const matSaving = calcMaterialsCost([{ productId: m.productId, qty: m.qty }]) * ((m.sharedBy ?? 1) - 1);
                          return (
                            <span key={m.productId} className="inline-flex items-center gap-1 bg-green-50 dark:bg-green-900/20 text-green-800 dark:text-green-300 rounded px-1.5 py-0.5 text-[10px]">
                              {p?.name ?? m.productId}
                              <span className="text-green-600 dark:text-green-400">−C${fmt(matSaving)}</span>
                            </span>
                          );
                        })}
                      </span>
                    );
                  })()}
                  <span className="border-t border-slate-200 dark:border-slate-600 pt-1 flex flex-wrap gap-x-1 items-center">
                    <span className="text-slate-500">Suma: C${fmt(individualSum)}</span>
                    {savings > 0 && (
                      <>
                        <span className="text-slate-400">−</span>
                        <span className="text-green-700 dark:text-green-400">C${fmt(savings)} compartidos</span>
                        <span className="text-slate-400">= C${fmt(subtotalMulti)}</span>
                      </>
                    )}
                    <span className="text-slate-400">+</span>
                    <span className="text-emerald-600 dark:text-emerald-400">Gan. <strong>C${fmt(gananciaMulti)}</strong> <span className="text-slate-400">({Math.round(marginPctMulti * 100)}%)</span></span>
                    <span className="text-slate-400">=</span>
                    <strong>C${fmt(costPreview)}</strong>
                  </span>
                </span>
              );
            } else if (form.appointment_id && matCost !== null) {
              const apptTreatment = treatment;
              if (apptTreatment) {
                const profFees = (apptTreatment.professional_fee_per_hour || 0) * (apptTreatment.total_hours || 0);
                const fixedCosts = apptTreatment.fixed_costs || 0;
                const marginPct = apptTreatment.clinic_margin_pct || 0;
                const totalApts = apptTreatment.appointments.length || 1;
                const honPorCita = profFees / totalApts;
                const nPiezas = feeQtyOf(form.fee_mult, qty);
                const honTotal = honPorCita * nPiezas;
                const fixedTotal = fixedCosts * nPiezas;
                const subtotal = matCost + honTotal + fixedTotal;
                const ganancia = subtotal * marginPct;
                costPreview = Math.round((subtotal + ganancia) * 100) / 100;

                costLabel = (
                  <span className="flex flex-wrap gap-x-1 items-center">
                    <span>Mat. <strong>C${fmt(matCost)}</strong></span>
                    <span className="text-slate-400">+</span>
                    <span>
                      Hon. <strong>C${fmt(honTotal)}</strong>
                      <span className="text-slate-400"> ({totalApts} citas{nPiezas > 1 ? ` ×${nPiezas}` : ""})</span>
                    </span>
                    <span className="text-slate-400">+</span>
                    <span>
                      C.Fijos <strong>C${fmt(fixedTotal)}</strong>
                      {nPiezas > 1 && <span className="text-slate-400 text-[10px]"> ×{nPiezas}</span>}
                    </span>
                    <span className="text-slate-400">+</span>
                    <span className="text-emerald-600 dark:text-emerald-400">Gan. <strong>C${fmt(ganancia)}</strong> <span className="text-slate-400">({Math.round(marginPct * 100)}%)</span></span>
                    <span className="text-slate-400">=</span>
                    <strong>C${fmt(costPreview)}</strong>
                  </span>
                );
              } else {
                costPreview = matCost;
                costLabel = <>Costo op. esta cita: <strong>C${fmt(costPreview)}</strong></>;
              }
            } else {
              const marginPct = treatment?.clinic_margin_pct ?? 0;
              const profFees = (treatment?.professional_fee_per_hour || 0) * (treatment?.total_hours || 0);
              const fixedCosts = treatment?.fixed_costs || 0;
              const totalApts = treatment?.appointments.length || 1;
              const allMatCost = resolvedForPreview !== null ? calcMaterialsCost(resolvedForPreview) : 0;
              const feeQty = feeQtyOf(form.fee_mult, qty);
              const honDisplay = profFees * feeQty / sess;
              const fixedDisplay = fixedCosts * totalApts * feeQty / sess;
              const rawCost = allMatCost + honDisplay + fixedDisplay;
              const ganancia = rawCost * marginPct;
              costPreview = Math.round((rawCost + ganancia) * 100) / 100;
              costLabel = (
                <span className="flex flex-wrap gap-x-1 items-center">
                  {allMatCost > 0 && (
                    <>
                      <span>Mat. <strong>C${fmt(allMatCost)}</strong></span>
                      <span className="text-slate-400">+</span>
                    </>
                  )}
                  <span>Hon. <strong>C${fmt(honDisplay)}</strong></span>
                  <span className="text-slate-400">+</span>
                  <span>C.Fijos <strong>C${fmt(fixedDisplay)}</strong></span>
                  {(sess > 1 || feeQty > 1) && (
                    <span className="text-slate-400 text-[10px]">
                      {sess > 1 && `÷${sess}ses.`}{sess > 1 && feeQty > 1 && " "}{feeQty > 1 && `×${feeQty}`}
                    </span>
                  )}
                  {marginPct > 0 && (
                    <>
                      <span className="text-slate-400">+</span>
                      <span className="text-emerald-600 dark:text-emerald-400">Gan. <strong>C${fmt(ganancia)}</strong> <span className="text-slate-400">({Math.round(marginPct * 100)}%)</span></span>
                    </>
                  )}
                  <span className="text-slate-400">=</span>
                  <strong>C${fmt(costPreview)}</strong>
                </span>
              );
            }

            return (
              <div className="flex items-end gap-3">
                {!isMultiProc && (
                  <>
                    <div className="w-24 shrink-0">
                      <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">Cantidad</label>
                      <input type="number" min="1" step="1" value={form.quantity}
                        onChange={(e) => set("quantity", e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                    </div>
                    <div className="w-28 shrink-0">
                      <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">Hon. y C. fijos ×</label>
                      <input type="number" min="0.1" step="any" value={form.fee_mult}
                        placeholder={String(qty)}
                        onChange={(e) => set("fee_mult", e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        title="Cuántas veces se cuentan honorarios y costos fijos (1, 1.5, 2…). Vacío = igual a la cantidad." />
                    </div>
                    {!form.appointment_id && (
                      <div className="w-24 shrink-0">
                        <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">Sesiones</label>
                        <input type="number" min="1" step="1" value={form.sessions}
                          onChange={(e) => set("sessions", e.target.value)}
                          className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                          title="El costo operativo se divide entre las sesiones." />
                      </div>
                    )}
                  </>
                )}
                {(costPreview > 0 || matCost !== null) && (
                  <p className="mb-2 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 rounded-lg px-3 py-2 flex-1">
                    {costLabel}
                  </p>
                )}
              </div>
            );
          })()}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">Doctor</label>
            <select value={form.doctor_id}
              onChange={(e) => set("doctor_id", e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">— Sin asignar —</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>{d.full_name}</option>
              ))}
            </select>
          </div>

          {/* ── Panel de materiales ── */}
          {usedMaterials !== null && (
            <div className="rounded-xl border border-slate-200 dark:border-gray-600 overflow-hidden">
              <button
                type="button"
                onClick={() => setMaterialsOpen((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-gray-700 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Package size={14} className="text-slate-400 dark:text-gray-500" />
                  <span className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                    {isEdit
                      ? "Materiales del procedimiento"
                      : extraProcedures.some((ep) => !!ep.cost_treatment_id)
                        ? "Materiales fusionados a descontar"
                        : "Materiales a descontar del inventario"}
                  </span>
                  <span className="rounded-full bg-slate-100 dark:bg-gray-700 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:text-gray-400">
                    {usedMaterials.length}
                  </span>
                  {isEdit && (
                    <span className="text-[10px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 rounded px-1.5 py-0.5">
                      Solo referencia
                    </span>
                  )}
                </div>
                {materialsOpen ? <ChevronUp size={14} className="text-slate-400 dark:text-gray-500" /> : <ChevronDown size={14} className="text-slate-400 dark:text-gray-500" />}
              </button>

              {materialsOpen && (
                <div className="border-t border-slate-100 dark:border-gray-700 divide-y divide-slate-50 dark:divide-gray-700">
                  {usedMaterials.length > 0 && (
                    <div className="flex items-center gap-2 px-4 py-2 bg-slate-50 dark:bg-gray-700/50">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-gray-300">Multiplicar todos los materiales ×</span>
                      <input
                        type="number" min="1" step="1" value={matMult}
                        onChange={(e) => setMatMult(e.target.value)}
                        className="w-14 rounded border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-2 py-1 text-xs text-right focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const n = parseFloat(matMult);
                          if (!isNaN(n) && n > 0 && n !== 1) {
                            setUsedMaterials((prev) => prev!.map((x) => ({ ...x, qty: Math.round(x.qty * n * 10000) / 10000 })));
                          }
                        }}
                        className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700 transition-colors"
                      >
                        Aplicar
                      </button>
                      <span className="text-[10px] text-slate-400 dark:text-gray-500">Se aplica sobre las cantidades actuales</span>
                    </div>
                  )}
                  {extraProcedures.some((ep) => !!ep.cost_treatment_id) && usedMaterials && usedMaterials.some((m) => (m.sharedBy ?? 1) > 1) && (
                    <p className="px-4 py-2.5 text-[10px] text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-900/20 border-b border-violet-100 dark:border-violet-800/30">
                      <strong>Compartido</strong> = aparece en ambos procedimientos, se cobra una vez. <strong>Único</strong> = solo pertenece a uno de los procedimientos.
                    </p>
                  )}
                  {usedMaterials.some((m) => m.altGroup) && (
                    <p className="px-4 py-2.5 text-[10px] text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-900/20 border-b border-orange-100 dark:border-orange-800/30">
                      Materiales con <strong>Alt</strong> son alternativos entre sí — elimina los que no usaste. Si dejas todos, se descuenta automáticamente el más caro del grupo.
                    </p>
                  )}
                  {usedMaterials.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-slate-400 dark:text-gray-500 italic">Sin materiales — no se descontará nada del inventario.</p>
                  ) : (
                    usedMaterials.map((m) => {
                      const product = apiProducts.find((p) => p.id === m.productId);
                      const markColor = colorOfMaterial(m.productId);
                      return (
                        <div key={m.productId} className={`flex items-center gap-3 px-4 py-2 ${markColor ? `${markColor.row} border-l-4 ${markColor.border}` : m.altGroup ? altFinanceColor(m.altGroup).row : ""}`}>
                          <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                            <span className="text-xs text-slate-700 dark:text-gray-300 truncate">
                              {markColor && <span title={markColor.label} className={`mr-1.5 inline-block h-2 w-2 rounded-full align-middle ${markColor.dot}`} />}
                              {product?.name ?? m.productId}
                              {product?.portion_description && (
                                <span className="text-slate-400 dark:text-gray-500 ml-1">/ {product.portion_description}</span>
                              )}
                            </span>
                            <span className="flex flex-wrap gap-1">
                              {m.altGroup && (
                                <span className={`inline-flex items-center rounded px-1 py-0.5 text-[9px] font-semibold border ${altFinanceColor(m.altGroup).badge}`}>
                                  Alt {m.altGroup}
                                </span>
                              )}
                              {extraProcedures.some((ep) => !!ep.cost_treatment_id) && (
                                (m.sharedBy ?? 1) > 1 ? (
                                  <span className="inline-flex items-center rounded px-1 py-0.5 text-[9px] font-semibold bg-violet-50 dark:bg-violet-900/30 text-violet-600 dark:text-violet-300 border border-violet-200 dark:border-violet-700">
                                    Compartido
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center rounded px-1 py-0.5 text-[9px] font-semibold bg-slate-50 dark:bg-gray-700 text-slate-400 dark:text-gray-500 border border-slate-200 dark:border-gray-600">
                                    Único
                                  </span>
                                )
                              )}
                            </span>
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={m.qty}
                            onChange={(e) => {
                              const v = parseFloat(e.target.value);
                              if (!isNaN(v) && v > 0) {
                                setUsedMaterials((prev) => prev!.map((x) => x.productId === m.productId ? { ...x, qty: v } : x));
                              }
                            }}
                            className="w-16 rounded border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-2 py-1 text-xs text-right focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                          <span className="text-[10px] text-slate-400 dark:text-gray-500 w-8">
                            {product?.presentation_unit ?? "u"}
                          </span>
                          <button
                            type="button"
                            onClick={() => setUsedMaterials((prev) => prev!.filter((x) => x.productId !== m.productId))}
                            className="text-slate-300 hover:text-red-400 transition-colors"
                            title="Quitar este material"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      );
                    })
                  )}

                  {/* Agregar material alternativo */}
                  {addMatOpen ? (
                    <div className="px-4 py-3 space-y-2 bg-slate-50 dark:bg-gray-700/50">
                      <input
                        autoFocus
                        placeholder="Buscar producto..."
                        value={addMatSearch}
                        onChange={(e) => setAddMatSearch(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-800 divide-y divide-slate-50 dark:divide-gray-700">
                        {apiProducts
                          .filter((p) => !usedMaterials.some((m) => m.productId === p.id))
                          .filter((p) => normalizeSearch(p.name).includes(normalizeSearch(addMatSearch)))
                          .slice(0, 12)
                          .map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setUsedMaterials((prev) => [...prev!, { productId: p.id, qty: 1 }]);
                                setAddMatOpen(false);
                                setAddMatSearch("");
                              }}
                              className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-blue-50 dark:hover:bg-gray-700 transition-colors"
                            >
                              <Check size={12} className="text-transparent" />
                              <span className="text-xs text-slate-700 dark:text-gray-300">{p.name}</span>
                              <span className="ml-auto text-[10px] text-slate-400 dark:text-gray-500">{p.portion_description}</span>
                            </button>
                          ))}
                      </div>
                      <button type="button" onClick={() => { setAddMatOpen(false); setAddMatSearch(""); }}
                        className="text-xs text-slate-400 dark:text-gray-500 hover:text-slate-600 dark:hover:text-gray-300">Cancelar</button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddMatOpen(true)}
                      className="flex w-full items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-blue-600 hover:bg-blue-50 transition-colors"
                    >
                      <Plus size={12} /> Agregar material alternativo
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">N.° de factura</label>
            <input type="text" value={form.invoice_number}
              onChange={(e) => set("invoice_number", e.target.value)}
              placeholder="Ej: FAC-001"
              className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">Notas</label>
            <textarea rows={2} value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              placeholder="Notas adicionales…"
              className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
          </div>

          {/* Receipt upload */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-gray-400 mb-1">Foto de factura (opcional)</label>
            {form.receiptFile ? (
              <div className="flex items-center gap-3 rounded-lg border border-slate-200 dark:border-gray-600 bg-slate-50 dark:bg-gray-700 px-3 py-2">
                <FileImage size={16} className="text-slate-400 dark:text-gray-500 shrink-0" />
                <span className="text-sm text-slate-600 dark:text-gray-300 flex-1 truncate">{form.receiptFile.name}</span>
                <button type="button" onClick={() => set("receiptFile", null)}
                  className="text-slate-400 hover:text-red-500">
                  <X size={14} />
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => fileRef.current?.click()}
                className="flex w-full items-center gap-2 rounded-lg border border-dashed border-slate-200 dark:border-gray-600 px-3 py-2.5 text-sm text-slate-400 dark:text-gray-500 hover:border-blue-400 hover:text-blue-500 transition-colors">
                <Camera size={15} />
                <span>Adjuntar foto de factura…</span>
              </button>
            )}
            <input ref={fileRef} type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) set("receiptFile", f);
              }} />
          </div>

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 rounded-lg border border-slate-200 dark:border-gray-600 py-2 text-sm font-medium text-slate-600 dark:text-gray-400 hover:bg-slate-50 dark:hover:bg-gray-700">
              Cancelar
            </button>
            <button type="submit" disabled={create.isPending || update.isPending || uploadReceipt.isPending}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold text-white disabled:opacity-60 ${
                isIngreso ? "bg-green-600 hover:bg-green-700" : "bg-red-600 hover:bg-red-700"
              }`}>
              {(create.isPending || update.isPending) ? "Guardando…" : uploadReceipt.isPending ? "Subiendo foto…" : isEdit ? "Guardar cambios" : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Delete Confirmation ───────────────────────────────────────────────────────
