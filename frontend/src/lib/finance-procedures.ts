import type { ApiTreatment } from "@/hooks/useCostos";

/** Nombres de todos los tratamientos de una transacción: el principal y los extra. */
export function procedureNames(
  tx: {
    cost_treatment?: { name: string } | null;
    procedure?: { name: string } | null;
    extra_procedures?: { cost_treatment_id?: string; procedure_id?: string }[] | null;
  },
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
