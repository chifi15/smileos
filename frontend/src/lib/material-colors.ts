import type { ApiTreatment } from "@/hooks/useCostos";

// Colores opcionales para marcar materiales dentro de un tratamiento (independiente
// de los grupos alternativos). Sirven para distinguir, por ejemplo, los materiales
// que no siempre se usan y hay que revisar al registrar un pago.

export const MATERIAL_COLORS = {
  red:    { label: "Rojo",     dot: "bg-red-500",    row: "bg-red-50 dark:bg-red-900/20",       border: "border-l-red-500" },
  orange: { label: "Naranja",  dot: "bg-orange-500", row: "bg-orange-50 dark:bg-orange-900/20", border: "border-l-orange-500" },
  yellow: { label: "Amarillo", dot: "bg-yellow-400", row: "bg-yellow-50 dark:bg-yellow-900/20", border: "border-l-yellow-400" },
  green:  { label: "Verde",    dot: "bg-green-500",  row: "bg-green-50 dark:bg-green-900/20",   border: "border-l-green-500" },
  blue:   { label: "Azul",     dot: "bg-blue-500",   row: "bg-blue-50 dark:bg-blue-900/20",     border: "border-l-blue-500" },
  purple: { label: "Morado",   dot: "bg-purple-500", row: "bg-purple-50 dark:bg-purple-900/20", border: "border-l-purple-500" },
  pink:   { label: "Rosado",   dot: "bg-pink-500",   row: "bg-pink-50 dark:bg-pink-900/20",     border: "border-l-pink-500" },
} as const;

export type MaterialColorId = keyof typeof MATERIAL_COLORS;

export function materialColor(id: string | null | undefined) {
  return id && id in MATERIAL_COLORS ? MATERIAL_COLORS[id as MaterialColorId] : null;
}

/** Color asignado a un material dentro de un tratamiento (primera coincidencia entre sus citas). */
export function colorForProduct(treatment: ApiTreatment | undefined | null, productId: string): string | null {
  if (!treatment) return null;
  for (const apt of treatment.appointments) {
    const m = apt.materials.find((x) => x.productId === productId && x.color);
    if (m?.color) return m.color;
  }
  return null;
}

/** Colores por grupo de materiales alternativos (A, B, C…), compartidos por Finanzas y el pago desde el paciente. */
const ALT_FINANCE_COLORS: Record<string, { row: string; badge: string }> = {
  A: { row: "border-l-4 border-l-orange-400 bg-orange-100 dark:bg-orange-900/25", badge: "bg-orange-200 text-orange-800 border-orange-300 dark:bg-orange-900/50 dark:text-orange-300 dark:border-orange-700" },
  B: { row: "border-l-4 border-l-violet-400 bg-violet-100 dark:bg-violet-900/25", badge: "bg-violet-200 text-violet-800 border-violet-300 dark:bg-violet-900/50 dark:text-violet-300 dark:border-violet-700" },
  C: { row: "border-l-4 border-l-teal-400 bg-teal-100 dark:bg-teal-900/25", badge: "bg-teal-200 text-teal-800 border-teal-300 dark:bg-teal-900/50 dark:text-teal-300 dark:border-teal-700" },
  D: { row: "border-l-4 border-l-pink-400 bg-pink-100 dark:bg-pink-900/25", badge: "bg-pink-200 text-pink-800 border-pink-300 dark:bg-pink-900/50 dark:text-pink-300 dark:border-pink-700" },
  E: { row: "border-l-4 border-l-yellow-400 bg-yellow-100 dark:bg-yellow-900/25", badge: "bg-yellow-200 text-yellow-800 border-yellow-300 dark:bg-yellow-900/50 dark:text-yellow-300 dark:border-yellow-700" },
};
export function altFinanceColor(g: string) {
  return ALT_FINANCE_COLORS[g] ?? { row: "border-l-2 border-l-slate-300", badge: "bg-slate-100 text-slate-600 border-slate-200" };
}
