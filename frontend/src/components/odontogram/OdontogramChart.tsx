"use client";

import { useState } from "react";
import { ToothCondition, TOOTH_CONDITION_LABELS, OdontogramTooth, ICDAS_LABELS } from "@/types";
import { cn } from "@/lib/utils";

const UPPER_ROW = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const LOWER_ROW = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

const ALL_CONDITIONS: ToothCondition[] = [
  "sano", "caries", "amalgama", "resina", "material_temporal",
  "endodoncia", "corona", "extraccion_indicada", "extraido", "implante",
  "fractura", "necrosis_pulpar", "desgaste",
];

// Configuración visual por condición
const CONDITION_STYLE: Record<ToothCondition, {
  bg: string;
  border: string;
  label: string;
  dot: string;
  symbol: string | null;
}> = {
  sano:                { bg: "#ffffff", border: "#94a3b8", label: "#64748b", dot: "#e2e8f0", symbol: null },
  caries:              { bg: "#fee2e2", border: "#ef4444", label: "#b91c1c", dot: "#ef4444", symbol: "●" },
  endodoncia:          { bg: "#ede9fe", border: "#7c3aed", label: "#5b21b6", dot: "#7c3aed", symbol: "⊕" },
  corona:              { bg: "#fef9c3", border: "#ca8a04", label: "#92400e", dot: "#ca8a04", symbol: "♛" },
  extraccion_indicada: { bg: "#ffedd5", border: "#ea580c", label: "#9a3412", dot: "#ea580c", symbol: "↓" },
  extraido:            { bg: "#f1f5f9", border: "#94a3b8", label: "#64748b", dot: "#94a3b8", symbol: "✕" },
  implante:            { bg: "#dcfce7", border: "#16a34a", label: "#14532d", dot: "#16a34a", symbol: "⌇" },
  fractura:            { bg: "#ffe4e6", border: "#be123c", label: "#881337", dot: "#be123c", symbol: "⚡" },
  necrosis_pulpar:     { bg: "#111827", border: "#111827", label: "#f9fafb", dot: "#f9fafb", symbol: "✦" },
  desgaste:            { bg: "#fffbeb", border: "#92400e", label: "#78350f", dot: "#92400e", symbol: "▽" },
  amalgama:            { bg: "#e2e8f0", border: "#475569", label: "#1e293b", dot: "#475569", symbol: "▣" },
  resina:              { bg: "#ecfeff", border: "#0891b2", label: "#164e63", dot: "#0891b2", symbol: "◎" },
  material_temporal:   { bg: "#fff7ed", border: "#fb923c", label: "#9a3412", dot: "#fb923c", symbol: "⊗" },
};

