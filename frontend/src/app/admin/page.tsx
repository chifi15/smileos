"use client";

import { useState, useCallback, useEffect } from "react";
import { format, parseISO, formatDistanceToNow, differenceInDays } from "date-fns";
import { es } from "date-fns/locale";
import axios from "axios";
import {
  ShieldCheck,
  Building2,
  Users,
  UserCheck,
  Package,
  Stethoscope,
  DollarSign,
  Trash2,
  Plus,
  X,
  ChevronDown,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Copy,
  Sparkles,
  Activity,
} from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://smileos.onrender.com";

function api(secret: string) {
  return axios.create({
    baseURL: API,
    headers: { "X-Admin-Secret": secret },
  });
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface ClinicRow {
  id: string;
  name: string;
  slug: string;
  plan: string;
  plan_expires_at: string | null;
  is_active: boolean;
  patient_count: number;
  user_count: number;
  owner_email: string | null;
  display_name: string;
  created_at: string;
  last_seen_at: string | null;
}

interface ClinicDetail {
  products: { id: string; name: string; category: string; unit_price: number; presentation: string; presentation_unit: string | null; stock_qty: number | null; min_stock_qty: number | null }[];
  treatments: { id: string; name: string; professional_fee_per_hour: number; total_hours: number; suggested_price: number | null }[];
  fixed_costs: { patients_per_month: number; fee_per_hour: number; items: { id: string; name: string; amount: number }[] };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const PLAN_COLORS: Record<string, string> = {
  free: "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
  pro: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
  ultra: "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
};

// ─── Secret Gate ──────────────────────────────────────────────────────────────

function SecretGate({ onAuth }: { onAuth: (s: string) => void }) {
  const [val, setVal] = useState("");
  const [err, setErr] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api(val).get("/api/v1/admin/clinics");
      onAuth(val);
    } catch {
      setErr(true);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-gray-800 shadow-xl border border-slate-100 dark:border-gray-700 p-8">
        <div className="flex justify-center mb-6">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-600">
            <ShieldCheck size={28} className="text-white" />
          </div>
        </div>
        <h1 className="text-center text-xl font-bold text-slate-800 dark:text-white mb-1">SmileOS Admin</h1>
        <p className="text-center text-sm text-slate-500 dark:text-gray-400 mb-6">Ingresa el secreto de administrador</p>
        <form onSubmit={submit} className="space-y-3">
          <input
            type="password"
            value={val}
            onChange={(e) => { setVal(e.target.value); setErr(false); }}
            placeholder="Admin secret"
            className="w-full rounded-xl border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-4 py-3 text-sm text-slate-800 dark:text-white placeholder-slate-400 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-100"
          />
          {err && <p className="text-xs text-red-500">Secreto incorrecto.</p>}
          <button
            type="submit"
            className="w-full rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold text-white hover:bg-violet-700 transition-colors"
          >
            Ingresar
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── Plan Badge ───────────────────────────────────────────────────────────────

function PlanBadge({ plan }: { plan: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${PLAN_COLORS[plan] ?? PLAN_COLORS.free}`}>
      {plan.toUpperCase()}
    </span>
  );
}

// ─── Clinic Drawer ────────────────────────────────────────────────────────────

type Tab = "plan" | "inventario" | "tratamientos" | "costos" | "copiar" | "features" | "actividad";

function ClinicDrawer({
  clinic,
  secret,
  allClinics,
  onClose,
  onPlanChanged,
}: {
  clinic: ClinicRow;
  secret: string;
  allClinics: ClinicRow[];
  onClose: () => void;
  onPlanChanged: (id: string, plan: string, expiresAt?: string | null) => void;
}) {
  const [tab, setTab] = useState<Tab>("plan");
  const [detail, setDetail] = useState<ClinicDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoadingDetail(true);
    try {
      const { data } = await api(secret).get(`/api/v1/admin/clinics/${clinic.id}`);
      setDetail(data.data);
    } finally {
      setLoadingDetail(false);
    }
  }, [clinic.id, secret]);

  function switchTab(t: Tab) {
    setTab(t);
    if ((t === "inventario" || t === "tratamientos" || t === "costos") && !detail) {
      loadDetail();
    }
  }

  const tabs: { key: Tab; label: string; icon: React.ElementType }[] = [
    { key: "plan", label: "Plan", icon: ShieldCheck },
    { key: "features", label: "Features", icon: Sparkles },
    { key: "inventario", label: "Inventario", icon: Package },
    { key: "tratamientos", label: "Tratamientos", icon: Stethoscope },
    { key: "costos", label: "Costos Fijos", icon: DollarSign },
    { key: "actividad", label: "Actividad", icon: Activity },
    { key: "copiar", label: "Copiar Setup", icon: Copy },
  ];

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="flex-1 bg-black/40" onClick={onClose} />
      <div className="w-full max-w-2xl bg-white dark:bg-gray-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between px-6 py-5 border-b border-slate-100 dark:border-gray-700">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-800 dark:text-white">{clinic.display_name}</h2>
              <PlanBadge plan={clinic.plan} />
            </div>
            <p className="text-xs text-slate-400 dark:text-gray-500 mt-0.5">{clinic.owner_email ?? clinic.slug}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-gray-300 transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-100 dark:border-gray-700 px-6">
          {tabs.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => switchTab(key)}
              className={`flex items-center gap-1.5 py-3 px-1 mr-5 text-sm font-medium border-b-2 transition-colors ${
                tab === key
                  ? "border-violet-500 text-violet-600 dark:text-violet-400"
                  : "border-transparent text-slate-500 dark:text-gray-400 hover:text-slate-700 dark:hover:text-gray-300"
              }`}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          {tab === "plan" && (
            <PlanTab clinic={clinic} secret={secret} onPlanChanged={onPlanChanged} />
          )}
          {tab === "inventario" && (
            <InventarioTab clinicId={clinic.id} secret={secret} detail={detail} loading={loadingDetail} onReload={loadDetail} />
          )}
          {tab === "tratamientos" && (
            <TratamientosTab clinicId={clinic.id} secret={secret} detail={detail} loading={loadingDetail} onReload={loadDetail} />
          )}
          {tab === "costos" && (
            <CostosFijosTab clinicId={clinic.id} secret={secret} detail={detail} loading={loadingDetail} onReload={loadDetail} />
          )}
          {tab === "features" && (
            <FeaturesTab clinicId={clinic.id} secret={secret} />
          )}
          {tab === "actividad" && (
            <ActividadTab clinicId={clinic.id} secret={secret} />
          )}
          {tab === "copiar" && (
            <CopiarSetupTab clinicId={clinic.id} secret={secret} allClinics={allClinics} />
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Actividad Tab ────────────────────────────────────────────────────────────

interface ActivityEntry {
  id: string;
  action: string;
  resource_type: string | null;
  description: string | null;
  user_name: string | null;
  created_at: string;
}

function ActividadTab({ clinicId, secret }: { clinicId: string; secret: string }) {
  const [items, setItems] = useState<ActivityEntry[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setItems(null);
    setError(false);
    api(secret)
      .get(`/api/v1/admin/clinics/${clinicId}/activity?limit=80`)
      .then(({ data }) => { if (active) setItems(data.data); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [clinicId, secret]);

  if (error) return <p className="p-6 text-sm text-red-500">No se pudo cargar la actividad.</p>;
  if (!items) return <div className="flex justify-center py-12"><Loader2 className="animate-spin text-violet-500" size={20} /></div>;
  if (items.length === 0) return <p className="p-6 text-sm text-slate-400 dark:text-gray-500">Esta clínica aún no tiene actividad registrada.</p>;

  return (
    <div className="divide-y divide-slate-100 dark:divide-gray-700">
      {items.map((a) => (
        <div key={a.id} className="px-6 py-3">
          <p className="text-sm text-slate-800 dark:text-gray-200">{a.description ?? a.action}</p>
          <p className="mt-0.5 text-xs text-slate-400 dark:text-gray-500">
            {a.user_name ?? "Sistema"} · {format(parseISO(a.created_at), "d MMM yyyy, HH:mm", { locale: es })}
          </p>
        </div>
      ))}
    </div>
  );
}

// ─── Plan Tab ─────────────────────────────────────────────────────────────────

function PlanTab({
  clinic,
  secret,
  onPlanChanged,
}: {
  clinic: ClinicRow;
  secret: string;
  onPlanChanged: (id: string, plan: string, expiresAt?: string | null) => void;
}) {
  const [plan, setPlan] = useState(clinic.plan);
  const [expiresAt, setExpiresAt] = useState(
    clinic.plan_expires_at ? clinic.plan_expires_at.slice(0, 10) : ""
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const plans = [
    { key: "free", label: "Free", sub: "50 pacientes", color: "border-slate-300 dark:border-gray-600" },
    { key: "pro", label: "Pro", sub: "Ilimitado · $29/mes", color: "border-blue-400" },
    { key: "ultra", label: "Ultra", sub: "Ilimitado · $59/mes", color: "border-violet-500" },
  ];

  async function save() {
    setSaving(true);
    try {
      await api(secret).patch(`/api/v1/admin/clinics/${clinic.id}/plan`, {
        plan,
        plan_expires_at: expiresAt ? new Date(expiresAt + "T23:59:59Z").toISOString() : null,
      });
      onPlanChanged(clinic.id, plan);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <p className="text-sm font-semibold text-slate-700 dark:text-gray-300 mb-3">Plan activo</p>
        <div className="grid grid-cols-3 gap-3">
          {plans.map(({ key, label, sub, color }) => (
            <button
              key={key}
              onClick={() => setPlan(key)}
              className={`rounded-xl border-2 p-4 text-left transition-all ${
                plan === key
                  ? `${color} bg-violet-50 dark:bg-violet-900/20`
                  : "border-slate-100 dark:border-gray-700 hover:border-slate-300 dark:hover:border-gray-600"
              }`}
            >
              <p className="font-bold text-slate-800 dark:text-white">{label}</p>
              <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">{sub}</p>
            </button>
          ))}
        </div>
      </div>

      {plan !== "free" && (
        <div>
          <label className="text-sm font-medium text-slate-700 dark:text-gray-300 block mb-1.5">
            Vence el (opcional)
          </label>
          <input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="w-48 rounded-xl border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-slate-800 dark:text-white focus:border-violet-400 focus:outline-none"
          />
          {expiresAt && (
            <button onClick={() => setExpiresAt("")} className="ml-2 text-xs text-slate-400 hover:text-red-500 transition-colors">
              Quitar fecha
            </button>
          )}
        </div>
      )}

      <div className="flex items-center gap-3 pt-2">
        <button
          onClick={save}
          disabled={saving}
          className="flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60 transition-colors"
        >
          {saving && <Loader2 size={14} className="animate-spin" />}
          Guardar plan
        </button>
        {saved && (
          <div className="flex items-center gap-1.5 text-sm text-green-600 dark:text-green-400">
            <CheckCircle2 size={15} />
            Guardado
          </div>
        )}
      </div>

      <PaymentsSection clinic={clinic} secret={secret} plan={plan} onPaid={(p, exp) => { setPlan(p); setExpiresAt(exp.slice(0, 10)); onPlanChanged(clinic.id, p, exp); }} />

      {/* Clinic info summary */}
      <div className="rounded-xl border border-slate-100 dark:border-gray-700 bg-slate-50 dark:bg-gray-900/30 p-4 space-y-2">
        <p className="text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide mb-3">Información</p>
        {[
          { label: "Slug", value: clinic.slug },
          { label: "Pacientes activos", value: clinic.patient_count },
          { label: "Usuarios", value: clinic.user_count },
          { label: "Propietario", value: clinic.owner_email ?? "—" },
          { label: "Registrado", value: format(parseISO(clinic.created_at), "d MMM yyyy", { locale: es }) },
          { label: "Última conexión", value: clinic.last_seen_at ? format(parseISO(clinic.last_seen_at), "d MMM yyyy, HH:mm", { locale: es }) : "Nunca" },
        ].map(({ label, value }) => (
          <div key={label} className="flex justify-between text-sm">
            <span className="text-slate-500 dark:text-gray-400">{label}</span>
            <span className="font-medium text-slate-700 dark:text-gray-300">{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Pagos de suscripción ─────────────────────────────────────────────────────

interface PaymentRow {
  id: string;
  plan: string;
  months: number;
  amount_usd: number;
  method: string | null;
  note: string | null;
  period_start: string;
  period_end: string;
  created_at: string;
}

const PLAN_PRICE: Record<string, number> = { pro: 29, ultra: 59 };

function PaymentsSection({
  clinic,
  secret,
  plan,
  onPaid,
}: {
  clinic: ClinicRow;
  secret: string;
  plan: string;
  onPaid: (plan: string, expiresAt: string) => void;
}) {
  const [payPlan, setPayPlan] = useState<string>(plan === "ultra" ? "ultra" : "pro");
  const [months, setMonths] = useState(1);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("Transferencia");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<PaymentRow[]>([]);

  const suggested = (PLAN_PRICE[payPlan] ?? 0) * months;

  const load = useCallback(async () => {
    try {
      const { data } = await api(secret).get(`/api/v1/admin/clinics/${clinic.id}/payments`);
      setHistory(data.data);
    } catch {
      setHistory([]);
    }
  }, [clinic.id, secret]);

  useEffect(() => { load(); }, [load]);

  async function register() {
    setSaving(true);
    setError("");
    try {
      const { data } = await api(secret).post(`/api/v1/admin/clinics/${clinic.id}/payments`, {
        plan: payPlan,
        months,
        amount_usd: amount.trim() === "" ? suggested : Number(amount),
        method: method.trim() || null,
        note: note.trim() || null,
      });
      onPaid(data.data.plan, data.data.plan_expires_at);
      setAmount("");
      setNote("");
      await load();
    } catch (e: any) {
      setError(e?.response?.data?.detail ?? "No se pudo registrar el pago.");
    } finally {
      setSaving(false);
    }
  }

  const input = "rounded-xl border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm text-slate-800 dark:text-white focus:border-violet-400 focus:outline-none";

  return (
    <div className="rounded-xl border border-slate-100 dark:border-gray-700 p-4 space-y-4">
      <p className="text-sm font-semibold text-slate-700 dark:text-gray-300">Registrar pago</p>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-xs text-slate-500 dark:text-gray-400">Plan
          <select value={payPlan} onChange={(e) => setPayPlan(e.target.value)} className={`${input} w-full mt-1`}>
            <option value="pro">Pro ($29/mes)</option>
            <option value="ultra">Ultra ($59/mes)</option>
          </select>
        </label>
        <label className="text-xs text-slate-500 dark:text-gray-400">Meses pagados
          <select value={months} onChange={(e) => setMonths(Number(e.target.value))} className={`${input} w-full mt-1`}>
            {[1, 2, 3, 6, 12].map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-500 dark:text-gray-400">Monto USD
          <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)}
            placeholder={String(suggested)} className={`${input} w-full mt-1`} />
        </label>
        <label className="text-xs text-slate-500 dark:text-gray-400">Forma de pago
          <input value={method} onChange={(e) => setMethod(e.target.value)} className={`${input} w-full mt-1`} />
        </label>
        <label className="text-xs text-slate-500 dark:text-gray-400 col-span-2">Nota (opcional)
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: ref. de transferencia" className={`${input} w-full mt-1`} />
        </label>
      </div>
      <p className="text-xs text-slate-400 dark:text-gray-500">
        La suscripción se extiende desde el vencimiento actual si sigue vigente; si ya venció, desde hoy.
      </p>
      <div className="flex items-center gap-3">
        <button onClick={register} disabled={saving}
          className="flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60 transition-colors">
          {saving && <Loader2 size={14} className="animate-spin" />}
          Registrar pago y extender
        </button>
        {error && <span className="text-sm text-red-600">{error}</span>}
      </div>

      {history.length > 0 && (
        <div className="pt-2">
          <p className="text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide mb-2">Historial de pagos</p>
          <div className="space-y-1.5">
            {history.map((p) => (
              <div key={p.id} className="flex justify-between gap-3 text-xs text-slate-600 dark:text-gray-300">
                <span>
                  {format(parseISO(p.created_at), "d MMM yy", { locale: es })} · {p.plan.toUpperCase()} · {p.months} {p.months === 1 ? "mes" : "meses"}
                  {p.method ? ` · ${p.method}` : ""}{p.note ? ` · ${p.note}` : ""}
                </span>
                <span className="font-medium whitespace-nowrap">${p.amount_usd.toFixed(2)} · hasta {format(parseISO(p.period_end), "d MMM yy", { locale: es })}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Inventario Tab ───────────────────────────────────────────────────────────

const PRODUCT_CATEGORIES = [
  "anestesia", "resinas", "adhesivos", "cementos", "endodoncia",
  "periodoncia", "cirugia", "protesis", "ortodoncia", "higiene",
  "rayos_x", "desechables", "otros",
];

function InventarioTab({
  clinicId,
  secret,
  detail,
  loading,
  onReload,
}: {
  clinicId: string;
  secret: string;
  detail: ClinicDetail | null;
  loading: boolean;
  onReload: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "", category: "otros", unit_price: "", presentation: "",
    presentation_unit: "", stock_qty: "", min_stock_qty: "",
  });

  function setF(k: string, v: string) {
    setForm((p) => ({ ...p, [k]: v }));
  }

  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api(secret).post(`/api/v1/admin/clinics/${clinicId}/products`, {
        name: form.name,
        category: form.category,
        unit_price: parseFloat(form.unit_price) || 0,
        presentation: form.presentation,
        presentation_unit: form.presentation_unit || null,
        stock_qty: form.stock_qty !== "" ? parseFloat(form.stock_qty) : null,
        min_stock_qty: form.min_stock_qty !== "" ? parseFloat(form.min_stock_qty) : null,
      });
      setForm({ name: "", category: "otros", unit_price: "", presentation: "", presentation_unit: "", stock_qty: "", min_stock_qty: "" });
      setShowForm(false);
      onReload();
    } finally {
      setSaving(false);
    }
  }

  async function deleteProduct(id: string) {
    setDeleting(id);
    try {
      await api(secret).delete(`/api/v1/admin/clinics/${clinicId}/products/${id}`);
      onReload();
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-700 dark:text-gray-300">
          Productos ({detail?.products.length ?? "…"})
        </p>
        <div className="flex items-center gap-2">
          <button onClick={onReload} className="text-slate-400 hover:text-slate-600 dark:hover:text-gray-300 transition-colors">
            <RefreshCw size={14} />
          </button>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 transition-colors"
          >
            <Plus size={13} />
            Agregar
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={addProduct} className="rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-900/20 p-4 space-y-3">
          <p className="text-xs font-semibold text-violet-700 dark:text-violet-300 uppercase tracking-wide">Nuevo producto</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <input
                required
                placeholder="Nombre del producto *"
                value={form.name}
                onChange={(e) => setF("name", e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm focus:border-violet-400 focus:outline-none"
              />
            </div>
            <select
              value={form.category}
              onChange={(e) => setF("category", e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm focus:outline-none"
            >
              {PRODUCT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              type="number"
              step="0.01"
              placeholder="Precio unitario"
              value={form.unit_price}
              onChange={(e) => setF("unit_price", e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm focus:outline-none"
            />
            <input
              placeholder="Presentación (ej: Caja x 100)"
              value={form.presentation}
              onChange={(e) => setF("presentation", e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm focus:outline-none"
            />
            <input
              placeholder="Unidad (ej: unid, ml, g)"
              value={form.presentation_unit}
              onChange={(e) => setF("presentation_unit", e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm focus:outline-none"
            />
            <input
              type="number"
              step="0.01"
              placeholder="Stock actual"
              value={form.stock_qty}
              onChange={(e) => setF("stock_qty", e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm focus:outline-none"
            />
            <input
              type="number"
              step="0.01"
              placeholder="Stock mínimo"
              value={form.min_stock_qty}
              onChange={(e) => setF("min_stock_qty", e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60 transition-colors"
            >
              {saving && <Loader2 size={12} className="animate-spin" />}
              Agregar producto
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg px-3 py-2 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-700 transition-colors">
              Cancelar
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex justify-center py-10"><Loader2 size={24} className="animate-spin text-slate-300" /></div>
      ) : !detail || detail.products.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-400 dark:text-gray-500">Sin productos</div>
      ) : (
        <div className="rounded-xl border border-slate-100 dark:border-gray-700 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-gray-900 border-b border-slate-100 dark:border-gray-700">
              <tr>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">Nombre</th>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">Categoría</th>
                <th className="px-4 py-2.5 text-right text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">Precio</th>
                <th className="px-4 py-2.5 text-right text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">Stock</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 dark:divide-gray-700">
              {detail.products.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-gray-700/30 transition-colors">
                  <td className="px-4 py-2.5 font-medium text-slate-700 dark:text-gray-300">{p.name}</td>
                  <td className="px-4 py-2.5 text-slate-500 dark:text-gray-400 text-xs">{p.category}</td>
                  <td className="px-4 py-2.5 text-right text-slate-600 dark:text-gray-400">
                    {p.unit_price > 0 ? `C$ ${p.unit_price.toFixed(2)}` : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-500 dark:text-gray-400">
                    {p.stock_qty != null ? `${p.stock_qty}${p.presentation_unit ? ` ${p.presentation_unit}` : ""}` : "—"}
                  </td>
                  <td className="px-2 py-2.5 text-right">
                    <button
                      onClick={() => deleteProduct(p.id)}
                      disabled={deleting === p.id}
                      className="p-1 rounded text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50"
                    >
                      {deleting === p.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Tratamientos Tab ─────────────────────────────────────────────────────────

function TratamientosTab({
  clinicId,
  secret,
  detail,
  loading,
  onReload,
}: {
  clinicId: string;
  secret: string;
  detail: ClinicDetail | null;
  loading: boolean;
  onReload: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "", description: "", professional_fee_per_hour: "192",
    total_hours: "1", suggested_price: "",
  });

  function setF(k: string, v: string) {
    setForm((p) => ({ ...p, [k]: v }));
  }

  async function addTreatment(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api(secret).post(`/api/v1/admin/clinics/${clinicId}/treatments`, {
        name: form.name,
        description: form.description || null,
        professional_fee_per_hour: parseFloat(form.professional_fee_per_hour) || 192,
        total_hours: parseFloat(form.total_hours) || 1,
        suggested_price: form.suggested_price !== "" ? parseFloat(form.suggested_price) : null,
      });
      setForm({ name: "", description: "", professional_fee_per_hour: "192", total_hours: "1", suggested_price: "" });
      setShowForm(false);
      onReload();
    } finally {
      setSaving(false);
    }
  }

  async function deleteTreatment(id: string) {
    setDeleting(id);
    try {
      await api(secret).delete(`/api/v1/admin/clinics/${clinicId}/treatments/${id}`);
      onReload();
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-700 dark:text-gray-300">
          Tratamientos de costos ({detail?.treatments.length ?? "…"})
        </p>
        <div className="flex items-center gap-2">
          <button onClick={onReload} className="text-slate-400 hover:text-slate-600 dark:hover:text-gray-300 transition-colors">
            <RefreshCw size={14} />
          </button>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 transition-colors"
          >
            <Plus size={13} />
            Agregar
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={addTreatment} className="rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-900/20 p-4 space-y-3">
          <p className="text-xs font-semibold text-violet-700 dark:text-violet-300 uppercase tracking-wide">Nuevo tratamiento</p>
          <input
            required
            placeholder="Nombre del tratamiento *"
            value={form.name}
            onChange={(e) => setF("name", e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm focus:border-violet-400 focus:outline-none"
          />
          <input
            placeholder="Descripción (opcional)"
            value={form.description}
            onChange={(e) => setF("description", e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm focus:outline-none"
          />
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-slate-500 dark:text-gray-400 block mb-1">Honorario/hr (C$)</label>
              <input
                type="number"
                step="0.01"
                value={form.professional_fee_per_hour}
                onChange={(e) => setF("professional_fee_per_hour", e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 dark:text-gray-400 block mb-1">Horas</label>
              <input
                type="number"
                step="0.5"
                value={form.total_hours}
                onChange={(e) => setF("total_hours", e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 dark:text-gray-400 block mb-1">Precio sugerido (C$)</label>
              <input
                type="number"
                step="0.01"
                placeholder="0"
                value={form.suggested_price}
                onChange={(e) => setF("suggested_price", e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm focus:outline-none"
              />
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60 transition-colors"
            >
              {saving && <Loader2 size={12} className="animate-spin" />}
              Agregar tratamiento
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg px-3 py-2 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-700 transition-colors">
              Cancelar
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex justify-center py-10"><Loader2 size={24} className="animate-spin text-slate-300" /></div>
      ) : !detail || detail.treatments.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-400 dark:text-gray-500">Sin tratamientos de costos</div>
      ) : (
        <div className="rounded-xl border border-slate-100 dark:border-gray-700 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-gray-900 border-b border-slate-100 dark:border-gray-700">
              <tr>
                <th className="px-4 py-2.5 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">Tratamiento</th>
                <th className="px-4 py-2.5 text-right text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">Horas</th>
                <th className="px-4 py-2.5 text-right text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">Precio sug.</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 dark:divide-gray-700">
              {detail.treatments.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-gray-700/30 transition-colors">
                  <td className="px-4 py-2.5 font-medium text-slate-700 dark:text-gray-300">{t.name}</td>
                  <td className="px-4 py-2.5 text-right text-slate-500 dark:text-gray-400">{t.total_hours}h</td>
                  <td className="px-4 py-2.5 text-right text-slate-600 dark:text-gray-400">
                    {t.suggested_price != null ? `C$ ${t.suggested_price.toLocaleString("es-NI")}` : "—"}
                  </td>
                  <td className="px-2 py-2.5 text-right">
                    <button
                      onClick={() => deleteTreatment(t.id)}
                      disabled={deleting === t.id}
                      className="p-1 rounded text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors disabled:opacity-50"
                    >
                      {deleting === t.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Costos Fijos Tab ─────────────────────────────────────────────────────────

function CostosFijosTab({
  clinicId,
  secret,
  detail,
  loading,
  onReload,
}: {
  clinicId: string;
  secret: string;
  detail: ClinicDetail | null;
  loading: boolean;
  onReload: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [patientsPerMonth, setPatientsPerMonth] = useState("");
  const [feePerHour, setFeePerHour] = useState("");
  const [items, setItems] = useState<{ id: string; name: string; amount: string }[]>([]);
  const [loaded, setLoaded] = useState(false);

  if (detail && !loaded) {
    setPatientsPerMonth(String(detail.fixed_costs.patients_per_month));
    setFeePerHour(String(detail.fixed_costs.fee_per_hour));
    setItems(detail.fixed_costs.items.map((i) => ({ ...i, amount: String(i.amount) })));
    setLoaded(true);
  }

  function addItem() {
    setItems((prev) => [...prev, { id: crypto.randomUUID(), name: "", amount: "" }]);
  }

  function removeItem(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  function updateItem(id: string, field: "name" | "amount", value: string) {
    setItems((prev) => prev.map((i) => i.id === id ? { ...i, [field]: value } : i));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api(secret).put(`/api/v1/admin/clinics/${clinicId}/fixed-costs`, {
        patients_per_month: parseInt(patientsPerMonth) || 40,
        fee_per_hour: parseFloat(feePerHour) || 192,
        items: items
          .filter((i) => i.name.trim())
          .map((i) => ({ id: i.id, name: i.name, amount: parseFloat(i.amount) || 0 })),
      });
      onReload();
      setLoaded(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="p-6">
      {loading ? (
        <div className="flex justify-center py-10"><Loader2 size={24} className="animate-spin text-slate-300" /></div>
      ) : (
        <form onSubmit={save} className="space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-slate-700 dark:text-gray-300 block mb-1.5">
                Pacientes / mes
              </label>
              <input
                type="number"
                value={patientsPerMonth}
                onChange={(e) => setPatientsPerMonth(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm focus:border-violet-400 focus:outline-none"
              />
              <p className="text-xs text-slate-400 dark:text-gray-500 mt-1">Para calcular el costo fijo por paciente</p>
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700 dark:text-gray-300 block mb-1.5">
                Honorario por hora (C$)
              </label>
              <input
                type="number"
                step="0.01"
                value={feePerHour}
                onChange={(e) => setFeePerHour(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm focus:border-violet-400 focus:outline-none"
              />
              <p className="text-xs text-slate-400 dark:text-gray-500 mt-1">Honorario del dentista por hora clínica</p>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium text-slate-700 dark:text-gray-300">Costos fijos mensuales</p>
              <button
                type="button"
                onClick={addItem}
                className="flex items-center gap-1 text-xs text-violet-600 hover:text-violet-700 dark:text-violet-400 font-medium transition-colors"
              >
                <Plus size={13} />
                Agregar ítem
              </button>
            </div>
            {items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-gray-700 py-6 text-center text-sm text-slate-400 dark:text-gray-500">
                No hay costos fijos configurados
              </div>
            ) : (
              <div className="space-y-2">
                {items.map((item) => (
                  <div key={item.id} className="flex items-center gap-2">
                    <input
                      placeholder="Nombre del costo (ej: Renta)"
                      value={item.name}
                      onChange={(e) => updateItem(item.id, "name", e.target.value)}
                      className="flex-1 rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-sm focus:outline-none"
                    />
                    <div className="relative w-36">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">C$</span>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="0"
                        value={item.amount}
                        onChange={(e) => updateItem(item.id, "amount", e.target.value)}
                        className="w-full rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 pl-8 pr-3 py-2 text-sm focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="p-1.5 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                <div className="flex justify-between text-sm pt-1 border-t border-slate-100 dark:border-gray-700">
                  <span className="text-slate-500 dark:text-gray-400">Total mensual</span>
                  <span className="font-semibold text-slate-700 dark:text-gray-300">
                    C$ {items.reduce((s, i) => s + (parseFloat(i.amount) || 0), 0).toLocaleString("es-NI", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60 transition-colors"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              Guardar configuración
            </button>
            {saved && (
              <div className="flex items-center gap-1.5 text-sm text-green-600 dark:text-green-400">
                <CheckCircle2 size={15} />
                Guardado
              </div>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

// ─── FeaturesTab ──────────────────────────────────────────────────────────────

const FEATURE_META: Record<string, { label: string; description: string }> = {
  booking:    { label: "Reserva online",   description: "Página pública /reservar/[slug] para que pacientes agenden" },
  costos:     { label: "Costos",           description: "Módulo de costos, honorarios e inventario" },
  finances:   { label: "Finanzas",         description: "Registro de ingresos y gastos por cita" },
  reportes:      { label: "Reportes",         description: "Estadísticas y reportes de la clínica" },
  actividad:     { label: "Actividad",        description: "Log de auditoría y actividad del sistema" },
  inventario:    { label: "Inventario",       description: "Gestión de inventario y stock de productos" },
  segmentacion:  { label: "Segmentación",     description: "Segmentación y análisis de la base de pacientes" },
};

const FEATURE_META_COMING_SOON: Record<string, { label: string; description: string }> = {
  rewards: { label: "Smile Rewards", description: "Programa de puntos y niveles para pacientes (en desarrollo)" },
};

const BASE_FEATURES_KEYS = ["costos", "finances", "inventario"];

function FeaturesTab({ clinicId, secret }: { clinicId: string; secret: string }) {
  const [enabled, setEnabled] = useState<string[] | null>(null);
  const [planFeatures, setPlanFeatures] = useState<string[]>([]);
  const [clinicPlan, setClinicPlan] = useState<string>("free");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [applyingAll, setApplyingAll] = useState(false);
  const [appliedAll, setAppliedAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api(secret).get(`/api/v1/admin/clinics/${clinicId}/features`)
      .then(({ data }) => {
        setEnabled(data.data.enabled);
        setPlanFeatures(data.data.plan_features ?? []);
        setClinicPlan(data.data.plan ?? "free");
      })
      .catch(() => setError("Error al cargar los features."));
  }, [clinicId, secret]);

  function toggle(feature: string) {
    setEnabled((prev) =>
      prev === null ? [feature]
        : prev.includes(feature) ? prev.filter((f) => f !== feature)
        : [...prev, feature]
    );
    setSaved(false);
    setAppliedAll(false);
  }

  async function save() {
    if (enabled === null) return;
    setSaving(true);
    setError(null);
    try {
      await api(secret).patch(`/api/v1/admin/clinics/${clinicId}/features`, { features: enabled });
      setSaved(true);
    } catch {
      setError("Error al guardar los features.");
    } finally {
      setSaving(false);
    }
  }

  async function applyToAll() {
    if (enabled === null) return;
    if (!confirm(`¿Aplicar estos features a TODAS las cuentas? Esta acción sobreescribe la configuración de cada clínica.`)) return;
    setApplyingAll(true);
    setError(null);
    try {
      await api(secret).post(`/api/v1/admin/features/apply-to-all`, { features: enabled });
      setAppliedAll(true);
    } catch {
      setError("Error al aplicar a todas las cuentas.");
    } finally {
      setApplyingAll(false);
    }
  }

  if (enabled === null && !error) {
    return <div className="flex justify-center py-12"><Loader2 size={24} className="animate-spin text-slate-300" /></div>;
  }

  const optionalKeys = Object.keys(FEATURE_META).filter((k) => !BASE_FEATURES_KEYS.includes(k));

  return (
    <div className="p-6 space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-slate-800 dark:text-white mb-1">Features habilitados</h3>
        <p className="text-xs text-slate-500 dark:text-gray-400 leading-relaxed">
          Activa o desactiva funcionalidades para esta clínica. Los cambios aplican al instante en el menú del usuario.
        </p>
      </div>

      {/* Base features — siempre activos */}
      <div>
        <p className="text-xs font-semibold text-slate-400 dark:text-gray-500 uppercase tracking-wide mb-2">Siempre incluidos (base)</p>
        <div className="rounded-xl border border-slate-200 dark:border-gray-700 overflow-hidden divide-y divide-slate-100 dark:divide-gray-700">
          {BASE_FEATURES_KEYS.map((key) => {
            const meta = FEATURE_META[key];
            return (
              <div key={key} className="flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-gray-700/40">
                <div className="min-w-0 mr-4">
                  <p className="text-sm font-medium text-slate-600 dark:text-gray-300">{meta.label}</p>
                  <p className="text-xs text-slate-400 dark:text-gray-500 mt-0.5">{meta.description}</p>
                </div>
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 px-2 py-0.5 rounded-full">Siempre activo</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Optional features */}
      <div>
        <p className="text-xs font-semibold text-slate-400 dark:text-gray-500 uppercase tracking-wide mb-2">
          Opcionales
          {clinicPlan !== "free" && (
            <span className="ml-2 normal-case font-normal text-violet-500">Plan {clinicPlan}</span>
          )}
        </p>
        <div className="rounded-xl border border-slate-200 dark:border-gray-700 overflow-hidden divide-y divide-slate-100 dark:divide-gray-700">
          {optionalKeys.map((key) => {
            const on = enabled?.includes(key) ?? false;
            const fromPlan = planFeatures.includes(key);
            const meta = FEATURE_META[key];
            return (
              <div key={key} className="flex items-center justify-between px-4 py-3 bg-white dark:bg-gray-800">
                <div className="min-w-0 mr-4">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-slate-800 dark:text-white">{meta.label}</p>
                    {fromPlan && (
                      <span className="text-[10px] font-semibold text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/30 px-1.5 py-0.5 rounded-full">Plan</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 dark:text-gray-500 mt-0.5">{meta.description}</p>
                </div>
                <button
                  onClick={() => toggle(key)}
                  className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors ${on ? "bg-violet-600" : "bg-slate-200 dark:bg-gray-600"}`}
                >
                  <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? "translate-x-4" : "translate-x-0"}`} />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={save}
          disabled={saving}
          className="flex items-center gap-2 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-50 px-4 py-2.5 text-sm font-medium text-white transition-colors"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
          {saving ? "Guardando…" : "Guardar para esta clínica"}
        </button>
        <button
          onClick={applyToAll}
          disabled={applyingAll}
          className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-900/20 dark:hover:bg-amber-900/40 disabled:opacity-50 px-4 py-2.5 text-sm font-medium text-amber-800 dark:text-amber-300 transition-colors"
        >
          {applyingAll ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          {applyingAll ? "Aplicando…" : "Dejar por defecto en todas las cuentas"}
        </button>
        {saved && <span className="text-xs text-emerald-600 dark:text-emerald-400">¡Guardado!</span>}
        {appliedAll && <span className="text-xs text-emerald-600 dark:text-emerald-400">¡Aplicado a todas las cuentas!</span>}
        {error && <span className="text-xs text-red-500">{error}</span>}
      </div>

      {/* Coming soon */}
      <div>
        <p className="text-xs font-semibold text-slate-400 dark:text-gray-500 uppercase tracking-wide mb-2">Próximamente</p>
        <div className="rounded-xl border border-slate-200 dark:border-gray-700 overflow-hidden divide-y divide-slate-100 dark:divide-gray-700">
          {Object.entries(FEATURE_META_COMING_SOON).map(([key, meta]) => (
            <div key={key} className="flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-gray-700/40 opacity-60">
              <div className="min-w-0 mr-4">
                <p className="text-sm font-medium text-slate-600 dark:text-gray-300">{meta.label}</p>
                <p className="text-xs text-slate-400 dark:text-gray-500 mt-0.5">{meta.description}</p>
              </div>
              <span className="text-xs font-semibold text-slate-400 dark:text-gray-500 bg-slate-100 dark:bg-gray-700 px-2 py-0.5 rounded-full">En desarrollo</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-blue-100 bg-blue-50 dark:border-blue-800/30 dark:bg-blue-900/20 px-4 py-3 text-xs text-blue-700 dark:text-blue-400">
        La cuenta <strong>admin@smileos.ni</strong> siempre ve todos los features sin importar esta configuración.
      </div>
    </div>
  );
}

// ─── CopiarSetupTab ───────────────────────────────────────────────────────────

function CopiarSetupTab({
  clinicId,
  secret,
  allClinics,
}: {
  clinicId: string;
  secret: string;
  allClinics: ClinicRow[];
}) {
  const [sourceId, setSourceId] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ products_copied: number; treatments_copied: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const options = allClinics.filter((c) => c.id !== clinicId);

  async function handleCopy() {
    if (!sourceId) return;
    setLoading(true);
    setResult(null);
    setError(null);
    try {
      const { data } = await api(secret).post(
        `/api/v1/admin/clinics/${clinicId}/copy-from/${sourceId}`
      );
      setResult(data.data);
    } catch (e: unknown) {
      const msg =
        (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        "Error al copiar el setup.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  const sourceName = allClinics.find((c) => c.id === sourceId)?.display_name;

  return (
    <div className="p-6 space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-slate-800 dark:text-white mb-1">
          Copiar setup desde otra clínica
        </h3>
        <p className="text-xs text-slate-500 dark:text-gray-400 leading-relaxed">
          Copia todos los <strong>productos</strong> (inventario) y{" "}
          <strong>tratamientos de costos</strong> de la clínica seleccionada a esta clínica.
          Los datos existentes <em>no</em> se borran — solo se agregan los nuevos.
        </p>
      </div>

      <div className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800/40 dark:bg-amber-900/20 px-4 py-3 text-xs text-amber-700 dark:text-amber-400">
        <AlertTriangle size={13} className="inline mr-1.5 -mt-0.5" />
        Esta acción no se puede deshacer. Revisa que estés copiando a la clínica correcta.
      </div>

      <div className="space-y-2">
        <label className="block text-xs font-medium text-slate-600 dark:text-gray-300">
          Clínica origen
        </label>
        <select
          value={sourceId}
          onChange={(e) => { setSourceId(e.target.value); setResult(null); setError(null); }}
          className="w-full rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-slate-800 dark:text-white focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-100"
        >
          <option value="">Seleccionar clínica…</option>
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.display_name} — {c.owner_email ?? c.slug}
            </option>
          ))}
        </select>
      </div>

      {sourceId && (
        <div className="rounded-lg border border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-900 px-4 py-3 text-xs text-slate-600 dark:text-gray-400">
          Se copiarán todos los productos e inventario y tratamientos de costos de{" "}
          <span className="font-semibold text-slate-800 dark:text-white">{sourceName}</span>{" "}
          a esta clínica.
        </div>
      )}

      <button
        onClick={handleCopy}
        disabled={!sourceId || loading}
        className="flex items-center gap-2 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-medium text-white transition-colors"
      >
        {loading ? <Loader2 size={15} className="animate-spin" /> : <Copy size={15} />}
        {loading ? "Copiando…" : "Copiar Setup"}
      </button>

      {result && (
        <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-800/40 dark:bg-emerald-900/20 px-4 py-3">
          <CheckCircle2 size={16} className="mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div className="text-xs text-emerald-700 dark:text-emerald-400">
            <p className="font-semibold mb-0.5">Setup copiado correctamente</p>
            <p>
              {result.products_copied} producto{result.products_copied !== 1 ? "s" : ""} y{" "}
              {result.treatments_copied} tratamiento{result.treatments_copied !== 1 ? "s" : ""} agregados.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-800/40 dark:bg-red-900/20 px-4 py-3 text-xs text-red-600 dark:text-red-400">
          <AlertTriangle size={13} className="inline mr-1.5 -mt-0.5" />
          {error}
        </div>
      )}
    </div>
  );
}

// ─── Main Admin Page ──────────────────────────────────────────────────────────

// ─── Soporte: bandeja de mensajes de las clínicas ─────────────────────────────

interface SupportThread {
  clinic_id: string; clinic_name: string; plan: string; last_at: string;
  last_sender: string | null; last_body: string; unread: number;
}
interface SupportMsg {
  id: string; sender: "clinic" | "admin"; kind: string; body: string; author: string | null; created_at: string | null;
}

const SUPPORT_KIND: Record<string, string> = { ayuda: "Ayuda", peticion: "Petición", problema: "Problema", respuesta: "" };

function SupportInbox({ secret, onUnread }: { secret: string; onUnread: (n: number) => void }) {
  const [threads, setThreads] = useState<SupportThread[]>([]);
  const [active, setActive] = useState<SupportThread | null>(null);
  const [msgs, setMsgs] = useState<SupportMsg[]>([]);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadThreads = useCallback(async () => {
    try {
      const { data } = await api(secret).get("/api/v1/admin/support/threads");
      setThreads(data.data.threads);
      onUnread(data.data.total_unread);
    } catch {
      setError("No se pudieron cargar los mensajes.");
    }
  }, [secret, onUnread]);

  const loadMsgs = useCallback(async (clinicId: string) => {
    const { data } = await api(secret).get(`/api/v1/admin/support/clinics/${clinicId}/messages`);
    setMsgs(data.data);
    await api(secret).post(`/api/v1/admin/support/clinics/${clinicId}/read`);
  }, [secret]);

  useEffect(() => {
    loadThreads();
    const t = setInterval(loadThreads, 30_000);
    return () => clearInterval(t);
  }, [loadThreads]);

  useEffect(() => {
    if (!active) return;
    loadMsgs(active.clinic_id).then(loadThreads);
    const t = setInterval(() => loadMsgs(active.clinic_id), 15_000);
    return () => clearInterval(t);
  }, [active, loadMsgs, loadThreads]);

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!active || !reply.trim()) return;
    setSending(true);
    try {
      await api(secret).post(`/api/v1/admin/support/clinics/${active.clinic_id}/messages`, { body: reply.trim() });
      setReply("");
      await loadMsgs(active.clinic_id);
      await loadThreads();
    } catch {
      setError("No se pudo enviar la respuesta.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mb-6 grid min-h-[360px] grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-gray-700 dark:bg-gray-800 md:grid-cols-[280px_1fr]">
      <div className="max-h-[480px] overflow-y-auto border-b border-slate-100 dark:border-gray-700 md:border-b-0 md:border-r">
        {threads.length === 0 ? (
          <p className="p-4 text-sm text-slate-400">Todavía no hay mensajes de clínicas.</p>
        ) : (
          threads.map((t) => (
            <button
              key={t.clinic_id}
              onClick={() => setActive(t)}
              className={`block w-full border-b border-slate-50 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:border-gray-700 dark:hover:bg-gray-700/50 ${
                active?.clinic_id === t.clinic_id ? "bg-violet-50 dark:bg-gray-700/60" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold text-slate-800 dark:text-white">{t.clinic_name}</span>
                {t.unread > 0 && (
                  <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">{t.unread}</span>
                )}
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-gray-400">
                {t.last_sender === "admin" ? "Tú: " : ""}{t.last_body}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-400">{formatDistanceToNow(parseISO(t.last_at), { addSuffix: true, locale: es })}</p>
            </button>
          ))
        )}
      </div>

      <div className="flex max-h-[480px] flex-col">
        {!active ? (
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-slate-400">Elige una conversación.</div>
        ) : (
          <>
            <div className="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:border-gray-700 dark:text-white">
              {active.clinic_name} <PlanBadge plan={active.plan} />
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {msgs.map((m) => (
                <div key={m.id} className={`flex ${m.sender === "admin" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm ${
                    m.sender === "admin" ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-800 dark:bg-gray-700 dark:text-gray-100"
                  }`}>
                    <div className={`mb-0.5 text-[10px] font-semibold uppercase ${m.sender === "admin" ? "text-white/70" : "text-slate-400"}`}>
                      {m.sender === "admin" ? "Tú" : [m.author, SUPPORT_KIND[m.kind]].filter(Boolean).join(" · ")}
                    </div>
                    <p className="whitespace-pre-wrap break-words">{m.body}</p>
                    {m.created_at && (
                      <div className={`mt-1 text-[10px] ${m.sender === "admin" ? "text-white/60" : "text-slate-400"}`}>
                        {format(parseISO(m.created_at), "d MMM, h:mm a", { locale: es })}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={sendReply} className="flex gap-2 border-t border-slate-100 p-3 dark:border-gray-700">
              <textarea
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                rows={2}
                maxLength={2000}
                placeholder="Escribe tu respuesta…"
                className="flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-100 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={sending || !reply.trim()}
                className="self-end rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
              >
                Responder
              </button>
            </form>
          </>
        )}
        {error && <p className="px-4 pb-2 text-xs text-red-500">{error}</p>}
      </div>
    </div>
  );
}

export default function AdminPage() {
  const [secret, setSecret] = useState<string | null>(
    typeof window !== "undefined" ? sessionStorage.getItem("admin_secret") : null
  );
  const [clinics, setClinics] = useState<ClinicRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<ClinicRow | null>(null);
  const [search, setSearch] = useState("");
  const [sentryMsg, setSentryMsg] = useState<string | null>(null);
  const [showInbox, setShowInbox] = useState(false);
  const [supportUnread, setSupportUnread] = useState(0);

  // Contador de mensajes sin leer (también con la bandeja cerrada)
  useEffect(() => {
    if (!secret) return;
    const check = () =>
      api(secret).get("/api/v1/admin/support/unread").then((r) => setSupportUnread(r.data.data.unread)).catch(() => {});
    check();
    const t = setInterval(check, 60_000);
    return () => clearInterval(t);
  }, [secret]);

  // Provoca un error a propósito en el servidor para comprobar que Sentry recibe el aviso
  async function testSentry(s: string) {
    setSentryMsg("Enviando…");
    try {
      await api(s).get("/api/v1/admin/sentry-test");
      setSentryMsg("El servidor no devolvió error (¿ruta no disponible?).");
    } catch (e) {
      const status = (e as { response?: { status?: number } })?.response?.status;
      setSentryMsg(
        status === 500
          ? "Error de prueba enviado. Revisa Issues en Sentry (smileos-backend) en unos segundos."
          : status === 403
            ? "Clave de administrador incorrecta."
            : `Respuesta inesperada (${status ?? "sin conexión"}).`,
      );
    }
  }

  function handleAuth(s: string) {
    sessionStorage.setItem("admin_secret", s);
    setSecret(s);
    loadClinics(s);
  }

  async function loadClinics(s: string) {
    setLoading(true);
    try {
      const { data } = await api(s).get("/api/v1/admin/clinics");
      setClinics(data.data);
    } finally {
      setLoading(false);
    }
  }

  if (!secret) {
    return <SecretGate onAuth={handleAuth} />;
  }

  if (clinics.length === 0 && !loading) {
    loadClinics(secret);
  }

  const filtered = clinics.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.owner_email?.toLowerCase().includes(search.toLowerCase()) ||
      c.slug.toLowerCase().includes(search.toLowerCase())
  );

  function handlePlanChanged(id: string, plan: string, expiresAt?: string | null) {
    const patch = expiresAt !== undefined ? { plan, plan_expires_at: expiresAt } : { plan };
    setClinics((prev) => prev.map((c) => c.id === id ? { ...c, ...patch } : c));
    if (selected?.id === id) setSelected((p) => p ? { ...p, ...patch } : p);
  }

  return (
    <div className="min-h-screen">
      {/* Header */}
      <div className="border-b border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-6 py-4">
        <div className="flex items-center justify-between max-w-7xl mx-auto">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-600">
              <ShieldCheck size={16} className="text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-800 dark:text-white">SmileOS Admin</h1>
              <p className="text-xs text-slate-400 dark:text-gray-500">Panel de plataforma</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-3 rounded-lg bg-slate-50 dark:bg-gray-900 border border-slate-100 dark:border-gray-700 px-3 py-1.5">
              <Building2 size={14} className="text-slate-400" />
              <span className="text-sm font-medium text-slate-700 dark:text-gray-300">{clinics.length} clínicas</span>
            </div>
            <button
              onClick={() => setShowInbox((v) => !v)}
              className="relative flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors"
            >
              Mensajes
              {supportUnread > 0 && (
                <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">{supportUnread}</span>
              )}
            </button>
            <button
              onClick={() => loadClinics(secret)}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-700 transition-colors"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              Actualizar
            </button>
            <button
              onClick={() => testSentry(secret)}
              className="rounded-lg px-3 py-2 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-700 transition-colors"
              title="Provoca un error de prueba para comprobar el monitoreo"
            >
              Probar Sentry
            </button>
            <button
              onClick={() => { sessionStorage.removeItem("admin_secret"); setSecret(null); }}
              className="text-xs text-slate-400 hover:text-red-500 transition-colors"
            >
              Salir
            </button>
          </div>
        </div>
      </div>

      {sentryMsg && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border-b border-amber-100 dark:border-amber-800 px-6 py-2 text-xs text-amber-800 dark:text-amber-300 text-center">
          {sentryMsg}
        </div>
      )}

      {/* Content */}
      <div className="max-w-7xl mx-auto px-6 py-6">
        {showInbox && <SupportInbox secret={secret} onUnread={setSupportUnread} />}
        {/* Search */}
        <div className="mb-4">
          <input
            type="search"
            placeholder="Buscar clínica por nombre, email o slug…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-800 px-4 py-2.5 text-sm text-slate-800 dark:text-white placeholder-slate-400 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-100"
          />
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 size={32} className="animate-spin text-slate-300" />
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-gray-900 border-b border-slate-100 dark:border-gray-700">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">Clínica</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">Plan</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">
                    <Users size={12} className="inline mr-1" />Pacientes
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">
                    <UserCheck size={12} className="inline mr-1" />Usuarios
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">Propietario</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">Registro</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wide">Última conexión</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-gray-700">
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 text-center text-sm text-slate-400 dark:text-gray-500">
                      No se encontraron clínicas
                    </td>
                  </tr>
                )}
                {filtered.map((clinic) => (
                  <tr
                    key={clinic.id}
                    className="hover:bg-slate-50 dark:hover:bg-gray-700/30 transition-colors cursor-pointer"
                    onClick={() => setSelected(clinic)}
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-800 dark:text-white">{clinic.display_name}</p>
                      <p className="text-xs text-slate-400 dark:text-gray-500 mt-0.5">/{clinic.slug}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col gap-0.5">
                        <PlanBadge plan={clinic.plan} />
                        {clinic.plan_expires_at && (
                          <span className={`text-[10px] ${
                            differenceInDays(parseISO(clinic.plan_expires_at), new Date()) < 0
                              ? "font-semibold text-red-600"
                              : differenceInDays(parseISO(clinic.plan_expires_at), new Date()) <= 7
                              ? "font-semibold text-amber-600"
                              : "text-slate-400 dark:text-gray-500"
                          }`}>
                            {differenceInDays(parseISO(clinic.plan_expires_at), new Date()) < 0 ? "Venció" : "Vence"} {format(parseISO(clinic.plan_expires_at), "d MMM yy", { locale: es })}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-center text-slate-600 dark:text-gray-400 font-medium">{clinic.patient_count}</td>
                    <td className="px-4 py-3.5 text-center text-slate-600 dark:text-gray-400">{clinic.user_count}</td>
                    <td className="px-4 py-3.5 text-slate-500 dark:text-gray-400 text-xs">{clinic.owner_email ?? "—"}</td>
                    <td className="px-4 py-3.5 text-slate-400 dark:text-gray-500 text-xs whitespace-nowrap">
                      {format(parseISO(clinic.created_at), "d MMM yyyy", { locale: es })}
                    </td>
                    <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                      {clinic.last_seen_at ? (
                        <span
                          title={format(parseISO(clinic.last_seen_at), "d MMM yyyy, HH:mm", { locale: es })}
                          className={
                            differenceInDays(new Date(), parseISO(clinic.last_seen_at)) <= 7
                              ? "text-green-600 dark:text-green-400"
                              : differenceInDays(new Date(), parseISO(clinic.last_seen_at)) <= 30
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-slate-400 dark:text-gray-500"
                          }
                        >
                          {formatDistanceToNow(parseISO(clinic.last_seen_at), { addSuffix: true, locale: es })}
                        </span>
                      ) : (
                        <span className="text-slate-300 dark:text-gray-600">Nunca</span>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-slate-300">
                      <ChevronDown size={14} className="-rotate-90" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <ClinicDrawer
          clinic={selected}
          secret={secret}
          allClinics={clinics}
          onClose={() => setSelected(null)}
          onPlanChanged={handlePlanChanged}
        />
      )}
    </div>
  );
}
