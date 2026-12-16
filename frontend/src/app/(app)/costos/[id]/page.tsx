"use client";

import { useCostosClipboard } from "@/stores/costos-clipboard.store";
import { use, useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Edit2,
  Check,
  X,
  Plus,
  Trash2,
  Clock,
  DollarSign,
  Package,
  AlertCircle,
  Merge,
  MoveRight,
  Copy,
  ClipboardPaste,
  GripVertical,
  Link2,
  Layers,
  Palette,
  FolderPlus,
} from "lucide-react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { MaterialUsage } from "@/types/costos";
import {
  useCostTreatments,
  useCostProducts,
  useFixedCosts,
  useUpdateCostTreatment,
  useAddCostAppointment,
  useDeleteCostAppointment,
  useDuplicateCostAppointment,
  useMergeCostAppointments,
  useUpdateCostAppointment,
  useReorderCostAppointments,
  ApiProduct,
  ApiTreatment,
  ApiAppointment,
  ApiMaterial,
} from "@/hooks/useCostos";
import {
  calculateTreatmentCosts,
  fmtC,
  apiProductToProduct,
  apiTreatmentToTreatment,
} from "@/lib/costos-utils";
import { normalizeSearch, useEscapeKey } from "@/lib/utils";
import { categoryLabel, categoryColor } from "@/types/costos";
import CostSummaryBar from "@/components/costos/CostSummaryBar";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { MATERIAL_COLORS, materialColor, type MaterialColorId } from "@/lib/material-colors";

// ─── Alt Group Helpers ────────────────────────────────────────────────────────

const ALT_GROUP_COLORS: Record<string, string> = {
  A: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 border border-orange-200 dark:border-orange-700",
  B: "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400 border border-violet-200 dark:border-violet-700",
  C: "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400 border border-teal-200 dark:border-teal-700",
  D: "bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400 border border-pink-200 dark:border-pink-700",
  E: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400 border border-yellow-200 dark:border-yellow-700",
  F: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-200 dark:border-blue-700",
  G: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border border-red-200 dark:border-red-700",
  H: "bg-lime-100 text-lime-700 dark:bg-lime-900/30 dark:text-lime-400 border border-lime-200 dark:border-lime-700",
  I: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400 border border-cyan-200 dark:border-cyan-700",
  J: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400 border border-rose-200 dark:border-rose-700",
};
const ALT_GROUP_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];

function altGroupColor(g: string) {
  return ALT_GROUP_COLORS[g] ?? "bg-slate-100 text-slate-600 border border-slate-200";
}

// ─── Edit Treatment Settings Panel ────────────────────────────────────────────