// Forma SVG del diente
function ToothSVG({ isUpper, condition, isSelected, extras = [] }: {
  isUpper: boolean;
  condition: ToothCondition;
  isSelected: boolean;
  extras?: ToothCondition[];
}) {
  const style = CONDITION_STYLE[condition];
  const isMissing = condition === "extraido";

  if (isMissing) {
    return (
      <svg width="28" height="38" viewBox="0 0 28 38">
        {/* Diente fantasma */}
        {isUpper ? (
          <path d="M4,38 L4,14 Q4,2 14,2 Q24,2 24,14 L24,38 Z"
            fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" strokeDasharray="3,2" />
        ) : (
          <path d="M4,0 L4,24 Q4,36 14,36 Q24,36 24,24 L24,0 Z"
            fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" strokeDasharray="3,2" />
        )}
        {/* X */}
        <line x1="9" y1="12" x2="19" y2="26" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round"/>
        <line x1="19" y1="12" x2="9" y2="26" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round"/>
      </svg>
    );
  }

  return (
    <svg width="28" height="38" viewBox="0 0 28 38">
      {/* Cuerpo del diente */}
      {isUpper ? (
        <path
          d="M4,38 L4,14 Q4,2 14,2 Q24,2 24,14 L24,38 Z"
          fill={style.bg}
          stroke={isSelected ? "#3b82f6" : style.border}
          strokeWidth={isSelected ? 2.5 : 2}
        />
      ) : (
        <path
          d="M4,0 L4,24 Q4,36 14,36 Q24,36 24,24 L24,0 Z"
          fill={style.bg}
          stroke={isSelected ? "#3b82f6" : style.border}
          strokeWidth={isSelected ? 2.5 : 2}
        />
      )}

      {/* Varios diagnósticos: un símbolo por cada uno, cada uno con su color */}
      {extras.length > 0 && (
        <>
          {[condition, ...extras].map((c, i, arr) => {
            const st = CONDITION_STYLE[c];
            const cx = 14 + (i - (arr.length - 1) / 2) * 9;
            return (
              <text
                key={c}
                x={cx}
                y={isUpper ? "26" : "22"}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize="9"
                fill={i === 0 ? st.label : st.border}
                fontWeight="bold"
              >
                {st.symbol}
              </text>
            );
          })}
          {extras.map((c, i) => (
            <rect
              key={`bar-${c}`}
              x={5 + i * (18 / extras.length)}
              y={isUpper ? 34 : 2}
              width={18 / extras.length}
              height="3"
              fill={CONDITION_STYLE[c].border}
            />
          ))}
        </>
      )}

      {/* Símbolo de condición */}
      {extras.length === 0 && style.symbol && (
        <text
          x="14"
          y={isUpper ? "26" : "22"}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={condition === "corona" ? "13" : condition === "extraccion_indicada" ? "16" : "12"}
          fill={style.label}
          fontWeight="bold"
        >
          {style.symbol}
        </text>
      )}

      {/* Punto verde de sano */}
      {condition === "sano" && (
        <circle cx="14" cy={isUpper ? "26" : "18"} r="2.5" fill="#e2e8f0" />
      )}

      {/* Borde extra para seleccionado */}
      {isSelected && (
        isUpper ? (
          <path d="M4,38 L4,14 Q4,2 14,2 Q24,2 24,14 L24,38 Z"
            fill="none" stroke="#93c5fd" strokeWidth="1" opacity="0.6" />
        ) : (
          <path d="M4,0 L4,24 Q4,36 14,36 Q24,36 24,24 L24,0 Z"
            fill="none" stroke="#93c5fd" strokeWidth="1" opacity="0.6" />
        )
      )}
    </svg>
  );
}

interface ToothCellProps {
  tooth: OdontogramTooth | undefined;
  number: number;
  isUpper: boolean;
  editable: boolean;
  onClick: (num: number) => void;
  isSelected: boolean;
}

function ToothCell({ tooth, number, isUpper, editable, onClick, isSelected }: ToothCellProps) {
  const condition = tooth?.condition ?? "sano";
  const extras = (tooth?.extra_conditions ?? []).filter((c) => c !== condition && c !== "sano");
  const allLabels = [condition, ...extras].map((c) => TOOTH_CONDITION_LABELS[c]).join(" + ");

  return (
    <div
      className={cn(
        "flex flex-col items-center gap-0.5",
        editable && "cursor-pointer",
      )}
      onClick={() => editable && onClick(number)}
      title={`${number} — ${allLabels}${tooth?.icdas != null ? ` (ICDAS ${tooth.icdas})` : ""}`}
    >
      {isUpper && (
        <span className="text-[10px] font-mono font-semibold text-slate-700 dark:text-gray-200">
          {number}
        </span>
      )}
      <div className={cn(
        "transition-transform",
        editable && "hover:scale-110",
        isSelected && "scale-110 drop-shadow-md",
      )}>
        <ToothSVG isUpper={isUpper} condition={condition} isSelected={isSelected} extras={extras} />
      </div>
      {!isUpper && (
        <span className="text-[10px] font-mono font-semibold text-slate-700 dark:text-gray-200">
          {number}
        </span>
      )}
      {tooth?.icdas != null && (
        <span className="rounded bg-red-100 px-1 text-[8px] font-bold leading-3 text-red-700">I{tooth.icdas}</span>
      )}
    </div>
  );
}

