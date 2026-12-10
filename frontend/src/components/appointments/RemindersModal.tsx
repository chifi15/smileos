"use client";

import { useEffect, useState } from "react";
import { addDays, subDays, format, parseISO, differenceInYears } from "date-fns";
import { es } from "date-fns/locale";
import { X, MessageCircle, Check } from "lucide-react";
import Link from "next/link";
import { useAppointments, useAutoLinkAppointments, useEditAppointment, useGuestMatches } from "@/hooks/useAppointments";
import { useCalendarEvents, useCalendarStatus, useLinkCalendarEventPatient, CalendarEvent } from "@/hooks/useCalendar";
import PatientSearch from "@/components/ui/PatientSearch";
import Spinner from "@/components/ui/Spinner";

const DEFAULT_TEMPLATE =
  "Hola {trato} {nombre}, te recordamos tu cita el {fecha} a las {hora} con {doctor}. ¿Nos confirmas tu asistencia? ¡Gracias!";
const OLD_DEFAULT_TEMPLATE =
  "Hola {nombre}, te recordamos tu cita el {fecha} a las {hora} con {doctor}. ¿Nos confirmas tu asistencia? ¡Gracias!";
const TEMPLATE_KEY = "smileos:reminder-template";
const ELDER_AGE = 60; // desde esta edad: don / doña
const ADULT_AGE = 18; // desde esta edad: Sr. / Sra.

/** Trato según sexo y edad: don/doña (60+), Sr./Sra. (18-59). Sin fecha de nacimiento: Sr./Sra.
 *  Menores de 18 o sin sexo registrado (M/F): sin trato. */
function treatment(gender?: string | null, birth?: string | null): string {
  if (gender !== "M" && gender !== "F") return "";
  if (birth) {
    const age = differenceInYears(new Date(), parseISO(birth));
    if (Number.isFinite(age)) {
      if (age < ADULT_AGE) return "";
      if (age >= ELDER_AGE) return gender === "F" ? "doña" : "don";
    }
  }
  return gender === "F" ? "Sra." : "Sr.";
}

const SENT_KEY = "smileos:reminders-sent";
const DEFAULT_COUNTRY_CODE = "505"; // Nicaragua: números de 8 dígitos se completan con este prefijo

function readLS(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeLS(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* sin almacenamiento disponible */ }
}

function waNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return null;
  return digits.length === 8 ? DEFAULT_COUNTRY_CODE + digits : digits;
}

