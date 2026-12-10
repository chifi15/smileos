"use client";

import dynamic from "next/dynamic";
import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { MoreHorizontal, MessageCircle, CalendarPlus, RefreshCw, Trash2, RotateCcw, X, Link2, Check, Copy, QrCode, Search } from "lucide-react";
import { useAppointments, useDeletedAppointments, useRestoreAppointment } from "@/hooks/useAppointments";
import { useClinicUsers } from "@/hooks/useUsers";
import { useCalendarEvents, useSyncCalendar, useCalendarStatus, useAgendaSearch } from "@/hooks/useCalendar";
import { AppointmentFull } from "@/types";
import { useAuthStore } from "@/stores/auth.store";
import { useWorkingHours } from "@/hooks/useSettings";
import Button from "@/components/ui/Button";
import Select from "@/components/ui/Select";
import Spinner from "@/components/ui/Spinner";
import AppointmentDetailModal from "@/components/appointments/AppointmentDetailModal";
import NewAppointmentModal from "@/components/appointments/NewAppointmentModal";
import QrModal from "@/components/ui/QrModal";
import RemindersModal from "@/components/appointments/RemindersModal";

const AppointmentCalendar = dynamic(
  () => import("@/components/appointments/AppointmentCalendar"),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center py-32">
        <Spinner size="lg" />
      </div>
    ),
  }
);

function currentWeekRange() {
  const today = new Date();
  const dow = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - dow + (dow === 0 ? -6 : 1));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return {
    from: format(monday, "yyyy-MM-dd"),
    to: format(sunday, "yyyy-MM-dd"),
  };
}

