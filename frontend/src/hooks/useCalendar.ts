import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import apiClient from "@/lib/api-client";

export interface CalendarEvent {
  id: string;
  ical_uid: string;
  title: string;
  start_at: string;
  end_at: string;
  patient_id: string | null;
  patient_name?: string | null;
  patient_phone?: string | null;
  patient_gender?: string | null;
  patient_birth_date?: string | null;
  match_confidence: number | null;
  /** telefono | nombre | ambiguo | manual */
  match_method?: "telefono" | "nombre" | "ambiguo" | "manual" | null;
  /** Teléfono escrito en la descripción del evento */
  event_phone?: string | null;
  /** Pacientes igual de probables cuando el vínculo es ambiguo */
  candidates?: { id: string; name: string; phone: string | null }[];
  gcal_color: string | null;
}

export interface CalendarStatus {
  configured: boolean;
  oauth_connected: boolean;
  oauth_available: boolean;
  calendar_id: string | null;
  last_synced_at: string | null;
}

export function useCalendarStatus() {
  return useQuery({
    queryKey: ["calendar", "status"],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: CalendarStatus }>("/api/v1/calendar/status");
      return data.data;
    },
  });
}

export function useCalendarEvents(dateFrom: string, dateTo: string, enabled = true) {
  return useQuery({
    queryKey: ["calendar", "events", dateFrom, dateTo],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: CalendarEvent[] }>("/api/v1/calendar/events", {
        params: { date_from: dateFrom, date_to: dateTo },
      });
      return data.data;
    },
    enabled: enabled && !!dateFrom && !!dateTo,
    staleTime: 1000 * 60 * 15, // 15 min
  });
}

/** Vincula (o desvincula con null) un evento de Google Calendar con un paciente. */
export function useLinkCalendarEventPatient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, patientId }: { eventId: string; patientId: string | null }) =>
      apiClient.patch(`/api/v1/calendar/events/${eventId}/patient`, { patient_id: patientId }),
    onSuccess: () => {
      toast.success("Paciente vinculado.");
      qc.invalidateQueries({ queryKey: ["calendar"] });
    },
    onError: () => toast.error("No se pudo vincular el paciente."),
  });
}

export function useDisconnectGoogleOAuth() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.delete("/api/v1/calendar/oauth/disconnect"),
    onSuccess: () => {
      toast.success("Google Calendar desconectado.");
      qc.invalidateQueries({ queryKey: ["calendar"] });
    },
    onError: () => toast.error("Error al desconectar."),
  });
}

// Nombres en español para cada colorId de eventos de Google Calendar
export const GCAL_COLOR_NAMES: Record<string, string> = {
  "1": "Lavanda", "2": "Salvia", "3": "Uva", "4": "Flamingo",
  "5": "Girasol", "6": "Mandarina", "7": "Pavo real", "8": "Grafito",
  "9": "Arándano", "10": "Albahaca", "11": "Tomate",
};

export function useGcalEventColors() {
  return useQuery({
    queryKey: ["calendar", "event-colors"],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: Record<string, string> }>("/api/v1/calendar/event-colors");
      return data.data; // { "1": "#hex", ... }
    },
    staleTime: 24 * 60 * 60 * 1000,
  });
}

export function useSyncCalendar(quick = false) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.post(`/api/v1/calendar/sync?quick=${quick}`, undefined, { timeout: 120000 }),
    onSuccess: (res) => {
      const d = (res.data as any).data;
      if (d.error) {
        toast.error(d.error, { id: "calendar-sync", duration: 3000 });
      } else {
        const isIncremental = d.source === "incremental";
        if (isIncremental) {
          toast.success(`Sync incremental: ${d.total_events} eventos nuevos/modificados.`, { id: "calendar-sync", duration: 3000 });
        } else {
          toast.success(`Sync completo del mes: ${d.total_events} eventos cargados.`, { id: "calendar-sync", duration: 3000 });
        }
        if (d.removed_appointments > 0) {
          toast.success(`${d.removed_appointments} cita(s) borradas en Google se movieron a "Citas eliminadas".`, { duration: 5000 });
        }
        qc.invalidateQueries({ queryKey: ["calendar"] });
        qc.invalidateQueries({ queryKey: ["appointments"] });
        qc.invalidateQueries({ queryKey: ["patients", "segments"] });
      }
    },
    onError: () => toast.error("Error al sincronizar el calendario.", { id: "calendar-sync", duration: 3000 }),
  });
}

export interface AgendaSearchResult {
  id: string;
  source: "gcal" | "appointment";
  title: string;
  start_at: string;
  patient_id: string | null;
}

export function useAgendaSearch(q: string) {
  return useQuery({
    queryKey: ["calendar", "search", q],
    queryFn: async () => {
      const { data } = await apiClient.get<{ data: AgendaSearchResult[] }>("/api/v1/calendar/search", {
        params: { q },
      });
      return data.data;
    },
    enabled: q.trim().length >= 2,
    staleTime: 1000 * 30,
  });
}