export default function RemindersModal({ onClose }: { onClose: () => void }) {
  const [day, setDay] = useState(format(addDays(new Date(), 1), "yyyy-MM-dd"));
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const { data: ownAppts = [], isLoading: l1 } = useAppointments(day, day);
  const { data: guestMatches = {} } = useGuestMatches(day, day);
  const linkAppt = useEditAppointment();
  const autoLink = useAutoLinkAppointments();
  const [apptPickerFor, setApptPickerFor] = useState<string | null>(null);
  // Al abrir o cambiar de día, las reservas online se vinculan solas con su paciente (como las de Google)
  useEffect(() => {
    autoLink.mutate({ dateFrom: day, dateTo: day });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);
  const { data: calStatus } = useCalendarStatus();
  const calOn = calStatus?.configured ?? false;
  // El calendario guarda en UTC: se pide un día de margen y se filtra por día local
  const dayDate = parseISO(day);
  const { data: calEvents = [], isLoading: l2 } = useCalendarEvents(
    format(subDays(dayDate, 1), "yyyy-MM-dd"),
    format(addDays(dayDate, 1), "yyyy-MM-dd"),
    calOn,
  );
  const isLoading = l1 || (calOn && l2);
  const link = useLinkCalendarEventPatient();
  const [pickerFor, setPickerFor] = useState<string | null>(null);

  type Row = {
    key: string;
    scheduled_at: string;
    patient_name: string;
    dentist_name: string;
    contact_phone: string | null;
    trato: string;
    event?: CalendarEvent; // solo filas que vienen de Google Calendar
    apptId?: string;       // solo citas propias
    isGuest?: boolean;     // reserva online sin ficha de paciente
    patientId?: string | null;
    ownLink?: { method: string | null; confidence: number | null; online: boolean };
  };
  const ownKeys = new Set(ownAppts.map((a) => a.scheduled_at.slice(0, 16) + "|" + a.patient_name.toLowerCase()));
  // También se evita repetir un evento de Google si es la misma hora y el mismo paciente vinculado
  const ownPatientKeys = new Set(
    ownAppts.filter((a) => a.patient_id && a.patient_id !== "None").map((a) => a.scheduled_at.slice(0, 16) + "|" + a.patient_id)
  );
  const rows: Row[] = [
    ...ownAppts
      .filter((a) => a.status !== "cancelled" && a.status !== "completed" && a.status !== "no_show")
      .map((a) => ({
        key: `a-${a.id}`,
        scheduled_at: a.scheduled_at,
        patient_name: a.patient_name,
        dentist_name: a.dentist_name,
        contact_phone: a.contact_phone ?? a.guest_phone ?? null,
        trato: treatment(a.patient_gender, a.patient_birth_date),
        apptId: a.id,
        isGuest: a.patient_id === "None" || !a.patient_id,
        patientId: a.patient_id && a.patient_id !== "None" ? a.patient_id : null,
        ownLink: { method: a.match_method ?? null, confidence: a.match_confidence ?? null, online: a.source === "online" },
      })),
    ...calEvents
      .filter((e) => format(parseISO(e.start_at), "yyyy-MM-dd") === day)
      .filter((e) => !ownKeys.has(e.start_at.slice(0, 16) + "|" + (e.patient_name ?? e.title).toLowerCase()))
      .filter((e) => !(e.patient_id && ownPatientKeys.has(e.start_at.slice(0, 16) + "|" + e.patient_id)))
      .map((e) => ({
        event: e,
        key: `g-${e.id}`,
        patientId: e.patient_id ?? null,
        scheduled_at: e.start_at,
        patient_name: e.patient_name ?? e.title,
        dentist_name: "",
        // Teléfono de la ficha del paciente; si no hay, el que venga en la descripción del evento
        contact_phone: e.patient_phone ?? e.event_phone ?? null,
        trato: treatment(e.patient_gender, e.patient_birth_date),
      })),
  ];

  useEffect(() => {
    const t = readLS(TEMPLATE_KEY);
    if (t) setTemplate(t === OLD_DEFAULT_TEMPLATE ? DEFAULT_TEMPLATE : t);
    try { setSent(JSON.parse(readLS(SENT_KEY) ?? "{}")); } catch { setSent({}); }
  }, []);

  function changeTemplate(v: string) {
    setTemplate(v);
    writeLS(TEMPLATE_KEY, v);
  }

  function messageFor(a: Row): string {
    const when = parseISO(a.scheduled_at);
    return template
      .replaceAll("{trato} ", a.trato ? a.trato + " " : "")
      .replaceAll("{trato}", a.trato)
      .replaceAll("{nombre}", a.patient_name.split(" ")[0] || a.patient_name)
      .replaceAll("{fecha}", format(when, "EEEE d 'de' MMMM", { locale: es }))
      .replaceAll("{hora}", format(when, "h:mm a"))
      .replaceAll("{doctor}", a.dentist_name || "la clínica");
  }

  function markSent(a: Row) {
    const next = { ...sent, [`${a.key}:${a.scheduled_at}`]: true };
    setSent(next);
    writeLS(SENT_KEY, JSON.stringify(next));
  }

  function linkBadge(ev: CalendarEvent) {
    const pct = ev.match_confidence != null ? Math.round(ev.match_confidence * 100) : null;
    switch (ev.match_method) {
      case "telefono":
        return { text: "Vinculado por teléfono", cls: "text-green-700 dark:text-green-400" };
      case "manual":
        return ev.patient_id
          ? { text: "Vinculado a mano", cls: "text-blue-700 dark:text-blue-400" }
          : { text: "Sin paciente (a mano)", cls: "text-slate-500 dark:text-gray-400" };
      case "nombre":
        return pct != null && pct < 90
          ? { text: `Revisa: parecido por nombre (${pct} %)`, cls: "text-amber-700 dark:text-amber-400" }
          : { text: `Vinculado por nombre (${pct ?? 100} %)`, cls: "text-green-700 dark:text-green-400" };
      case "ambiguo":
        return { text: "Varios pacientes coinciden: elige uno", cls: "text-amber-700 dark:text-amber-400" };
      default:
        return ev.patient_id
          ? { text: "Vinculado", cls: "text-green-700 dark:text-green-400" }
          : { text: "Sin vincular", cls: "text-red-600 dark:text-red-400" };
    }
  }

  const list = [...rows].sort((x, y) => parseISO(x.scheduled_at).getTime() - parseISO(y.scheduled_at).getTime());

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-gray-800 shadow-2xl flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-2">
            <MessageCircle size={18} className="text-green-600 dark:text-green-400" />
            <span className="font-semibold text-sm text-slate-800 dark:text-white">Recordatorios de citas por WhatsApp</span>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-gray-700">
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3 overflow-y-auto">
          <div className="flex items-center gap-3">
            <label className="text-xs font-medium text-slate-600 dark:text-gray-300">Citas del día</label>
            <input
              type="date" value={day} onChange={(e) => setDay(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-1.5 text-sm"
            />
            <button
              onClick={() => setDay(format(addDays(new Date(), 1), "yyyy-MM-dd"))}
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
            >
              Mañana
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-gray-300 mb-1">
              Mensaje (puedes usar {"{trato}"}, {"{nombre}"}, {"{fecha}"}, {"{hora}"}, {"{doctor}"})
            </label>
            <textarea
              rows={3} value={template} onChange={(e) => changeTemplate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">
              Se abre WhatsApp con el mensaje listo; tú solo presionas enviar. Gratis, sin APIs.
            </p>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-8"><Spinner /></div>
          ) : list.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-gray-400">No hay citas pendientes para ese día.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-gray-700 rounded-xl border border-slate-100 dark:border-gray-700">
              {list.map((a) => {
                const num = waNumber(a.contact_phone);
                const done = !!sent[`${a.key}:${a.scheduled_at}`];
                return (
                  <li key={a.key} className="px-4 py-3">
                    <div className="flex items-center gap-3">
                    <span className="w-16 shrink-0 text-sm font-semibold text-slate-800 dark:text-white">
                      {format(parseISO(a.scheduled_at), "h:mm a")}
                    </span>
                    <div className="min-w-0 flex-1">
                      {a.patientId ? (
                        <Link
                          href={`/patients/${a.patientId}`}
                          className="block truncate text-sm text-slate-800 hover:text-blue-600 hover:underline dark:text-white dark:hover:text-blue-400"
                          title="Abrir expediente del paciente"
                        >
                          {a.patient_name}
                        </Link>
                      ) : (
                        <p className="truncate text-sm text-slate-800 dark:text-white">{a.patient_name}</p>
                      )}
                      <p className="truncate text-xs text-slate-500 dark:text-gray-400">
                        {a.dentist_name ? `${a.dentist_name} · ` : ""}{a.contact_phone || "sin teléfono (vincula el paciente)"}
                      </p>
                    </div>
                    {num ? (
                      <div className="flex items-center gap-1.5">
                        <a
                          href={`https://api.whatsapp.com/send?phone=${num}&text=${encodeURIComponent(messageFor(a))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => markSent(a)}
                          className="flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-700 transition-colors"
                        >
                          {done ? <Check size={13} /> : <MessageCircle size={13} />}
                          {done ? "Enviado" : "WhatsApp"}
                        </a>
                        <a
                          href={`https://web.whatsapp.com/send?phone=${num}&text=${encodeURIComponent(messageFor(a))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => markSent(a)}
                          className="rounded-lg border border-slate-200 dark:border-gray-600 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-gray-300 hover:bg-slate-50 dark:hover:bg-gray-700 transition-colors"
                          title="Abrir en WhatsApp Web"
                        >
                          Web
                        </a>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400 dark:text-gray-500">Sin teléfono</span>
                    )}
                    </div>
                    {!a.isGuest && a.apptId && a.ownLink?.online && (() => {
                      const { method, confidence } = a.ownLink!;
                      const pct = confidence != null ? Math.round(confidence * 100) : null;
                      const badge = method === "telefono"
                        ? { text: `Vinculado por teléfono con ${a.patient_name}`, cls: "text-green-700 dark:text-green-400" }
                        : method === "manual"
                          ? { text: `Vinculado a mano con ${a.patient_name}`, cls: "text-blue-700 dark:text-blue-400" }
                          : method === "nombre" && pct != null && pct < 90
                            ? { text: `Revisa: parecido por nombre con ${a.patient_name} (${pct} %)`, cls: "text-amber-700 dark:text-amber-400" }
                            : { text: `Vinculado por nombre con ${a.patient_name} (${pct ?? 100} %)`, cls: "text-green-700 dark:text-green-400" };
                      const open = apptPickerFor === a.key;
                      return (
                        <div className="mt-2 pl-[4.75rem] space-y-2">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                            <span className="text-slate-400 dark:text-gray-500">🌐 Reserva online</span>
                            <span className={badge.cls}>{badge.text}</span>
                            {a.patientId && (
                              <Link href={`/patients/${a.patientId}`} className="text-blue-600 hover:underline dark:text-blue-400">
                                Ver expediente
                              </Link>
                            )}
                            {!open && (
                              <button type="button" onClick={() => setApptPickerFor(a.key)} className="text-blue-600 dark:text-blue-400 hover:underline">
                                Cambiar paciente
                              </button>
                            )}
                          </div>
                          {open && (
                            <div className="flex items-start gap-2">
                              <div className="flex-1">
                                <PatientSearch
                                  value={null}
                                  placeholder="Buscar paciente por nombre o teléfono…"
                                  onChange={(p) => {
                                    if (p) {
                                      linkAppt.mutate({ id: a.apptId!, body: { patient_id: p.id } });
                                      setApptPickerFor(null);
                                    }
                                  }}
                                />
                              </div>
                              <button type="button" onClick={() => setApptPickerFor(null)} className="mt-2 text-xs text-slate-500 hover:underline dark:text-gray-400">
                                Cancelar
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    {a.isGuest && a.apptId && (() => {
                      const gm = guestMatches[a.apptId!];
                      const pct = gm?.confidence != null ? Math.round(gm.confidence * 100) : null;
                      const label = !gm || !gm.method
                        ? { text: "Reserva online · sin vincular a un paciente", cls: "text-red-600 dark:text-red-400" }
                        : gm.method === "ambiguo"
                          ? { text: "Reserva online · varios pacientes coinciden: elige uno", cls: "text-amber-700 dark:text-amber-400" }
                          : gm.method === "telefono"
                            ? { text: `Reserva online · coincide por teléfono con ${gm.patient?.name}`, cls: "text-green-700 dark:text-green-400" }
                            : (pct ?? 100) < 90
                              ? { text: `Reserva online · revisa: parecido por nombre con ${gm.patient?.name} (${pct} %)`, cls: "text-amber-700 dark:text-amber-400" }
                              : { text: `Reserva online · coincide por nombre con ${gm.patient?.name} (${pct ?? 100} %)`, cls: "text-green-700 dark:text-green-400" };
                      const open = apptPickerFor === a.key;
                      const link = (patientId: string) => {
                        linkAppt.mutate({ id: a.apptId!, body: { patient_id: patientId } });
                        setApptPickerFor(null);
                      };
                      return (
                        <div className="mt-2 pl-[4.75rem] space-y-2">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                            <span className={label.cls}>{label.text}</span>
                            {gm?.patient && gm.method !== "ambiguo" && (
                              <button
                                type="button"
                                disabled={linkAppt.isPending}
                                onClick={() => link(gm.patient!.id)}
                                className="font-medium text-green-700 hover:underline dark:text-green-400 disabled:opacity-60"
                              >
                                Vincular a {gm.patient.name}
                              </button>
                            )}
                            {!open && (
                              <button type="button" onClick={() => setApptPickerFor(a.key)} className="text-blue-600 dark:text-blue-400 hover:underline">
                                Buscar otro paciente
                              </button>
                            )}
                          </div>
                          {gm?.method === "ambiguo" && gm.candidates.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {gm.candidates.map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  disabled={linkAppt.isPending}
                                  onClick={() => link(c.id)}
                                  className="rounded-lg border border-slate-200 dark:border-gray-600 px-2.5 py-1 text-left text-xs text-slate-700 dark:text-gray-200 hover:bg-slate-50 dark:hover:bg-gray-700 disabled:opacity-60"
                                >
                                  <span className="font-medium">{c.name}</span>
                                  <span className="ml-1.5 text-slate-500 dark:text-gray-400">{c.phone || "sin teléfono"}</span>
                                </button>
                              ))}
                            </div>
                          )}
                          {open && (
                            <div className="flex items-start gap-2">
                              <div className="flex-1">
                                <PatientSearch
                                  value={null}
                                  placeholder="Buscar paciente por nombre o teléfono…"
                                  onChange={(p) => { if (p) link(p.id); }}
                                />
                              </div>
                              <button type="button" onClick={() => setApptPickerFor(null)} className="mt-2 text-xs text-slate-500 hover:underline dark:text-gray-400">
                                Cancelar
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    {a.event && (() => {
                      const ev = a.event;
                      const badge = linkBadge(ev);
                      const needsLink = !ev.patient_id || ev.match_method === "ambiguo";
                      const open = pickerFor === a.key || (needsLink && !num && pickerFor !== `x-${a.key}`);
                      return (
                        <div className="mt-2 pl-[4.75rem] space-y-2">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                            <span className={badge.cls}>{badge.text}</span>
                            {!open && (
                              <button
                                type="button"
                                onClick={() => setPickerFor(a.key)}
                                className="text-blue-600 dark:text-blue-400 hover:underline"
                              >
                                {ev.patient_id ? "Cambiar paciente" : "Vincular paciente"}
                              </button>
                            )}
                          </div>
                          {ev.match_method === "ambiguo" && (ev.candidates?.length ?? 0) > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {ev.candidates!.map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  disabled={link.isPending}
                                  onClick={() => link.mutate({ eventId: ev.id, patientId: c.id })}
                                  className="rounded-lg border border-slate-200 dark:border-gray-600 px-2.5 py-1 text-left text-xs text-slate-700 dark:text-gray-200 hover:bg-slate-50 dark:hover:bg-gray-700 disabled:opacity-60"
                                >
                                  <span className="font-medium">{c.name}</span>
                                  <span className="ml-1.5 text-slate-500 dark:text-gray-400">{c.phone || "sin teléfono"}</span>
                                </button>
                              ))}
                            </div>
                          )}
                          {open && (
                            <div className="flex items-start gap-2">
                              <div className="flex-1">
                                <PatientSearch
                                  value={null}
                                  placeholder="Buscar paciente por nombre o teléfono…"
                                  onChange={(p) => {
                                    if (p) {
                                      link.mutate({ eventId: ev.id, patientId: p.id });
                                      setPickerFor(null);
                                    }
                                  }}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => setPickerFor(`x-${a.key}`)}
                                className="mt-2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-gray-200"
                              >
                                Cerrar
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
