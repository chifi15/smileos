"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Send, MessageCircle, RotateCcw } from "lucide-react";
import { useAskAssistant, type AiTurn } from "@/hooks/useSupport";

const SUGGESTIONS = [
  "¿Cómo agrego un usuario a mi clínica?",
  "¿Qué es la utilidad real en Reportes?",
  "¿Cómo activo la reserva online?",
  "¿Para qué sirve \"Ya cubierta\" en las categorías de egreso?",
];

const GREETING =
  "Hola, soy el asistente de smileos. Pregúntame cómo usar la plataforma: pacientes, agenda, finanzas, reportes, configuración…";

export default function AssistantChat({ onContactSupport }: { onContactSupport: () => void }) {
  const [turns, setTurns] = useState<AiTurn[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const ask = useAskAssistant();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, ask.isPending]);

  function send(question: string) {
    const q = question.trim();
    if (!q || ask.isPending) return;
    const next: AiTurn[] = [...turns, { role: "user", content: q }];
    setTurns(next);
    setText("");
    setError(null);
    ask.mutate(next, {
      onSuccess: (answer) => setTurns((t) => [...t, { role: "assistant", content: answer }]),
      onError: (err: unknown) => {
        const e = err as { response?: { data?: { error?: { message?: string }; detail?: string } } };
        setError(
          e?.response?.data?.error?.message || e?.response?.data?.detail ||
            "No se pudo obtener una respuesta. Inténtalo de nuevo o escribe a soporte.",
        );
      },
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
        <div className="flex gap-2">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300">
            <Bot size={15} />
          </div>
          <div className="max-w-[85%] rounded-2xl rounded-tl-md bg-slate-100 px-4 py-2.5 text-sm text-slate-800 dark:bg-gray-700 dark:text-gray-100">
            {GREETING}
          </div>
        </div>

        {turns.length === 0 && (
          <div className="flex flex-wrap gap-2 pl-9">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                className="rounded-full border border-slate-200 px-3 py-1.5 text-left text-xs text-slate-600 transition-colors hover:bg-slate-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {turns.map((t, i) =>
          t.role === "user" ? (
            <div key={i} className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-blue-600 px-4 py-2.5 text-sm text-white">
                <p className="whitespace-pre-wrap break-words">{t.content}</p>
              </div>
            </div>
          ) : (
            <div key={i} className="flex gap-2">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300">
                <Bot size={15} />
              </div>
              <div className="max-w-[85%] rounded-2xl rounded-tl-md bg-slate-100 px-4 py-2.5 text-sm text-slate-800 dark:bg-gray-700 dark:text-gray-100">
                <p className="whitespace-pre-wrap break-words">{t.content}</p>
              </div>
            </div>
          ),
        )}

        {ask.isPending && (
          <div className="flex gap-2">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300">
              <Bot size={15} />
            </div>
            <div className="rounded-2xl rounded-tl-md bg-slate-100 px-4 py-2.5 text-sm text-slate-500 dark:bg-gray-700 dark:text-gray-300">
              Escribiendo…
            </div>
          </div>
        )}

        {error && <p className="pl-9 text-xs text-red-500">{error}</p>}
        <div ref={endRef} />
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-400 dark:text-gray-500">
        <span>Las respuestas las genera una IA y pueden tener errores. No escribas datos de pacientes.</span>
        <div className="flex shrink-0 items-center gap-3">
          {turns.length > 0 && (
            <button
              onClick={() => { setTurns([]); setError(null); }}
              className="flex items-center gap-1 text-slate-500 hover:text-slate-700 dark:text-gray-400 dark:hover:text-gray-200"
            >
              <RotateCcw size={13} /> Nueva conversación
            </button>
          )}
          <button onClick={onContactSupport} className="flex items-center gap-1 font-medium text-blue-600 hover:underline dark:text-blue-400">
            <MessageCircle size={13} /> Hablar con soporte
          </button>
        </div>
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); send(text); }}
        className="mt-2 flex gap-2"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={1500}
          placeholder="Escribe tu pregunta…"
          className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 placeholder-slate-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
        />
        <button
          type="submit"
          disabled={ask.isPending || !text.trim()}
          className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
        >
          <Send size={15} /> Preguntar
        </button>
      </form>
    </div>
  );
}