function TreatmentSettings({
  treatment,
  globalFixedCost,
  numAppointments,
  calculatedPrice,
  onUpdate,
}: {
  treatment: ApiTreatment;
  globalFixedCost?: number;
  numAppointments: number;
  calculatedPrice: number;
  onUpdate: (data: Partial<Omit<ApiTreatment, "id" | "appointments">>) => void;
}) {
  const [open, setOpen] = useState(false);
  const fixedPerCita = treatment.fixed_costs;
  const totalFijo = fixedPerCita * Math.max(numAppointments, 1);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-gray-700 transition-colors"
      >
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-gray-300">
          <DollarSign size={15} className="text-slate-400 dark:text-gray-500" />
          Honorarios y configuración de precio
        </div>
        {open ? (
          <ChevronUp size={15} className="text-slate-400 dark:text-gray-500" />
        ) : (
          <ChevronDown size={15} className="text-slate-400 dark:text-gray-500" />
        )}
      </button>
      {open && (
        <div className="border-t border-slate-100 dark:border-gray-700 px-5 py-4 space-y-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-medium text-slate-500 dark:text-gray-400 block mb-1.5">
                Tarifa/hora (C$)
              </label>
              <input
                type="number"
                className="w-full rounded-lg border border-slate-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                defaultValue={treatment.professional_fee_per_hour}
                onBlur={(e) =>
                  onUpdate({ professional_fee_per_hour: parseFloat(e.target.value) || 192 })
                }
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500 dark:text-gray-400 block mb-1.5">
                Total de horas
              </label>
              <input
                type="number"
                step="0.5"
                className="w-full rounded-lg border border-slate-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                defaultValue={treatment.total_hours}
                onBlur={(e) =>
                  onUpdate({ total_hours: parseFloat(e.target.value) || 1 })
                }
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500 dark:text-gray-400 block mb-1.5">
                Margen clínica (%)
              </label>
              <input
                type="number"
                className="w-full rounded-lg border border-slate-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                defaultValue={treatment.clinic_margin_pct * 100}
                onBlur={(e) =>
                  onUpdate({ clinic_margin_pct: (parseFloat(e.target.value) || 15) / 100 })
                }
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-500 dark:text-gray-400 block mb-1.5">
              Costo fijo por cita (C$)
            </label>
            <input
              key={treatment.fixed_costs}
              type="number"
              step="0.01"
              min="0"
              className="w-full rounded-lg border border-slate-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              defaultValue={fixedPerCita}
              onBlur={(e) => onUpdate({ fixed_costs: parseFloat(e.target.value) || 0 })}
            />
            {numAppointments > 1 && (
              <p className="mt-1.5 text-xs text-slate-500 dark:text-gray-400">
                Total costos fijos: <span className="font-semibold text-slate-700 dark:text-gray-300">C$ {totalFijo.toFixed(2)}</span>
                <span className="ml-1 text-slate-400 dark:text-gray-500">({numAppointments} citas × C$ {fixedPerCita.toFixed(2)})</span>
              </p>
            )}
            {globalFixedCost !== undefined && Math.abs(globalFixedCost - fixedPerCita) > 0.01 && (
              <p className="mt-1 text-xs text-slate-400 dark:text-gray-500">
                Referencia global: C$ {globalFixedCost.toFixed(2)}/cita —{" "}
                <button
                  type="button"
                  className="underline hover:text-slate-600 dark:hover:text-gray-300"
                  onClick={() => onUpdate({ fixed_costs: globalFixedCost })}
                >
                  Restaurar
                </button>
              </p>
            )}
          </div>

          <div>
            <label className="text-xs font-medium text-slate-500 dark:text-gray-400 block mb-1.5">
              Precio sugerido al paciente (C$) — dejar vacío para usar el calculado
            </label>
            <input
              type="number"
              className="w-full rounded-lg border border-slate-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              defaultValue={treatment.suggested_price ?? Math.round(calculatedPrice)}
              placeholder="(usar precio calculado automáticamente)"
              onBlur={(e) =>
                onUpdate({ suggested_price: e.target.value ? parseFloat(e.target.value) : null })
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Add Material Modal ───────────────────────────────────────────────────────

function AddMaterialModal({
  products,
  apt,
  onUpdateApt,
  onClose,
  targetPhase,
}: {
  products: ApiProduct[];
  apt: ApiAppointment;
  onUpdateApt: (data: { materials: ApiMaterial[] }) => void;
  onClose: () => void;
  targetPhase?: string | null;
}) {
  useEscapeKey(onClose);
  const [search, setSearch] = useState("");
  // productId → qty string
  const [pending, setPending] = useState<Map<string, string>>(new Map());

  const existingIds = new Set(apt.materials.map((m) => m.productId));
  const filtered = products
    .filter((p) => !existingIds.has(p.id))
    .filter((p) => normalizeSearch(p.name).includes(normalizeSearch(search)));

  function toggleProduct(id: string) {
    setPending((prev) => {
      const next = new Map(prev);
      next.has(id) ? next.delete(id) : next.set(id, "1");
      return next;
    });
  }

  function setQty(id: string, val: string) {
    setPending((prev) => {
      const next = new Map(prev);
      next.set(id, val);
      return next;
    });
  }

  function handleAdd() {
    if (pending.size === 0) return;
    const newMaterials = Array.from(pending.entries()).map(([productId, q]) => ({
      productId,
      quantity: parseFloat(q) || 1,
      ...(targetPhase !== undefined ? { phase: targetPhase } : {}),
    }));
    onUpdateApt({ materials: [...apt.materials, ...newMaterials] });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl bg-white dark:bg-gray-800 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-gray-700 px-6 py-4">
          <div>
            <h2 className="font-semibold text-slate-800 dark:text-white">Agregar materiales</h2>
            {targetPhase ? (
              <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-0.5 flex items-center gap-1">
                <Layers size={10} /> Fase: {targetPhase}
              </p>
            ) : pending.size > 0 ? (
              <p className="text-xs text-blue-600 dark:text-blue-400 mt-0.5">{pending.size} seleccionado{pending.size !== 1 ? "s" : ""}</p>
            ) : null}
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 dark:text-gray-500 hover:bg-slate-100 dark:hover:bg-gray-700">
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto px-6 py-4 space-y-3">
          <Input
            placeholder="Buscar producto..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
          <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200 dark:border-gray-600 divide-y divide-slate-100 dark:divide-gray-700">
            {filtered.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-slate-400 dark:text-gray-500">Sin resultados</p>
            )}
            {filtered.map((p) => {
              const isSelected = pending.has(p.id);
              return (
                <div
                  key={p.id}
                  className={`flex items-center gap-3 px-4 py-3 transition-colors ${isSelected ? "bg-blue-50 dark:bg-blue-900/20" : "hover:bg-slate-50 dark:hover:bg-gray-700/50"}`}
                >
                  <button
                    onClick={() => toggleProduct(p.id)}
                    className="flex flex-1 items-center gap-3 text-left min-w-0"
                  >
                    <div className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${isSelected ? "border-blue-500 bg-blue-500" : "border-slate-300 dark:border-gray-600"}`}>
                      {isSelected && <Check size={10} className="text-white" strokeWidth={3} />}
                    </div>
                    <div className="min-w-0">
                      <p className={`text-sm font-medium truncate ${isSelected ? "text-blue-700 dark:text-blue-400" : "text-slate-700 dark:text-gray-300"}`}>{p.name}</p>
                      <p className="text-xs text-slate-400 dark:text-gray-500">{fmtC(p.unit_price)} / {p.portion_description}</p>
                    </div>
                  </button>
                  {isSelected && (
                    <input
                      type="number"
                      min={0.1}
                      step={0.5}
                      value={pending.get(p.id) ?? "1"}
                      onChange={(e) => setQty(p.id, e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      className="w-20 shrink-0 rounded-lg border border-slate-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-2 py-1.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex gap-3 border-t border-slate-100 dark:border-gray-700 px-6 py-4">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancelar
          </Button>
          <Button className="flex-1" onClick={handleAdd} disabled={pending.size === 0}>
            Agregar{pending.size > 0 ? ` (${pending.size})` : ""}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Add By Category Modal ────────────────────────────────────────────────────

function AddByCategoryModal({
  products,
  apt,
  onUpdateApt,
  onClose,
}: {
  products: ApiProduct[];
  apt: ApiAppointment;
  onUpdateApt: (data: { materials: ApiMaterial[] }) => void;
  onClose: () => void;
}) {
  useEscapeKey(onClose);
  const existingIds = new Set(apt.materials.map((m) => m.productId));
  const available = products.filter((p) => !existingIds.has(p.id));

  const uniqueCats = [...new Set(available.map((p) => p.category))];
  const byCategory = uniqueCats.map((cat) => ({
    cat,
    label: categoryLabel(cat),
    items: available.filter((p) => p.category === cat),
  }));

  function handleAddCategory(cat: string) {
    const toAdd = available.filter((p) => p.category === cat);
    onUpdateApt({ materials: [...apt.materials, ...toAdd.map((p) => ({ productId: p.id, quantity: 1 }))] });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-md flex-col rounded-2xl bg-white dark:bg-gray-800 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-gray-700 px-6 py-4">
          <div>
            <h2 className="font-semibold text-slate-800 dark:text-white">Agregar por categoría</h2>
            <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">Selecciona una categoría para agregar todos sus productos</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 dark:text-gray-500 hover:bg-slate-100 dark:hover:bg-gray-700">
            <X size={16} />
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto px-6 py-4">
          {byCategory.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400 dark:text-gray-500">Todos los productos ya están en esta cita</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {byCategory.map(({ cat, label, items }) => (
                <button
                  key={cat}
                  onClick={() => handleAddCategory(cat)}
                  className="flex flex-col items-start gap-1.5 rounded-xl border border-slate-200 dark:border-gray-600 px-4 py-3 text-left hover:border-blue-300 dark:hover:border-blue-700 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
                >
                  <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${categoryColor(cat)}`}>
                    {label}
                  </span>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    {items.length} producto{items.length !== 1 ? "s" : ""}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-slate-100 dark:border-gray-700 px-6 py-4">
          <Button variant="secondary" className="w-full" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Merge Appointment Modal ──────────────────────────────────────────────────

function MergeAppointmentModal({
  targetAppointmentId,
  appointments,
  products,
  onMerge,
  onClose,
}: {
  targetAppointmentId: string;
  appointments: ApiAppointment[];
  products: ApiProduct[];
  onMerge: (sourceId: string) => void;
  onClose: () => void;
}) {
  useEscapeKey(onClose);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const target = appointments.find((a) => a.id === targetAppointmentId);
  const others = appointments.filter((a) => a.id !== targetAppointmentId);

  function handleMerge() {
    if (!selectedId) return;
    onMerge(selectedId);
    onClose();
  }

  function materialCost(apt: ApiAppointment) {
    return apt.materials.reduce((sum, m) => {
      const p = products.find((p) => p.id === m.productId);
      return sum + (p ? p.unit_price * m.quantity : 0);
    }, 0);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-md flex-col rounded-2xl bg-white dark:bg-gray-800 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-gray-700 px-6 py-4">
          <div>
            <h2 className="font-semibold text-slate-800 dark:text-white">Fusionar cita</h2>
            <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
              Los materiales de la cita seleccionada se absorberán en{" "}
              <span className="font-medium text-slate-700 dark:text-gray-300">Cita {target?.number}</span>
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 dark:text-gray-500 hover:bg-slate-100 dark:hover:bg-gray-700">
            <X size={16} />
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto px-6 py-4 space-y-2">
          {others.length === 0 && (
            <p className="py-6 text-center text-sm text-slate-400 dark:text-gray-500">No hay otras citas para fusionar</p>
          )}
          {others.map((apt) => (
            <button
              key={apt.id}
              onClick={() => setSelectedId(apt.id)}
              className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors ${
                selectedId === apt.id ? "border-blue-400 bg-blue-50 dark:bg-blue-900/20 dark:border-blue-600" : "border-slate-200 dark:border-gray-600 hover:bg-slate-50 dark:hover:bg-gray-700"
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-200 dark:bg-gray-700 text-xs font-bold text-slate-600 dark:text-gray-300">
                  {apt.number}
                </div>
                <div>
                  <p className="font-medium text-slate-700 dark:text-gray-300 text-sm">{apt.name}</p>
                  <p className="text-xs text-slate-400 dark:text-gray-500">
                    {apt.materials.length} materiales · {fmtC(materialCost(apt))}
                  </p>
                </div>
              </div>
              {selectedId === apt.id && <Check size={15} className="text-blue-600 shrink-0" />}
            </button>
          ))}
        </div>

        {selectedId && (
          <div className="border-t border-slate-100 dark:border-gray-700 bg-amber-50 dark:bg-amber-900/20 px-6 py-3">
            <p className="text-xs text-amber-700 dark:text-amber-400">
              La cita seleccionada desaparecerá y sus materiales se sumarán a la Cita {target?.number}. Esta acción no se puede deshacer.
            </p>
          </div>
        )}

        <div className="flex gap-3 border-t border-slate-100 dark:border-gray-700 px-6 py-4">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancelar
          </Button>
          <Button className="flex-1" onClick={handleMerge} disabled={!selectedId}>
            Fusionar
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Sortable Material Row ────────────────────────────────────────────────────

function SortableMaterialRow({
  productId,
  rowIndex,
  product,
  quantity,
  total,
  altGroup,
  color,
  countsInCost,
  availableGroups,
  editQty,
  editQtyValue,
  onEditQtyStart,
  onEditQtyChange,
  onEditQtySave,
  onEditQtyCancel,
  onRemove,
  onSetAltGroup,
  onSetColor,
  isSelected,
  onToggleSelect,
  phase,
  allPhases,
  onSetPhase,
}: {
  productId: string;
  rowIndex: number;
  product: { id: string; name: string; unitPrice: number; category: string };
  quantity: number;
  total: number;
  altGroup: string | null;
  color: string | null;
  countsInCost: boolean;
  availableGroups: string[];
  editQty: string | null;
  editQtyValue: string;
  onEditQtyStart: () => void;
  onEditQtyChange: (v: string) => void;
  onEditQtySave: () => void;
  onEditQtyCancel: () => void;
  onRemove: () => void;
  onSetAltGroup: (g: string | null) => void;
  onSetColor: (c: string | null) => void;
  isSelected: boolean;
  onToggleSelect: (shiftKey: boolean) => void;
  phase: string | null;
  allPhases: string[];
  onSetPhase: (p: string | null) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: productId });
  const [groupOpen, setGroupOpen] = useState(false);
  const [phaseOpen, setPhaseOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const [phaseMenuStyle, setPhaseMenuStyle] = useState<React.CSSProperties>({});
  const groupBtnRef = useRef<HTMLButtonElement>(null);
  const phaseBtnRef = useRef<HTMLButtonElement>(null);
  const [colorOpen, setColorOpen] = useState(false);
  const [colorMenuStyle, setColorMenuStyle] = useState<React.CSSProperties>({});
  const colorBtnRef = useRef<HTMLButtonElement>(null);
  const colorInfo = materialColor(color);

  const openColorMenu = useCallback(() => {
    if (colorBtnRef.current) {
      const rect = colorBtnRef.current.getBoundingClientRect();
      const openUpward = window.innerHeight - rect.bottom < 120;
      setColorMenuStyle({
        position: "fixed",
        ...(openUpward ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
        right: window.innerWidth - rect.right,
        zIndex: 9999,
      });
    }
    setColorOpen(true);
  }, []);

  const openGroupMenu = useCallback(() => {
    if (groupBtnRef.current) {
      const rect = groupBtnRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      // Alto aproximado: título + grupos existentes + "Nuevo grupo" + "Quitar del grupo"
      const needed = 40 + (availableGroups.length + 2) * 38;
      const openUpward = spaceBelow < needed && spaceAbove > spaceBelow;
      setMenuStyle({
        position: "fixed",
        ...(openUpward
          ? { bottom: window.innerHeight - rect.top + 4 }
          : { top: rect.bottom + 4 }),
        right: window.innerWidth - rect.right,
        // Si no cabe completo, el menú se achica y permite desplazarse dentro de él
        maxHeight: Math.max(120, openUpward ? spaceAbove : spaceBelow),
        zIndex: 9999,
      });
    }
    setGroupOpen(true);
  }, [availableGroups.length]);

  const openPhaseMenu = useCallback(() => {
    if (phaseBtnRef.current) {
      const rect = phaseBtnRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const needed = 40 + (allPhases.length + 1) * 38;
      const openUpward = spaceBelow < needed && spaceAbove > spaceBelow;
      setPhaseMenuStyle({
        position: "fixed",
        ...(openUpward
          ? { bottom: window.innerHeight - rect.top + 4 }
          : { top: rect.bottom + 4 }),
        right: window.innerWidth - rect.right,
        maxHeight: Math.max(120, openUpward ? spaceAbove : spaceBelow),
        zIndex: 9999,
      });
    }
    setPhaseOpen(true);
  }, [allPhases.length]);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const nextNewGroup = ALT_GROUP_LETTERS.find((l) => !availableGroups.includes(l)) ?? "A";

  return (
    <tr ref={setNodeRef} style={style} className={`group hover:bg-slate-50/50 dark:hover:bg-gray-700/30 ${!countsInCost ? "opacity-60" : ""} ${colorInfo ? `${colorInfo.row} border-l-4 ${colorInfo.border}` : ""} ${isSelected ? "bg-blue-50/60 dark:bg-blue-900/20" : ""}`}>
      <td className="pl-3 w-8 py-2.5" onClick={(e) => e.stopPropagation()}>
        <input
          type="checkbox"
          checked={isSelected}
          readOnly
          onClick={(e) => { e.stopPropagation(); onToggleSelect(e.shiftKey); }}
          className="rounded border-slate-300 dark:border-gray-500 text-blue-600 focus:ring-blue-500 focus:ring-offset-0 cursor-pointer"
        />
      </td>
      <td className="pr-1 py-2.5 w-5">
        <button
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing text-slate-300 dark:text-gray-600 hover:text-slate-500 dark:hover:text-gray-400 touch-none"
          tabIndex={-1}
        >
          <GripVertical size={14} />
        </button>
      </td>
      <td className="pl-2 pr-1 py-2.5 w-6 text-center text-xs font-medium text-slate-400 dark:text-gray-500 tabular-nums select-none">
        {rowIndex}
      </td>
      <td className="px-5 py-2.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          {colorInfo && <span title={colorInfo.label} className={`h-2.5 w-2.5 shrink-0 rounded-full ${colorInfo.dot}`} />}
          <p className={`font-medium text-sm ${countsInCost ? "text-slate-700 dark:text-gray-300" : "text-slate-400 dark:text-gray-500 line-through"}`}>
            {product.name}
          </p>
          {altGroup && (
            <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold ${altGroupColor(altGroup)}`}>
              Alt {altGroup}
              {!countsInCost && <span className="ml-1 opacity-60">(no cuenta)</span>}
            </span>
          )}
        </div>
        <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${categoryColor(product.category)}`}>
          {categoryLabel(product.category)}
        </span>
      </td>
      <td className="px-4 py-2.5 text-right text-slate-600 dark:text-gray-400">
        {fmtC(product.unitPrice)}
      </td>
      <td className="px-4 py-2.5 text-right">
        {editQty === productId ? (
          <div className="flex items-center justify-end gap-1">
            <input
              type="number"
              className="w-16 rounded border border-blue-400 dark:border-blue-500 dark:bg-gray-700 dark:text-white px-2 py-0.5 text-sm text-right focus:outline-none focus:ring-1 focus:ring-blue-500"
              value={editQtyValue}
              onChange={(e) => onEditQtyChange(e.target.value)}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") onEditQtySave();
                if (e.key === "Escape") onEditQtyCancel();
              }}
            />
            <button onClick={onEditQtySave} className="rounded p-0.5 text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20">
              <Check size={13} />
            </button>
          </div>
        ) : (
          <button
            onClick={onEditQtyStart}
            className="flex items-center justify-end gap-1 tabular-nums text-slate-700 dark:text-gray-300 hover:text-blue-600"
          >
            {quantity}
            <Edit2 size={10} className="text-slate-300 dark:text-gray-600 group-hover:text-slate-400 dark:group-hover:text-gray-400" />
          </button>
        )}
      </td>
      <td className={`px-5 py-2.5 text-right font-medium ${countsInCost ? "text-slate-800 dark:text-gray-200" : "text-slate-400 dark:text-gray-500 line-through"}`}>
        {fmtC(total)}
      </td>
      <td className="pr-3 text-center">
        <div className="hidden group-hover:flex items-center justify-end gap-0.5">
          {/* Botón de color */}
          <div className="relative">
            <button
              ref={colorBtnRef}
              title="Marcar con un color"
              onClick={() => colorOpen ? setColorOpen(false) : openColorMenu()}
              className="rounded p-1 transition-colors text-slate-300 hover:bg-slate-100 hover:text-slate-500"
            >
              {colorInfo ? <span className={`block h-3 w-3 rounded-full ${colorInfo.dot}`} /> : <Palette size={12} />}
            </button>
            {colorOpen && typeof window !== "undefined" && createPortal(
              <>
                <div className="fixed inset-0" style={{ zIndex: 9998 }} onClick={() => setColorOpen(false)} />
                <div style={colorMenuStyle} className="rounded-xl border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-800 shadow-lg p-2">
                  <p className="px-1 pb-1.5 text-[10px] font-semibold text-slate-400 dark:text-gray-500 uppercase tracking-wide">
                    Color
                  </p>
                  <div className="flex items-center gap-1.5">
                    {(Object.keys(MATERIAL_COLORS) as MaterialColorId[]).map((id) => (
                      <button
                        key={id}
                        title={MATERIAL_COLORS[id].label}
                        onClick={() => { onSetColor(id); setColorOpen(false); }}
                        className={`flex h-6 w-6 items-center justify-center rounded-full ${MATERIAL_COLORS[id].dot} ${color === id ? "ring-2 ring-offset-1 ring-slate-500" : "hover:scale-110"} transition-transform`}
                      >
                        {color === id && <Check size={12} className="text-white" />}
                      </button>
                    ))}
                  </div>
                  {color && (
                    <button
                      onClick={() => { onSetColor(null); setColorOpen(false); }}
                      className="mt-2 flex w-full items-center gap-1.5 rounded px-1 py-1 text-xs text-slate-500 hover:bg-slate-50 dark:hover:bg-gray-700"
                    >
                      <X size={11} /> Quitar color
                    </button>
                  )}
                </div>
              </>,
              document.body
            )}
          </div>
          {/* Botón de grupo alternativo */}
          <div className="relative">
            <button
              ref={groupBtnRef}
              title="Marcar como alternativa"
              onClick={() => groupOpen ? setGroupOpen(false) : openGroupMenu()}
              className={`rounded p-1 transition-colors ${altGroup ? altGroupColor(altGroup) : "text-slate-300 hover:bg-orange-50 hover:text-orange-500"}`}
            >
              <Link2 size={12} />
            </button>
            {groupOpen && typeof window !== "undefined" && createPortal(
              <>
                <div className="fixed inset-0" style={{ zIndex: 9998 }} onClick={() => setGroupOpen(false)} />
                <div style={menuStyle} className="min-w-[150px] rounded-xl border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-800 shadow-lg overflow-y-auto">
                <p className="px-3 py-1.5 text-[10px] font-semibold text-slate-400 dark:text-gray-500 uppercase tracking-wide border-b border-slate-100 dark:border-gray-700">
                  Grupo alternativo
                </p>
                {/* Grupos ya existentes */}
                {availableGroups.map((g) => (
                  <button key={g}
                    onClick={() => { onSetAltGroup(g); setGroupOpen(false); }}
                    className={`flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-gray-700 ${altGroup === g ? "font-semibold" : ""}`}
                  >
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${altGroupColor(g)}`}>Alt {g}</span>
                    {altGroup === g && <Check size={11} className="text-green-500 ml-auto" />}
                  </button>
                ))}
                {/* Nuevo grupo */}
                {!availableGroups.includes(nextNewGroup) || altGroup !== nextNewGroup ? (
                  <button
                    onClick={() => { onSetAltGroup(nextNewGroup); setGroupOpen(false); }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-sm text-slate-600 dark:text-gray-400 hover:bg-slate-50 dark:hover:bg-gray-700 border-t border-slate-100 dark:border-gray-700"
                  >
                    <Link2 size={11} />
                    Nuevo grupo {nextNewGroup}
                  </button>
                ) : null}
                {/* Quitar del grupo */}
                {altGroup && (
                  <button
                    onClick={() => { onSetAltGroup(null); setGroupOpen(false); }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 border-t border-slate-100 dark:border-gray-700"
                  >
                    <X size={11} />
                    Quitar del grupo
                  </button>
                )}
              </div>
              </>,
              document.body
            )}
          </div>
          {/* Botón de fase */}
          <div className="relative">
            <button
              ref={phaseBtnRef}
              title="Mover a fase"
              onClick={() => phaseOpen ? setPhaseOpen(false) : openPhaseMenu()}
              className={`rounded p-1 transition-colors ${phase ? "bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400" : "text-slate-300 hover:bg-indigo-50 hover:text-indigo-500"}`}
            >
              <Layers size={12} />
            </button>
            {phaseOpen && typeof window !== "undefined" && createPortal(
              <>
                <div className="fixed inset-0" style={{ zIndex: 9998 }} onClick={() => setPhaseOpen(false)} />
                <div style={phaseMenuStyle} className="min-w-[160px] rounded-xl border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-800 shadow-lg overflow-y-auto">
                  <p className="px-3 py-1.5 text-[10px] font-semibold text-slate-400 dark:text-gray-500 uppercase tracking-wide border-b border-slate-100 dark:border-gray-700">
                    Mover a fase
                  </p>
                  {allPhases.map((p) => (
                    <button key={p}
                      onClick={() => { onSetPhase(p); setPhaseOpen(false); }}
                      className={`flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-gray-700 ${phase === p ? "font-semibold text-indigo-600 dark:text-indigo-400" : "text-slate-700 dark:text-gray-300"}`}
                    >
                      <Layers size={11} className="text-indigo-400 shrink-0" />
                      {p}
                      {phase === p && <Check size={11} className="text-green-500 ml-auto" />}
                    </button>
                  ))}
                  {phase && (
                    <button
                      onClick={() => { onSetPhase(null); setPhaseOpen(false); }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-sm text-slate-500 hover:bg-slate-50 dark:hover:bg-gray-700 border-t border-slate-100 dark:border-gray-700"
                    >
                      <X size={11} />
                      Sin fase
                    </button>
                  )}
                </div>
              </>,
              document.body
            )}
          </div>
          <button onClick={onRemove} className="rounded p-1 text-slate-300 hover:bg-red-50 hover:text-red-500">
            <Trash2 size={12} />
          </button>
        </div>
      </td>
    </tr>
  );
}

// ─── Editable Appointment ─────────────────────────────────────────────────────

function EditableAppointment({
  treatmentId,
  detail,
  apt,
  allApts,
  products,
  defaultOpen,
  clipboard,
  onCopy,
  onPaste,
  onDelete,
  onDuplicate,
  onUpdateApt,
  onMerge,
  onMoveMaterials,
}: {
  treatmentId: string;
  detail: ReturnType<typeof calculateTreatmentCosts>["appointmentCosts"][number];
  apt: ApiAppointment;
  allApts: ApiAppointment[];
  products: ApiProduct[];
  defaultOpen?: boolean;
  clipboard: { materials: MaterialUsage[]; name: string; sourceAptId: string } | null;
  onCopy: (materials: MaterialUsage[], name: string, sourceAptId: string) => void;
  onPaste: (aptId: string, mode: "replace" | "merge") => void;
  onDelete: (aptId: string) => void;
  onDuplicate: (aptId: string) => void;
  onUpdateApt: (data: { name?: string; materials?: ApiMaterial[] }) => void;
  onMerge: (sourceId: string) => void;
  onMoveMaterials: (sourceAptId: string, targetAptId: string, productIds: string[]) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: apt.id });
  const dragStyle = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };

  const [open, setOpen] = useState(defaultOpen ?? false);
  const [addOpen, setAddOpen] = useState(false);
  const [addCategoryOpen, setAddCategoryOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [editName, setEditName] = useState(false);
  const [editNameValue, setEditNameValue] = useState("");
  const [editQty, setEditQty] = useState<string | null>(null);
  const [editQtyValue, setEditQtyValue] = useState("");
  const [selectedMaterials, setSelectedMaterials] = useState<Set<string>>(new Set());
  const [lastSelectedIndex, setLastSelectedIndex] = useState<number | null>(null);
  // Phase management
  const [pendingPhases, setPendingPhases] = useState<string[]>([]);
  const [newPhaseInputOpen, setNewPhaseInputOpen] = useState(false);
  const [newPhaseValue, setNewPhaseValue] = useState("");
  const [collapsedPhases, setCollapsedPhases] = useState<Set<string>>(new Set());
  const [editingPhase, setEditingPhase] = useState<string | null>(null);
  const [editPhaseValue, setEditPhaseValue] = useState("");
  const [activeAddPhase, setActiveAddPhase] = useState<string | null | undefined>(undefined);

  useEffect(() => { if (!open) { setSelectedMaterials(new Set()); setLastSelectedIndex(null); } }, [open]);

  function toggleSelect(productId: string, index: number, shiftKey: boolean) {
    if (shiftKey && lastSelectedIndex !== null) {
      const start = Math.min(lastSelectedIndex, index);
      const end = Math.max(lastSelectedIndex, index);
      const rangeIds = apt.materials.slice(start, end + 1).map((m) => m.productId);
      setSelectedMaterials((prev) => {
        const next = new Set(prev);
        rangeIds.forEach((id) => next.add(id));
        return next;
      });
    } else {
      setSelectedMaterials((prev) => {
        const next = new Set(prev);
        next.has(productId) ? next.delete(productId) : next.add(productId);
        return next;
      });
    }
    setLastSelectedIndex(index);
  }

  function selectAll() {
    setSelectedMaterials(new Set(apt.materials.map((m) => m.productId)));
    setLastSelectedIndex(null);
  }

  function clearSelection() {
    setSelectedMaterials(new Set());
    setLastSelectedIndex(null);
  }

  function deleteSelected() {
    onUpdateApt({ materials: apt.materials.filter((m) => !selectedMaterials.has(m.productId)) });
    setSelectedMaterials(new Set());
  }

  function copySelected() {
    const mats = apt.materials.filter((m) => selectedMaterials.has(m.productId));
    onCopy(mats, `${appointment.name} (${selectedMaterials.size} mat.)`, appointment.id);
    setSelectedMaterials(new Set());
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const { appointment, materialCost, materials } = detail;

  function removeMaterial(productId: string) {
    onUpdateApt({ materials: apt.materials.filter((m) => m.productId !== productId) });
  }

  function setAltGroup(productId: string, group: string | null) {
    onUpdateApt({
      materials: apt.materials.map((m) =>
        m.productId === productId ? { ...m, altGroup: group } : m
      ),
    });
  }

  function setMaterialColor(productId: string, color: string | null) {
    onUpdateApt({ materials: apt.materials.map((m) => (m.productId === productId ? { ...m, color } : m)) });
  }

  function saveName() {
    const trimmed = editNameValue.trim();
    if (trimmed) onUpdateApt({ name: trimmed });
    setEditName(false);
  }

  function saveQty(productId: string) {
    const newQty = parseFloat(editQtyValue);
    if (isNaN(newQty) || newQty <= 0) { setEditQty(null); return; }
    onUpdateApt({
      materials: apt.materials.map((m) =>
        m.productId === productId ? { ...m, quantity: newQty } : m
      ),
    });
    setEditQty(null);
  }

  // Groups currently used in this appointment
  const usedGroupsInHeader = [...new Set(apt.materials.filter(m => m.altGroup).map(m => m.altGroup as string))];

  // ── Phase helpers ─────────────────────────────────────────────────────────
  const namedPhases: string[] = (() => {
    const fromMats: string[] = [];
    apt.materials.forEach(m => { if (m.phase && !fromMats.includes(m.phase)) fromMats.push(m.phase); });
    pendingPhases.forEach(p => { if (!fromMats.includes(p)) fromMats.push(p); });
    return fromMats;
  })();

  function addPhase() {
    const name = newPhaseValue.trim();
    if (!name || namedPhases.includes(name)) { setNewPhaseInputOpen(false); setNewPhaseValue(""); return; }
    setPendingPhases(prev => [...prev, name]);
    setNewPhaseInputOpen(false);
    setNewPhaseValue("");
  }

  function renamePhase(oldName: string) {
    const newName = editPhaseValue.trim();
    if (!newName || newName === oldName) { setEditingPhase(null); return; }
    if (namedPhases.includes(newName)) { setEditingPhase(null); return; }
    onUpdateApt({ materials: apt.materials.map(m => m.phase === oldName ? { ...m, phase: newName } : m) });
    setPendingPhases(prev => prev.map(p => p === oldName ? newName : p));
    setEditingPhase(null);
  }

  function deletePhase(name: string) {
    if (!confirm(`¿Eliminar la fase "${name}"? Los materiales pasarán a "Sin fase".`)) return;
    onUpdateApt({ materials: apt.materials.map(m => m.phase === name ? { ...m, phase: null } : m) });
    setPendingPhases(prev => prev.filter(p => p !== name));
  }

  function setMaterialPhase(productId: string, phase: string | null) {
    onUpdateApt({ materials: apt.materials.map(m => m.productId === productId ? { ...m, phase } : m) });
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    const activeMat = apt.materials.find(m => m.productId === activeId);
    const overMat = apt.materials.find(m => m.productId === overId);
    if (!activeMat || !overMat) return;
    // Only reorder within the same phase
    if ((activeMat.phase ?? null) !== (overMat.phase ?? null)) return;
    const oldIndex = apt.materials.findIndex((m) => m.productId === activeId);
    const newIndex = apt.materials.findIndex((m) => m.productId === overId);
    if (oldIndex === -1 || newIndex === -1) return;
    // Si el material arrastrado está seleccionado junto con otros, se mueve todo el grupo
    if (selectedMaterials.size > 1 && selectedMaterials.has(activeId)) {
      const phase = activeMat.phase ?? null;
      const inBlock = (m: ApiMaterial) => selectedMaterials.has(m.productId) && (m.phase ?? null) === phase;
      if (inBlock(overMat)) return;
      const block = apt.materials.filter(inBlock);
      const rest = apt.materials.filter((m) => !inBlock(m));
      const overIdxInRest = rest.findIndex((m) => m.productId === overId);
      const insertAt = oldIndex < newIndex ? overIdxInRest + 1 : overIdxInRest;
      onUpdateApt({ materials: [...rest.slice(0, insertAt), ...block, ...rest.slice(insertAt)] });
      return;
    }
    onUpdateApt({ materials: arrayMove(apt.materials, oldIndex, newIndex) });
  }

  // Sube o baja un lugar todos los materiales seleccionados (conservando su orden entre sí)
  function shiftSelected(dir: -1 | 1) {
    const mats = [...apt.materials];
    const sel = (m: ApiMaterial) => selectedMaterials.has(m.productId);
    const idxs = mats.map((_, i) => i);
    const order = dir === -1 ? idxs : idxs.reverse();
    let changed = false;
    for (const i of order) {
      const j = i + dir;
      if (j < 0 || j >= mats.length) continue;
      if (sel(mats[i]) && !sel(mats[j]) && (mats[i].phase ?? null) === (mats[j].phase ?? null)) {
        [mats[i], mats[j]] = [mats[j], mats[i]];
        changed = true;
      }
    }
    if (changed) onUpdateApt({ materials: mats });
  }

  return (
    <div ref={setNodeRef} style={dragStyle} className="rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
      {/* Header */}
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-gray-700 transition-colors"
      >
        <div className="flex items-center gap-3">
          <button
            {...attributes}
            {...listeners}
            onClick={(e) => e.stopPropagation()}
            className="cursor-grab active:cursor-grabbing text-slate-300 dark:text-gray-600 hover:text-slate-500 dark:hover:text-gray-400 touch-none p-0.5 -ml-1"
            title="Arrastrar para reordenar"
          >
            <GripVertical size={15} />
          </button>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white">
            {appointment.number}
          </div>
          <div>
            {editName ? (
              <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                <input
                  autoFocus
                  className="rounded border border-blue-400 dark:border-blue-500 dark:bg-gray-700 px-2 py-0.5 text-sm font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500 w-44"
                  value={editNameValue}
                  onChange={(e) => setEditNameValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") saveName();
                    if (e.key === "Escape") setEditName(false);
                  }}
                  onBlur={saveName}
                />
              </div>
            ) : (
              <button
                className="flex items-center gap-1.5 group/name text-left"
                onClick={(e) => { e.stopPropagation(); setEditNameValue(appointment.name); setEditName(true); }}
              >
                <p className="font-semibold text-slate-800 dark:text-white text-sm">{appointment.name}</p>
                <Edit2 size={10} className="text-slate-300 dark:text-gray-600 group-hover/name:text-slate-400 dark:group-hover/name:text-gray-400 shrink-0" />
              </button>
            )}
            <p className="text-xs text-slate-500 dark:text-gray-400">{materials.length} materiales</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-right">
            <p className="text-xs text-slate-500 dark:text-gray-400">
              Costo cita
              {usedGroupsInHeader.length > 0 && (
                <span className="ml-1 text-orange-500 dark:text-orange-400" title="Tiene materiales alternativos: solo se suma el más caro de cada grupo">
                  (alt)
                </span>
              )}
            </p>
            <p className="font-semibold text-slate-800 dark:text-gray-200">{fmtC(materialCost)}</p>
          </div>

          {/* Duplicar cita */}
          <button
            onClick={(e) => { e.stopPropagation(); onDuplicate(appointment.id); }}
            title="Duplicar esta cita"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-violet-50 hover:text-violet-500 transition-colors"
          >
            <Copy size={14} />
          </button>

          {/* Copiar materiales al portapapeles */}
          <button
            onClick={(e) => { e.stopPropagation(); onCopy(appointment.materials, appointment.name, appointment.id); }}
            title="Copiar materiales para pegar en otra cita"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-500 transition-colors"
          >
            <ClipboardPaste size={14} />
          </button>

          {/* Pegar */}
          {clipboard && clipboard.sourceAptId !== appointment.id && (
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={() => setPasteOpen((v) => !v)}
                title={`Pegar materiales de "${clipboard.name}"`}
                className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${pasteOpen ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400" : "text-slate-400 hover:bg-green-50 hover:text-green-600 dark:hover:bg-green-900/20 dark:hover:text-green-400"}`}
              >
                <ClipboardPaste size={14} />
                Pegar
              </button>
              {pasteOpen && (
                <div className="absolute right-0 top-full mt-1 z-20 flex flex-col rounded-xl border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-800 shadow-lg overflow-hidden min-w-[160px]">
                  <p className="px-3 py-2 text-[10px] font-semibold text-slate-400 dark:text-gray-500 uppercase tracking-wide border-b border-slate-100 dark:border-gray-700">
                    Desde: {clipboard.name}
                  </p>
                  <button
                    onClick={() => { onPaste(appointment.id, "replace"); setPasteOpen(false); }}
                    className="px-3 py-2.5 text-left text-sm text-slate-700 dark:text-gray-300 hover:bg-slate-50 dark:hover:bg-gray-700"
                  >
                    Reemplazar todo
                  </button>
                  <button
                    onClick={() => { onPaste(appointment.id, "merge"); setPasteOpen(false); }}
                    className="px-3 py-2.5 text-left text-sm text-slate-700 dark:text-gray-300 hover:bg-slate-50 dark:hover:bg-gray-700"
                  >
                    Añadir al existente
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Merge */}
          {allApts.length > 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); setMergeOpen(true); }}
              title="Fusionar con otra cita"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-orange-50 hover:text-orange-500 transition-colors"
            >
              <Merge size={15} />
            </button>
          )}

          {/* Eliminar cita */}
          {allApts.length > 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); if (confirm(`¿Eliminar "${appointment.name}"?`)) onDelete(appointment.id); }}
              title="Eliminar cita"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500 transition-colors"
            >
              <Trash2 size={14} />
            </button>
          )}

          {open ? (
            <ChevronUp size={16} className="text-slate-400 shrink-0" />
          ) : (
            <ChevronDown size={16} className="text-slate-400 shrink-0" />
          )}
        </div>
      </button>

      {open && (
        <div className="border-t border-slate-100 dark:border-gray-700">
          {/* ── Phase sections ───────────────────────────────────────── */}
          {(() => {
            const usedGroups = [...new Set(materials.filter(m => m.altGroup).map(m => m.altGroup as string))];

            // Build phase groups in order: named phases first, then sin-fase
            const allGroups: Array<{ phase: string | null; items: typeof materials }> = [];
            namedPhases.forEach(p => {
              allGroups.push({
                phase: p,
                items: materials.filter(m => (apt.materials.find(am => am.productId === m.product.id)?.phase ?? null) === p),
              });
            });
            const sinFaseItems = materials.filter(m => !(apt.materials.find(am => am.productId === m.product.id)?.phase));

            // If no phases exist, render the classic flat view
            if (namedPhases.length === 0) {
              return (
                <>
                  {materials.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 py-8 text-center">
                      <Package size={24} className="text-slate-300 dark:text-gray-600" />
                      <p className="text-sm text-slate-500 dark:text-gray-400">Sin materiales en esta cita</p>
                    </div>
                  ) : (
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-gray-700/50 text-xs text-slate-500 dark:text-gray-400">
                            <th className="pl-3 w-8 py-2.5">
                              <input type="checkbox" checked={selectedMaterials.size === apt.materials.length && apt.materials.length > 0} onChange={(e) => e.target.checked ? selectAll() : clearSelection()} className="rounded border-slate-300 dark:border-gray-500 text-blue-600 focus:ring-blue-500 focus:ring-offset-0 cursor-pointer" title="Seleccionar todo" />
                            </th>
                            <th className="w-5 py-2.5" />
                            <th className="w-6 py-2.5 text-center font-medium">#</th>
                            <th className="px-5 py-2.5 text-left font-medium">Material</th>
                            <th className="px-4 py-2.5 text-right font-medium">P. unitario</th>
                            <th className="px-4 py-2.5 text-right font-medium">Cantidad</th>
                            <th className="px-5 py-2.5 text-right font-medium">Total</th>
                            <th className="w-10 py-2.5" />
                          </tr>
                        </thead>
                        <SortableContext items={apt.materials.map((m) => m.productId)} strategy={verticalListSortingStrategy}>
                          <tbody className="divide-y divide-slate-50 dark:divide-gray-700">
                            {materials.map(({ product, quantity, total, altGroup, color, countsInCost }, idx) => (
                              <SortableMaterialRow key={product.id} productId={product.id} rowIndex={idx + 1} product={product} quantity={quantity} total={total} altGroup={altGroup} color={color} countsInCost={countsInCost} availableGroups={usedGroups} editQty={editQty} editQtyValue={editQtyValue} onEditQtyStart={() => { setEditQty(product.id); setEditQtyValue(String(quantity)); }} onEditQtyChange={setEditQtyValue} onEditQtySave={() => saveQty(product.id)} onEditQtyCancel={() => setEditQty(null)} onRemove={() => removeMaterial(product.id)} onSetAltGroup={(g) => setAltGroup(product.id, g)} onSetColor={(c) => setMaterialColor(product.id, c)} isSelected={selectedMaterials.has(product.id)} onToggleSelect={(shiftKey) => toggleSelect(product.id, idx, shiftKey)} phase={null} allPhases={namedPhases} onSetPhase={(p) => setMaterialPhase(product.id, p)} />
                            ))}
                          </tbody>
                        </SortableContext>
                        <tfoot>
                          <tr className="border-t border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-700/50">
                            <td /><td />
                            <td colSpan={3} className="px-5 py-3 text-sm font-medium text-slate-600 dark:text-gray-400">Subtotal cita {appointment.number}</td>
                            <td className="px-5 py-3 text-right font-bold text-slate-800 dark:text-gray-200">{fmtC(materialCost)}</td>
                            <td />
                          </tr>
                        </tfoot>
                      </table>
                    </DndContext>
                  )}
                </>
              );
            }

            // Phase view
            const renderPhaseTable = (phaseItems: typeof materials, phase: string | null) => {
              const phaseIds = apt.materials.filter(m => (m.phase ?? null) === phase).map(m => m.productId);
              let rowNum = 0;
              return (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                  <table className="w-full text-sm">
                    <colgroup>
                      <col className="w-8" /><col className="w-5" /><col className="w-6" />
                      <col /><col className="w-28" /><col className="w-24" /><col className="w-24" /><col className="w-10" />
                    </colgroup>
                    <SortableContext items={phaseIds} strategy={verticalListSortingStrategy}>
                      <tbody className="divide-y divide-slate-50 dark:divide-gray-700">
                        {phaseItems.map(({ product, quantity, total, altGroup, color, countsInCost }) => {
                          const globalIdx = apt.materials.findIndex(m => m.productId === product.id);
                          rowNum++;
                          return (
                            <SortableMaterialRow key={product.id} productId={product.id} rowIndex={rowNum} product={product} quantity={quantity} total={total} altGroup={altGroup} color={color} countsInCost={countsInCost} availableGroups={usedGroups} editQty={editQty} editQtyValue={editQtyValue} onEditQtyStart={() => { setEditQty(product.id); setEditQtyValue(String(quantity)); }} onEditQtyChange={setEditQtyValue} onEditQtySave={() => saveQty(product.id)} onEditQtyCancel={() => setEditQty(null)} onRemove={() => removeMaterial(product.id)} onSetAltGroup={(g) => setAltGroup(product.id, g)} onSetColor={(c) => setMaterialColor(product.id, c)} isSelected={selectedMaterials.has(product.id)} onToggleSelect={(shiftKey) => toggleSelect(product.id, globalIdx, shiftKey)} phase={phase} allPhases={namedPhases} onSetPhase={(p) => setMaterialPhase(product.id, p)} />
                          );
                        })}
                      </tbody>
                    </SortableContext>
                  </table>
                </DndContext>
              );
            };

            return (
              <>
                {/* Named phases */}
                {allGroups.map(({ phase, items }) => {
                  const isCollapsed = collapsedPhases.has(phase!);
                  const phaseCost = items.filter(m => m.countsInCost).reduce((s, m) => s + m.total, 0);
                  return (
                    <div key={phase!} className="border-b border-slate-100 dark:border-gray-700">
                      {/* Phase header */}
                      <div className="flex items-center gap-2 px-4 py-2 bg-indigo-50/60 dark:bg-indigo-900/15">
                        <button onClick={() => setCollapsedPhases(prev => { const n = new Set(prev); n.has(phase!) ? n.delete(phase!) : n.add(phase!); return n; })} className="flex items-center gap-2 flex-1 text-left min-w-0">
                          {isCollapsed ? <ChevronDown size={13} className="text-indigo-400 shrink-0" /> : <ChevronUp size={13} className="text-indigo-400 shrink-0" />}
                          <Layers size={12} className="text-indigo-500 shrink-0" />
                          {editingPhase === phase ? (
                            <input autoFocus value={editPhaseValue} onChange={(e) => setEditPhaseValue(e.target.value)}
                              onKeyDown={(e) => { if (e.key === "Enter") renamePhase(phase!); if (e.key === "Escape") setEditingPhase(null); }}
                              onBlur={() => renamePhase(phase!)}
                              onClick={(e) => e.stopPropagation()}
                              className="rounded border border-indigo-400 ring-1 ring-indigo-200 dark:ring-indigo-700 px-2 py-0.5 text-xs font-semibold focus:outline-none dark:bg-gray-700 dark:text-white dark:border-indigo-500 w-32"
                            />
                          ) : (
                            <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 truncate">{phase}</span>
                          )}
                          <span className="text-[10px] text-indigo-500 dark:text-indigo-400 shrink-0">{items.length} mat. · {fmtC(phaseCost)}</span>
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button onClick={() => { setEditingPhase(phase!); setEditPhaseValue(phase!); }} title="Renombrar fase" className="rounded p-1 text-indigo-300 hover:text-indigo-600 hover:bg-indigo-100 dark:hover:bg-indigo-900/30 transition-colors"><Edit2 size={11} /></button>
                          <button onClick={() => { setActiveAddPhase(phase!); setAddOpen(true); }} title="Agregar material en esta fase" className="rounded p-1 text-indigo-300 hover:text-indigo-600 hover:bg-indigo-100 dark:hover:bg-indigo-900/30 transition-colors"><Plus size={11} /></button>
                          <button onClick={() => deletePhase(phase!)} title="Eliminar fase" className="rounded p-1 text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"><Trash2 size={11} /></button>
                        </div>
                      </div>
                      {!isCollapsed && (
                        <>
                          {items.length === 0 ? (
                            <div className="py-4 text-center text-xs text-slate-400 dark:text-gray-500">Sin materiales en esta fase — <button onClick={() => { setActiveAddPhase(phase!); setAddOpen(true); }} className="text-indigo-500 hover:text-indigo-700">+ Agregar</button></div>
                          ) : (
                            renderPhaseTable(items, phase!)
                          )}
                        </>
                      )}
                    </div>
                  );
                })}

                {/* Sin fase section */}
                {sinFaseItems.length > 0 && (
                  <div className="border-b border-slate-100 dark:border-gray-700">
                    <div className="flex items-center gap-2 px-4 py-2 bg-slate-50/60 dark:bg-gray-700/20">
                      <Package size={12} className="text-slate-400 shrink-0" />
                      <span className="text-xs font-medium text-slate-500 dark:text-gray-400 flex-1">Sin fase</span>
                      <span className="text-[10px] text-slate-400 dark:text-gray-500">{sinFaseItems.length} mat.</span>
                    </div>
                    {renderPhaseTable(sinFaseItems, null)}
                  </div>
                )}

                {/* Total */}
                <div className="px-5 py-2.5 flex justify-end border-b border-slate-100 dark:border-gray-700 bg-slate-50 dark:bg-gray-700/30">
                  <span className="text-xs text-slate-500 dark:text-gray-400 mr-3">Subtotal cita {appointment.number}</span>
                  <span className="text-sm font-bold text-slate-800 dark:text-gray-200">{fmtC(materialCost)}</span>
                </div>
              </>
            );
          })()}

          {selectedMaterials.size > 0 && (
            <div className="border-t border-blue-200 dark:border-blue-800/40 bg-blue-50 dark:bg-blue-900/20 px-5 py-2.5 flex items-center gap-4">
              <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                {selectedMaterials.size} seleccionado{selectedMaterials.size !== 1 ? "s" : ""}
              </span>
              <button onClick={copySelected} className="flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300">
                <Copy size={12} /> Copiar seleccionados
              </button>
              <button onClick={() => shiftSelected(-1)} title="Subir seleccionados" className="flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300">
                <ChevronUp size={13} /> Subir
              </button>
              <button onClick={() => shiftSelected(1)} title="Bajar seleccionados" className="flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300">
                <ChevronDown size={13} /> Bajar
              </button>
              {allApts.length > 1 && (
                <div className="relative">
                  <button onClick={() => setMoveOpen((v) => !v)} className="flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300">
                    <MoveRight size={12} /> Mover a otra cita
                  </button>
                  {moveOpen && (
                    <div className="absolute bottom-full left-0 mb-1 z-20 min-w-[200px] max-h-60 overflow-y-auto rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-800 shadow-lg py-1">
                      {[...allApts].sort((a, b) => a.sort_order - b.sort_order).filter((a) => a.id !== apt.id).map((a) => (
                        <button
                          key={a.id}
                          onClick={() => {
                            onMoveMaterials(apt.id, a.id, Array.from(selectedMaterials));
                            setMoveOpen(false);
                            setSelectedMaterials(new Set());
                          }}
                          className="block w-full px-3 py-1.5 text-left text-xs text-slate-700 dark:text-gray-200 hover:bg-slate-50 dark:hover:bg-gray-700"
                        >
                          {a.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <button onClick={deleteSelected} className="flex items-center gap-1.5 text-xs font-medium text-red-500 hover:text-red-600">
                <Trash2 size={12} /> Eliminar seleccionados
              </button>
              <button onClick={clearSelection} className="ml-auto text-xs text-slate-400 dark:text-gray-500 hover:text-slate-600 dark:hover:text-gray-300">Cancelar</button>
            </div>
          )}

          <div className="border-t border-slate-100 dark:border-gray-700 px-5 py-3 flex items-center gap-3 flex-wrap">
            {newPhaseInputOpen ? (
              <div className="flex items-center gap-1.5">
                <input
                  autoFocus
                  value={newPhaseValue}
                  onChange={(e) => setNewPhaseValue(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") addPhase(); if (e.key === "Escape") { setNewPhaseInputOpen(false); setNewPhaseValue(""); } }}
                  placeholder="Nombre de fase..."
                  className="rounded-lg border border-indigo-400 ring-2 ring-indigo-100 dark:ring-indigo-800 px-2.5 py-1.5 text-xs focus:outline-none dark:bg-gray-700 dark:text-white dark:border-indigo-500 w-40"
                />
                <button onClick={addPhase} className="rounded p-1 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/30"><Check size={13} /></button>
                <button onClick={() => { setNewPhaseInputOpen(false); setNewPhaseValue(""); }} className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-gray-700"><X size={13} /></button>
              </div>
            ) : (
              <button onClick={() => setNewPhaseInputOpen(true)} className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700">
                <FolderPlus size={13} /> Nueva fase
              </button>
            )}
            <button onClick={() => { setActiveAddPhase(undefined); setAddOpen(true); }} className="flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700">
              <Plus size={13} /> Agregar material
            </button>
            <button onClick={() => setAddCategoryOpen(true)} className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-gray-400 hover:text-slate-700 dark:hover:text-gray-300">
              <Plus size={13} /> Agregar por categoría
            </button>
          </div>
        </div>
      )}

      {addOpen && (
        <AddMaterialModal
          products={products}
          apt={apt}
          onUpdateApt={onUpdateApt}
          onClose={() => { setAddOpen(false); setActiveAddPhase(undefined); }}
          targetPhase={activeAddPhase}
        />
      )}
      {addCategoryOpen && (
        <AddByCategoryModal
          products={products}
          apt={apt}
          onUpdateApt={onUpdateApt}
          onClose={() => setAddCategoryOpen(false)}
        />
      )}
      {mergeOpen && (
        <MergeAppointmentModal
          targetAppointmentId={appointment.id}
          appointments={allApts}
          products={products}
          onMerge={onMerge}
          onClose={() => setMergeOpen(false)}
        />
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function TreatmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const { data: treatments = [], isLoading: loadingTreatments } = useCostTreatments();
  const { data: apiProducts = [], isLoading: loadingProducts } = useCostProducts();
  const { data: fixedCostsConfig } = useFixedCosts();

  const updateTreatment = useUpdateCostTreatment();
  const addAppointment = useAddCostAppointment();
  const deleteAppointment = useDeleteCostAppointment();
  const duplicateAppointment = useDuplicateCostAppointment();
  const mergeMutation = useMergeCostAppointments();
  const updateApt = useUpdateCostAppointment();
  const reorderAppointments = useReorderCostAppointments();

  const treatment = treatments.find((t) => t.id === id);
  const products = apiProducts.map(apiProductToProduct);

  const totalFijo = fixedCostsConfig?.items?.reduce((s, i) => s + i.amount, 0) ?? 0;
  const globalFixedCost =
    (fixedCostsConfig?.patients_per_month ?? 0) > 0
      ? totalFijo / fixedCostsConfig!.patients_per_month
      : undefined;

  const [editName, setEditName] = useState(false);
  const [nameValue, setNameValue] = useState("");
  const clipboard = useCostosClipboard((s) => s.clipboard);
  const setClipboard = useCostosClipboard((s) => s.setClipboard);

  function handlePaste(aptId: string, mode: "replace" | "merge") {
    if (!clipboard || !treatment) return;
    const apt = treatment.appointments.find((a) => a.id === aptId);
    if (!apt) return;
    let newMaterials: ApiMaterial[];
    if (mode === "replace") {
      newMaterials = [...clipboard.materials];
    } else {
      const existingIds = new Set(apt.materials.map((m) => m.productId));
      newMaterials = [...apt.materials, ...clipboard.materials.filter((m) => !existingIds.has(m.productId))];
    }
    updateApt.mutate({ treatmentId: id, aptId, materials: newMaterials });
  }

  async function handleMoveMaterials(sourceAptId: string, targetAptId: string, productIds: string[]) {
    if (!treatment) return;
    const source = treatment.appointments.find((a) => a.id === sourceAptId);
    const target = treatment.appointments.find((a) => a.id === targetAptId);
    if (!source || !target) return;
    const ids = new Set(productIds);
    const moving = source.materials.filter((m) => ids.has(m.productId));
    if (moving.length === 0) return;
    const targetIds = new Set(target.materials.map((m) => m.productId));
    // Primero se agregan al destino y después se quitan del origen, para no perder nada si algo falla
    await updateApt.mutateAsync({
      treatmentId: id,
      aptId: targetAptId,
      materials: [...target.materials, ...moving.filter((m) => !targetIds.has(m.productId))],
    });
    await updateApt.mutateAsync({
      treatmentId: id,
      aptId: sourceAptId,
      materials: source.materials.filter((m) => !ids.has(m.productId)),
    });
  }

  const aptSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  function handleAptDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const sorted = [...treatment!.appointments].sort((a, b) => a.sort_order - b.sort_order);
    const oldIdx = sorted.findIndex((a) => a.id === active.id);
    const newIdx = sorted.findIndex((a) => a.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;
    const reordered = arrayMove(sorted, oldIdx, newIdx);
    reorderAppointments.mutate({ treatmentId: id, ids: reordered.map((a) => a.id) });
  }

  if (loadingTreatments || loadingProducts) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-slate-400 dark:text-gray-500">Cargando...</div>
      </div>
    );
  }

  if (!treatment) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <AlertCircle size={40} className="text-slate-300 dark:text-gray-600 mx-auto mb-3" />
          <p className="text-slate-500 dark:text-gray-400 font-medium">Tratamiento no encontrado</p>
          <Button variant="ghost" size="sm" className="mt-3" onClick={() => router.push("/costos")}>
            <ArrowLeft size={14} /> Volver
          </Button>
        </div>
      </div>
    );
  }

  const treatmentForCalc = apiTreatmentToTreatment(treatment);
  const breakdown = calculateTreatmentCosts(treatmentForCalc, products, globalFixedCost);

  return (
    <div className="mx-auto max-w-4xl p-6 space-y-5">
      {/* Back + Title */}
      <div className="flex items-start gap-4">
        <button
          onClick={() => router.push("/costos")}
          className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-500 dark:text-gray-400 hover:text-slate-700 dark:hover:text-gray-300"
        >
          <ArrowLeft size={15} /> Costos
        </button>
        <div className="flex-1 min-w-0">
          {editName ? (
            <div className="flex items-center gap-2">
              <input
                className="text-xl font-bold text-slate-800 dark:text-white border-b-2 border-blue-500 bg-transparent dark:bg-transparent focus:outline-none w-full"
                value={nameValue}
                onChange={(e) => setNameValue(e.target.value)}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    updateTreatment.mutate({ id, name: nameValue });
                    setEditName(false);
                  }
                  if (e.key === "Escape") setEditName(false);
                }}
              />
              <button
                onClick={() => { updateTreatment.mutate({ id, name: nameValue }); setEditName(false); }}
                className="text-green-600 dark:text-green-400 hover:text-green-700 dark:hover:text-green-300"
              >
                <Check size={16} />
              </button>
              <button onClick={() => setEditName(false)} className="text-slate-400 hover:text-slate-600">
                <X size={16} />
              </button>
            </div>
          ) : (
            <button
              className="flex items-center gap-2 group text-left"
              onClick={() => { setNameValue(treatment.name); setEditName(true); }}
            >
              <h1 className="text-xl font-bold text-slate-800 dark:text-white">{treatment.name}</h1>
              <Edit2 size={14} className="text-slate-300 dark:text-gray-600 group-hover:text-slate-500 dark:group-hover:text-gray-400" />
            </button>
          )}
          {treatment.description && (
            <p className="text-sm text-slate-500 dark:text-gray-400 mt-0.5">{treatment.description}</p>
          )}
          <div className="mt-2 flex items-center gap-3 text-xs text-slate-400 dark:text-gray-500">
            <span className="flex items-center gap-1">
              <Clock size={11} /> {treatment.total_hours}h profesional
            </span>
            <span>·</span>
            <span>
              {treatment.appointments.length} cita{treatment.appointments.length !== 1 ? "s" : ""}
            </span>
          </div>
        </div>
      </div>

      {/* Cost Summary */}
      <CostSummaryBar breakdown={breakdown} />

      {/* Settings */}
      <TreatmentSettings
        treatment={treatment}
        globalFixedCost={globalFixedCost}
        numAppointments={treatment.appointments.length}
        calculatedPrice={breakdown.calculatedPrice}
        onUpdate={(data) => updateTreatment.mutate({ id, ...data })}
      />

      {/* Appointments */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-gray-300">Materiales por cita</h2>
          <div className="flex items-center gap-2">
            {clipboard && (
              <span className="flex items-center gap-1.5 rounded-full bg-green-100 dark:bg-green-900/30 px-3 py-1 text-xs font-medium text-green-700 dark:text-green-400">
                <ClipboardPaste size={11} /> Copiado: {clipboard.name}
                <button onClick={() => setClipboard(null)} className="ml-1 text-green-500 hover:text-green-700 dark:hover:text-green-300">
                  <X size={11} />
                </button>
              </span>
            )}
            <Button size="sm" variant="secondary" onClick={() => addAppointment.mutate(id)}>
              <Plus size={14} /> Agregar cita
            </Button>
          </div>
        </div>
        <DndContext sensors={aptSensors} collisionDetection={closestCenter} onDragEnd={handleAptDragEnd}>
          <SortableContext items={breakdown.appointmentCosts.map((d) => d.appointment.id)} strategy={verticalListSortingStrategy}>
            {breakdown.appointmentCosts.map((detail, i) => {
              const apt = treatment.appointments.find((a) => a.id === detail.appointment.id)!;
              return (
                <EditableAppointment
                  key={detail.appointment.id}
                  treatmentId={id}
                  detail={detail}
                  apt={apt}
                  allApts={treatment.appointments}
                  products={apiProducts}
                  defaultOpen={false}
                  clipboard={clipboard}
                  onCopy={(mats, name, sourceAptId) => setClipboard({ materials: mats, name, sourceAptId })}
                  onPaste={handlePaste}
                  onDelete={(aptId) => deleteAppointment.mutate({ treatmentId: id, aptId })}
                  onDuplicate={(aptId) => duplicateAppointment.mutate({ treatmentId: id, aptId })}
                  onUpdateApt={(data) => updateApt.mutate({ treatmentId: id, aptId: apt.id, ...data })}
                  onMerge={(sourceId) => mergeMutation.mutate({ treatmentId: id, targetId: apt.id, sourceId })}
                  onMoveMaterials={handleMoveMaterials}
                />
              );
            })}
          </SortableContext>
        </DndContext>
      </div>
    </div>
  );
}
