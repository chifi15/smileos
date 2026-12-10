"use client";

import { useEffect, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { LifeBuoy, Lightbulb, Bug, Send, Bot, MessageCircle, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import Spinner from "@/components/ui/Spinner";
import AssistantChat from "@/components/support/AssistantChat";
import {
  useSupportMessages, useSendSupportMessage, useMarkSupportRead, useSupportUnread, useClearSupportConversation,
  type SupportKind, type SupportMessage,
} from "@/hooks/useSupport";

const KINDS: { value: SupportKind; label: string; hint: string; icon: typeof LifeBuoy }[] = [
  { value: "ayuda", label: "Necesito ayuda", hint: "Cuéntanos qué no te sale o qué no entiendes.", icon: LifeBuoy },
  { value: "peticion", label: "Pedir un cambio o función", hint: "¿Quieres que smileos haga algo nuevo o distinto en tu clínica?", icon: Lightbulb },
  { value: "problema", label: "Reportar un problema", hint: "Algo falla o se ve mal. Cuéntanos qué pasó y en qué pantalla.", icon: Bug },
];

const KIND_LABEL: Record<string, string> = { ayuda: "Ayuda", peticion: "Petición", problema: "Problema", respuesta: "" };

function Bubble({ m }: { m: SupportMessage }) {
  const mine = m.sender === "clinic";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
          mine
            ? "bg-blue-600 text-white rounded-br-md"
            : "bg-slate-100 text-slate-800 dark:bg-gray-700 dark:text-gray-100 rounded-bl-md"
        }`}
      >
        <div className={`mb-0.5 text-[10px] font-semibold uppercase tracking-wide ${mine ? "text-white/70" : "text-slate-400 dark:text-gray-400"}`}>
          {mine ? [m.author, KIND_LABEL[m.kind]].filter(Boolean).join(" · ") : "Soporte smileos"}
        </div>
        <p className="whitespace-pre-wrap break-words">{m.body}</p>
        {m.created_at && (
          <div className={`mt-1 text-[10px] ${mine ? "text-white/60" : "text-slate-400 dark:text-gray-400"}`}>
            {format(parseISO(m.created_at), "d MMM, h:mm a", { locale: es })}
          </div>
        )}
      </div>
    </div>
  );
}

function SupportChat() {
  const { data: messages, isLoading } = useSupportMessages();
  const send = useSendSupportMessage();
  const markRead = useMarkSupportRead();
  const clear = useClearSupportConversation();
  const [confirmClear, setConfirmClear] = useState(false);
  const [kind, setKind] = useState<SupportKind>("ayuda");
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  // Al abrir la página (o llegar una respuesta) los mensajes de soporte quedan como leídos
  useEffect(() => {
    const n = messages?.length ?? 0;
    if (n !== lastCount.current) {
      lastCount.current = n;
      endRef.current?.scrollIntoView({ behavior: "smooth" });
      if (messages?.some((m) => m.sender === "admin")) markRead.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  const current = KINDS.find((k) => k.value === kind)!;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    send.mutate(
      { kind, body },
      {
        onSuccess: () => setText(""),
        onError: (err: unknown) => {
          const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
          toast.error(msg || "No se pudo enviar el mensaje. Inténtalo de nuevo.");
        },
      },
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-3 flex items-start justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-gray-400">
          Escríbenos si necesitas ayuda, quieres un cambio en tu clínica o una función nueva. Te respondemos aquí mismo.
        </p>
        {!!messages?.length && (
          confirmClear ? (
            <div className="flex shrink-0 items-center gap-2 text-xs">
              <span className="text-slate-500 dark:text-gray-400">¿Borrar la conversación?</span>
              <button
                onClick={() => clear.mutate(undefined, { onSettled: () => setConfirmClear(false) })}
                disabled={clear.isPending}
                className="rounded-lg bg-red-600 px-2.5 py-1 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                Sí, borrar
              </button>
              <button onClick={() => setConfirmClear(false)} className="text-slate-500 hover:underline dark:text-gray-400">
                Cancelar
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmClear(true)}
              className="flex shrink-0 items-center gap-1 text-xs text-slate-400 hover:text-red-500"
              title="Quita esta conversación de tu pantalla. Podrás escribir de nuevo cuando quieras."
            >
              <Trash2 size={13} /> Borrar conversación
            </button>
          )
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
        {isLoading ? (
          <div className="flex h-full items-center justify-center"><Spinner /></div>
        ) : !messages?.length ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-slate-400 dark:text-gray-500">
            <LifeBuoy size={32} />
            <p className="text-sm">Todavía no hay mensajes. Escribe el primero abajo.</p>
          </div>
        ) : (
          messages.map((m) => <Bubble key={m.id} m={m} />)
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className="mt-3 space-y-2">
        <div className="flex flex-wrap gap-2">
          {KINDS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => setKind(value)}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                kind === value
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700"
              }`}
            >
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-400 dark:text-gray-500">{current.hint}</p>
        <div className="flex gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit(e);
            }}
            maxLength={2000}
            rows={3}
            placeholder="Escribe tu mensaje…"
            className="flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 placeholder-slate-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
          />
          <button
            type="submit"
            disabled={send.isPending || !text.trim()}
            className="flex items-center gap-1.5 self-end rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            <Send size={15} /> Enviar
          </button>
        </div>
      </form>
    </div>
  );
}

export default function SupportPage() {
  const [tab, setTab] = useState<"asistente" | "soporte">("asistente");
  const { data: unread = 0 } = useSupportUnread();

  const tabs = [
    { key: "asistente" as const, label: "Asistente con IA", icon: Bot },
    { key: "soporte" as const, label: "Hablar con soporte", icon: MessageCircle },
  ];

  return (
    <div className="mx-auto flex h-[calc(100vh-8rem)] max-w-3xl flex-col">
      <div className="mb-3">
        <h1 className="text-xl font-bold text-slate-800 dark:text-white">Ayuda y soporte</h1>
        <p className="text-sm text-slate-500 dark:text-gray-400">
          Pregunta al asistente cómo usar smileos, o escríbenos para pedir ayuda, un cambio o una función nueva.
          También puedes escribirnos a{" "}
          <a href="mailto:contacto@smileosapp.com" className="font-medium text-blue-600 hover:underline dark:text-blue-400">
            contacto@smileosapp.com
          </a>.
        </p>
      </div>

      <div className="mb-3 flex gap-1 border-b border-slate-200 dark:border-gray-700">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
              tab === key
                ? "border-blue-600 text-blue-600 dark:text-blue-400"
                : "border-transparent text-slate-500 hover:text-slate-700 dark:text-gray-400 dark:hover:text-gray-200"
            }`}
          >
            <Icon size={15} /> {label}
            {key === "soporte" && unread > 0 && (
              <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">{unread}</span>
            )}
          </button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        {tab === "asistente" ? <AssistantChat onContactSupport={() => setTab("soporte")} /> : <SupportChat />}
      </div>
    </div>
  );
}
