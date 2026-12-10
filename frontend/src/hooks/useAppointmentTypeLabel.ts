import { useClinicSettings } from "@/hooks/useSettings";
import { APPOINTMENT_TYPE_LABELS } from "@/types";

/** Devuelve el nombre legible de un tipo de cita, incluidos los tipos personalizados de la reserva online. */
export function useAppointmentTypeLabel() {
  const { data: settings } = useClinicSettings();
  const custom = new Map(
    (settings?.booking_appointment_types ?? []).map((t) => [t.value, t.label] as const)
  );
  return (type: string): string =>
    custom.get(type) ?? (APPOINTMENT_TYPE_LABELS as Record<string, string>)[type] ?? type;
}