function AgendaSearch({ onPick }: { onPick: (dateStr: string) => void }) {
  const [text, setText] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  const { data: results = [], isFetching } = useAgendaSearch(debounced);

  return (
    <div className="relative">
      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
      <input
        value={text}
        onChange={(e) => { setText(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
        placeholder="Buscar paciente en la agenda..."
        className="w-64 rounded-lg border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-700 dark:text-white pl-8 pr-8 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      {text && (
        <button
          type="button"
          onClick={() => { setText(""); setDebounced(""); setOpen(false); }}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
        >
          <X size={14} />
        </button>
      )}
      {open && debounced.length >= 2 && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-1 w-96 max-h-80 overflow-y-auto rounded-xl border border-slate-200 dark:border-gray-600 bg-white dark:bg-gray-800 shadow-xl">
            {isFetching && results.length === 0 ? (
              <div className="flex justify-center py-6"><Spinner /></div>
            ) : results.length === 0 ? (
              <p className="px-4 py-5 text-center text-sm text-slate-400 dark:text-gray-500">Sin resultados</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-gray-700">
                {results.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => { onPick(format(parseISO(r.start_at), "yyyy-MM-dd")); setOpen(false); }}
                      className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-gray-700/60 transition-colors"
                    >
                      <span className="min-w-0 truncate text-sm font-medium text-slate-800 dark:text-white">{r.title}</span>
                      <span className="shrink-0 text-xs text-slate-500 dark:text-gray-400">
                        {format(parseISO(r.start_at), "d MMM yyyy · HH:mm", { locale: es })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function AppointmentsPageInner() {
  const searchParams = useSearchParams();
  const initialDate = searchParams.get("date") || undefined;
  const [range, setRange] = useState(() => {
    if (initialDate) {
      const d = new Date(initialDate);
      const dow = d.getDay();
      const monday = new Date(d);
      monday.setDate(d.getDate() - dow + (dow === 0 ? -6 : 1));
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      return { from: format(monday, "yyyy-MM-dd"), to: format(sunday, "yyyy-MM-dd") };
    }
    return currentWeekRange();
  });
  const [selectedAppt, setSelectedAppt] = useState<AppointmentFull | null>(null);
  const [newApptDateStr, setNewApptDateStr] = useState<string | null>(null);
  const [dentistFilter, setDentistFilter] = useState("all");
  const [showTrash, setShowTrash] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [showReminders, setShowReminders] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [gotoDate, setGotoDate] = useState<string | null>(null);
  const user = useAuthStore((s) => s.user);
  const { data: settingsData } = useWorkingHours();
  const clinicSlug = settingsData?.clinic_slug || user?.clinic_slug;

  function copyBookingLink() {
    const slug = clinicSlug;
    if (!slug) return;
    const url = `${window.location.origin}/reservar/${slug}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }
  const { data: deletedAppts = [] } = useDeletedAppointments();
  const restore = useRestoreAppointment();

  const { data: appointments = [] } = useAppointments(range.from, range.to);
  const { data: users = [] } = useClinicUsers();
  const { data: calendarStatus } = useCalendarStatus();
  const { data: gcalEvents = [] } = useCalendarEvents(range.from, range.to, calendarStatus?.configured ?? false);
  const syncCalendar = useSyncCalendar(true);
  const syncCalendarFull = useSyncCalendar(false);

  const filteredAppointments =
    dentistFilter === "all"
      ? appointments
      : appointments.filter((a) => a.dentist_id === dentistFilter);

  const dentists = users.filter((u) => u.role === "dentist" || u.role === "clinic_owner");

  const dentistOptions = [
    { value: "all", label: "Todos los dentistas" },
    ...dentists.map((u) => ({ value: u.id, label: u.full_name })),
  ];

  const statusCounts = filteredAppointments.reduce(
    (acc, a) => {
      acc[a.status] = (acc[a.status] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  return (
    <div className="flex h-full flex-col">
      {/* Page header */}
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-gray-700 bg-white dark:bg-gray-800 px-4 sm:px-6 py-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold text-slate-800 dark:text-white">Agenda</h1>
            {(syncCalendar.isPending || syncCalendarFull.isPending) && (
              <span className="flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-600 dark:bg-blue-900/30 dark:text-blue-300">
                <RefreshCw size={12} className="animate-spin" />
                Sincronizando…
              </span>
            )}
          </div>
          {filteredAppointments.length > 0 && (
            <p className="text-sm text-slate-500 dark:text-gray-400">
              {filteredAppointments.length} citas en vista
              {statusCounts.completed ? ` · ${statusCounts.completed} completadas` : ""}
              {statusCounts.in_progress ? ` · ${statusCounts.in_progress} en progreso` : ""}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <AgendaSearch onPick={(d) => setGotoDate(`${d}#${Date.now()}`)} />
          {dentists.length > 1 && (
            <Select
              value={dentistFilter}
              onChange={(e) => setDentistFilter(e.target.value)}
              options={dentistOptions}
              className="w-52 text-sm"
            />
          )}
          <button
            onClick={() => setShowReminders(true)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-gray-600 px-3 py-2 text-sm font-medium text-slate-600 dark:text-gray-300 hover:border-green-300 hover:text-green-600 dark:hover:text-green-400 transition-colors"
            title="Recordar citas a los pacientes por WhatsApp"
          >
            <MessageCircle size={15} />
            Recordatorios
          </button>

          {/* Menú "Más": acciones secundarias */}
          <div className="relative">
            <button
              onClick={() => setShowMore((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-gray-600 px-3 py-2 text-sm font-medium text-slate-600 dark:text-gray-300 hover:border-slate-300 transition-colors"
              title="Más opciones"
            >
              <MoreHorizontal size={16} />
              Más
              {deletedAppts.length > 0 && (
                <span className="rounded-full bg-slate-100 dark:bg-gray-700 px-1.5 text-[10px]">{deletedAppts.length}</span>
              )}
            </button>
            {showMore && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setShowMore(false)} />
                <div className="absolute right-0 z-40 mt-1 w-60 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-lg py-1 text-sm">
                  {[
                    ...(calendarStatus?.configured
                      ? [
                          { icon: <RefreshCw size={14} />, label: "Sincronizar calendario (rápido)", onClick: () => syncCalendar.mutate() },
                          { icon: <RefreshCw size={14} />, label: "Sincronizar calendario (completo)", onClick: () => syncCalendarFull.mutate() },
                        ]
                      : []),
                    ...(clinicSlug
                      ? [
                          { icon: <Link2 size={14} />, label: "Ver página de reservas", onClick: () => window.open(`/reservar/${clinicSlug}`, "_blank", "noopener,noreferrer") },
                          { icon: copied ? <Check size={14} className="text-green-500" /> : <Copy size={14} />, label: copied ? "¡Enlace copiado!" : "Copiar enlace de reservas", onClick: copyBookingLink, keepOpen: true },
                          { icon: <QrCode size={14} />, label: "Ver QR de reservas", onClick: () => setShowQr(true) },
                        ]
                      : []),
                    { icon: <Trash2 size={14} />, label: `Citas eliminadas${deletedAppts.length > 0 ? ` (${deletedAppts.length})` : ""}`, onClick: () => setShowTrash(true) },
                  ].map((item) => (
                    <button
                      key={item.label}
                      onClick={() => {
                        item.onClick();
                        if (!item.keepOpen) setShowMore(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-slate-700 dark:text-gray-200 hover:bg-slate-50 dark:hover:bg-gray-700"
                    >
                      <span className="text-slate-400 dark:text-gray-400">{item.icon}</span>
                      {item.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <Button onClick={() => setNewApptDateStr(format(new Date(), "yyyy-MM-dd") + "T09:00:00")}>
            <CalendarPlus size={16} />
            Nueva cita
          </Button>
        </div>
      </div>

      {/* Status legend */}
      <div className="flex items-center gap-4 px-6 py-2 bg-white dark:bg-gray-800 border-b border-slate-100 dark:border-gray-700">
        {[
          { color: "bg-slate-400", label: "Programada" },
          { color: "bg-blue-500", label: "Confirmada" },
          { color: "bg-amber-400", label: "En progreso" },
          { color: "bg-green-500", label: "Completada" },
          { color: "bg-rose-500", label: "No asistió" },
          ...(calendarStatus?.configured ? [{ color: "bg-violet-500", label: "Google Calendar" }] : []),
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            <div className={`h-2.5 w-2.5 rounded-full ${color}`} />
            <span className="text-xs text-slate-500 dark:text-gray-400">{label}</span>
          </div>
        ))}
      </div>

      {/* Calendar */}
      <div className="flex-1 overflow-auto p-6">
        <AppointmentCalendar
          appointments={filteredAppointments}
          calendarEvents={gcalEvents}
          onEventClick={setSelectedAppt}
          onDateClick={setNewApptDateStr}
          onDatesSet={(from, to) => setRange({ from, to })}
          initialDate={initialDate}
          gotoDate={gotoDate}
        />
      </div>

      {/* Modals */}
      <AppointmentDetailModal
        appointment={selectedAppt}
        onClose={() => setSelectedAppt(null)}
      />
      <NewAppointmentModal
        dateStr={newApptDateStr}
        onClose={() => setNewApptDateStr(null)}
      />
      {showQr && clinicSlug && (
        <QrModal
          url={`${window.location.origin}/reservar/${clinicSlug}`}
          onClose={() => setShowQr(false)}
        />
      )}

      {showReminders && <RemindersModal onClose={() => setShowReminders(false)} />}

      {/* Papelera modal */}
      {showTrash && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-gray-800 shadow-2xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-gray-700">
              <h3 className="font-semibold text-slate-800 dark:text-white">Citas eliminadas</h3>
              <button onClick={() => setShowTrash(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-gray-300"><X size={18} /></button>
            </div>
            <div className="overflow-y-auto flex-1">
              {deletedAppts.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-12 text-slate-400">
                  <Trash2 size={36} strokeWidth={1.2} />
                  <p className="text-sm">No hay citas eliminadas.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-gray-700">
                  {deletedAppts.map((appt) => (
                    <div key={appt.id} className="flex items-center justify-between px-5 py-3">
                      <div>
                        <p className="text-sm font-medium text-slate-700 dark:text-gray-200">{appt.patient_name || "Sin paciente"}</p>
                        <p className="text-xs text-slate-400 dark:text-gray-500 mt-0.5">
                          {format(parseISO(appt.scheduled_at), "dd/MM/yyyy HH:mm")} · {appt.dentist_name}
                        </p>
                      </div>
                      <button
                        onClick={() => restore.mutate(appt.id, { onSuccess: () => {} })}
                        disabled={restore.isPending}
                        className="flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-700 bg-blue-50 dark:bg-blue-900/20 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 disabled:opacity-50 transition-colors"
                      >
                        <RotateCcw size={12} />
                        Restaurar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AppointmentsPage() {
  return (
    <Suspense>
      <AppointmentsPageInner />
    </Suspense>
  );
}