interface ToothEditorProps {
  tooth: OdontogramTooth | undefined;
  number: number;
  onSave: (conditions: ToothCondition[], notes: string | null, icdas: number | null) => void;
  onClose: () => void;
}

function ToothEditor({ tooth, number, onSave, onClose }: ToothEditorProps) {
  // Lista de diagnósticos seleccionados; el primero es el principal (define el color del diente)
  const [selected, setSelected] = useState<ToothCondition[]>(
    tooth && tooth.condition !== "sano"
      ? [tooth.condition, ...(tooth.extra_conditions ?? []).filter((c) => c !== tooth.condition && c !== "sano")]
      : []
  );
  const condition: ToothCondition = selected[0] ?? "sano";
  const hasCaries = selected.includes("caries");

  function toggle(c: ToothCondition) {
    setSelected((prev) => {
      if (c === "sano") return [];
      return prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c];
    });
  }
  const [notes, setNotes] = useState(tooth?.notes ?? "");
  const [icdas, setIcdas] = useState<number | null>(tooth?.icdas ?? null);

  return (
    <div className="rounded-xl bg-white dark:bg-gray-800 shadow-2xl border border-slate-200 dark:border-gray-700 p-4 w-72">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <ToothSVG isUpper={true} condition={condition} isSelected={false} extras={selected.slice(1)} />
          <h3 className="font-semibold text-slate-800 dark:text-white">Pieza {number}</h3>
        </div>
        <button onClick={onClose} className="text-slate-400 dark:text-gray-500 hover:text-slate-600 dark:hover:text-gray-300 text-xl leading-none">×</button>
      </div>

      <div className="grid grid-cols-1 gap-1 mb-3 max-h-64 overflow-y-auto">
        {ALL_CONDITIONS.map((c) => {
          const s = CONDITION_STYLE[c];
          const isActive = c === "sano" ? selected.length === 0 : selected.includes(c);
          return (
            <button
              key={c}
              onClick={() => toggle(c)}
              className={cn(
                "flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-left transition-all border-2",
                isActive ? "shadow-sm scale-[1.02]" : "border-transparent hover:border-slate-200 dark:hover:border-gray-600 bg-slate-50 dark:bg-gray-700 hover:bg-white dark:hover:bg-gray-600"
              )}
              style={isActive ? {
                backgroundColor: s.bg,
                borderColor: s.border,
                color: s.label,
              } : {}}
            >
              <span
                className="w-5 h-5 rounded flex items-center justify-center text-[11px] font-bold shrink-0 border-2"
                style={{ backgroundColor: s.bg, borderColor: s.border, color: s.label }}
              >
                {s.symbol ?? "·"}
              </span>
              <span className={isActive ? undefined : "text-slate-700 dark:text-gray-100"} style={isActive ? { color: s.label } : undefined}>
                {TOOTH_CONDITION_LABELS[c]}
              </span>
            </button>
          );
        })}
      </div>

      {hasCaries && (
        <select
          value={icdas ?? ""}
          onChange={(e) => setIcdas(e.target.value === "" ? null : parseInt(e.target.value))}
          className="mb-2 w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-300 px-2 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">ICDAS (opcional)</option>
          {Object.entries(ICDAS_LABELS).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </select>
      )}

      <textarea
        className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-300 px-3 py-2 text-xs text-slate-700 placeholder-slate-400 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
        rows={2}
        placeholder="Notas (opcional)..."
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />

      <div className="flex justify-end gap-2 mt-3">
        <button
          onClick={onClose}
          className="px-3 py-1.5 text-xs text-slate-600 dark:text-gray-400 hover:text-slate-800 dark:hover:text-gray-200"
        >
          Cancelar
        </button>
        <button
          onClick={() => { onSave(selected.length ? selected : ["sano"], notes.trim() || null, hasCaries ? icdas : null); onClose(); }}
          className="px-4 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          Aplicar
        </button>
      </div>
    </div>
  );
}

