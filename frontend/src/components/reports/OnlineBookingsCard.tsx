"use client";

import { Globe } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import Spinner from "@/components/ui/Spinner";
import { useOnlineBookings } from "@/hooks/useReports";

export default function OnlineBookingsCard({ year, month }: { year: number; month: number | null }) {
  const { data, isLoading } = useOnlineBookings(year, month);

  return (
    <div className="rounded-xl bg-white dark:bg-gray-800 border border-slate-100 dark:border-gray-700 shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 dark:border-gray-700">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-gray-200">
          <Globe size={14} className="text-blue-500" /> Reservas online
        </p>
        <p className="mt-0.5 text-[11px] text-slate-400 dark:text-gray-500">
          Citas que los pacientes reservaron solos desde el link de reservas, según la fecha en que reservaron.
        </p>
      </div>
      {isLoading ? (
        <div className="flex justify-center py-8"><Spinner /></div>
      ) : !data || (data.total === 0 && data.trend.every((t) => t.count === 0)) ? (
        <p className="px-4 py-8 text-center text-sm text-slate-400 dark:text-gray-500">
          Todavía no hay reservas online en este período.
        </p>
      ) : (
        <div className="space-y-4 p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Reservas", value: data.total, cls: "text-slate-800 dark:text-white" },
              { label: "Completadas", value: data.completed, cls: "text-green-600 dark:text-green-400" },
              { label: "Pendientes", value: data.pending, cls: "text-blue-600 dark:text-blue-400" },
              { label: "Canceladas / no asistió", value: data.cancelled, cls: "text-rose-600 dark:text-rose-400" },
            ].map((k) => (
              <div key={k.label} className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-gray-700/40">
                <p className="text-[11px] text-slate-500 dark:text-gray-400">{k.label}</p>
                <p className={`text-xl font-bold ${k.cls}`}>{k.value}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-medium text-slate-600 dark:text-gray-300">Por mes ({year})</p>
              <div className="h-36">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.trend}>
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} />
                    <YAxis allowDecimals={false} width={24} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(v) => [`${v}`, "Reservas"]} />
                    <Bar dataKey="count" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs font-medium text-slate-600 dark:text-gray-300">Tratamientos que piden</p>
              {data.by_type.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-gray-500">Sin datos en este mes.</p>
              ) : (
                <ul className="space-y-1">
                  {data.by_type.map((t) => (
                    <li key={t.type} className="flex items-center justify-between text-sm">
                      <span className="truncate text-slate-700 dark:text-gray-300">{t.label}</span>
                      <span className="ml-3 shrink-0 font-semibold text-slate-800 dark:text-white">{t.count}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[11px] text-slate-400 dark:text-gray-500">
                {data.linked_to_patient} de {data.total} ya están vinculadas a la ficha de un paciente.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