interface Props {
  teeth: OdontogramTooth[];
  editable?: boolean;
  onChange?: (toothNumber: number, condition: ToothCondition, notes: string | null, icdas: number | null, extraConditions: ToothCondition[]) => void;
}

export default function OdontogramChart({ teeth, editable = false, onChange }: Props) {
  const [selectedTooth, setSelectedTooth] = useState<number | null>(null);
  const toothMap = new Map(teeth.map((t) => [t.tooth_number, t]));

  function handleToothClick(num: number) {
    setSelectedTooth(num === selectedTooth ? null : num);
  }

  function handleSave(num: number, conditions: ToothCondition[], notes: string | null, icdas: number | null) {
    onChange?.(num, conditions[0], notes, icdas, conditions.slice(1));
    setSelectedTooth(null);
  }

  return (
    <div className="relative select-none">
      {/* Leyenda */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 mb-5 pb-4 border-b border-slate-100 dark:border-gray-700">
        {ALL_CONDITIONS.map((c) => {
          const s = CONDITION_STYLE[c];
          return (
            <span key={c} className="flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-gray-200">
              <span
                className="inline-flex w-4 h-4 items-center justify-center rounded border-2 text-[9px] font-bold shrink-0"
                style={{ backgroundColor: s.bg, borderColor: s.border, color: s.label }}
              >
                {s.symbol ?? "·"}
              </span>
              {TOOTH_CONDITION_LABELS[c]}
            </span>
          );
        })}
      </div>

      {/* Arcada */}
      <div className="rounded-xl bg-gradient-to-b from-slate-50 to-white dark:from-gray-700/50 dark:to-gray-800 p-5 border border-slate-200 dark:border-gray-700">
        {/* Superior */}
        <div className="flex justify-center gap-0.5">
          {UPPER_ROW.map((num) => (
            <ToothCell
              key={num}
              number={num}
              tooth={toothMap.get(num)}
              isUpper={true}
              editable={editable}
              onClick={handleToothClick}
              isSelected={selectedTooth === num}
            />
          ))}
        </div>

        {/* Línea de oclusión */}
        <div className="my-3 flex items-center gap-2">
          <div className="flex-1 border-t-2 border-dashed border-slate-300 dark:border-gray-600" />
          <span className="text-[10px] text-slate-500 dark:text-gray-300 whitespace-nowrap px-1">línea de oclusión</span>
          <div className="flex-1 border-t-2 border-dashed border-slate-300 dark:border-gray-600" />
        </div>

        {/* Inferior */}
        <div className="flex justify-center gap-0.5">
          {LOWER_ROW.map((num) => (
            <ToothCell
              key={num}
              number={num}
              tooth={toothMap.get(num)}
              isUpper={false}
              editable={editable}
              onClick={handleToothClick}
              isSelected={selectedTooth === num}
            />
          ))}
        </div>
      </div>

      {editable && (
        <p className="mt-2 text-center text-[11px] text-slate-500 dark:text-gray-300">
          Haz clic en cualquier pieza para registrar su diagnóstico (puedes marcar varios)
        </p>
      )}

      {/* Editor flotante */}
      {selectedTooth !== null && editable && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setSelectedTooth(null)} />
          <div className="fixed z-50 left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <ToothEditor
              number={selectedTooth}
              tooth={toothMap.get(selectedTooth)}
              onSave={(conditions, notes, icdas) => handleSave(selectedTooth, conditions, notes, icdas)}
              onClose={() => setSelectedTooth(null)}
            />
          </div>
        </>
      )}
    </div>
  );
}
