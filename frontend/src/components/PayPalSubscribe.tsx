"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import apiClient from "@/lib/api-client";

interface PayPalConfig {
  enabled: boolean;
  env?: string;
  client_id?: string;
  plans?: { pro: string; clinic: string };
  clinic_id?: string;
}

const PRICES: Record<"pro" | "clinic", { name: string; usd: number }> = {
  pro: { name: "Pro", usd: 29 },
  clinic: { name: "Clinic", usd: 59 },
};

/* eslint-disable @typescript-eslint/no-explicit-any */
function loadSdk(clientId: string): Promise<any> {
  const w = window as any;
  if (w.paypal) return Promise.resolve(w.paypal);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&vault=true&intent=subscription`;
    s.async = true;
    s.onload = () => resolve((window as any).paypal);
    s.onerror = () => reject(new Error("No se pudo cargar PayPal."));
    document.body.appendChild(s);
  });
}

export default function PayPalSubscribe({ currentPlan }: { currentPlan: string }) {
  const qc = useQueryClient();
  const { data: cfg } = useQuery({
    queryKey: ["paypal-config"],
    queryFn: async () => (await apiClient.get<{ data: PayPalConfig }>("/api/v1/billing/paypal/config")).data.data,
    staleTime: 10 * 60 * 1000,
  });
  const [choice, setChoice] = useState<"pro" | "clinic">("pro");
  const [loadError, setLoadError] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!cfg?.enabled || !cfg.client_id || !cfg.plans || !box.current) return;
    let cancelled = false;
    const el = box.current;
    el.innerHTML = "";
    loadSdk(cfg.client_id)
      .then((paypal) => {
        if (cancelled || !paypal) return;
        paypal
          .Buttons({
            style: { layout: "vertical", shape: "rect", label: "subscribe" },
            createSubscription: (_d: unknown, actions: any) =>
              actions.subscription.create({ plan_id: cfg.plans![choice], custom_id: cfg.clinic_id }),
            onApprove: async (data: { subscriptionID: string }) => {
              try {
                await apiClient.post("/api/v1/billing/paypal/confirm", { subscription_id: data.subscriptionID });
                toast.success("¡Listo! Tu plan ya está activo.");
                qc.invalidateQueries({ queryKey: ["billing-plan"] });
                qc.invalidateQueries({ queryKey: ["clinic-features"] });
              } catch {
                toast.error("PayPal recibió tu pago, pero no pudimos activar el plan. Escríbenos y lo resolvemos.");
              }
            },
            onError: () => toast.error("PayPal no pudo completar el pago. Inténtalo otra vez."),
          })
          .render(el);
      })
      .catch(() => setLoadError(true));
    return () => {
      cancelled = true;
      el.innerHTML = "";
    };
  }, [cfg, choice, qc]);

  if (!cfg?.enabled) return null;

  return (
    <div className="space-y-3 rounded-xl border border-slate-100 dark:border-gray-700 p-4">
      <p className="text-sm font-semibold text-slate-800 dark:text-white">Suscríbete con PayPal</p>
      <p className="text-xs text-slate-500 dark:text-gray-400">
        Se cobra cada mes de forma automática y puedes cancelar cuando quieras desde tu cuenta de PayPal.
        {cfg.env === "sandbox" && " (Modo de prueba: no se hace ningún cobro real.)"}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {(Object.keys(PRICES) as Array<"pro" | "clinic">).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setChoice(k)}
            className={`rounded-lg border px-3 py-2 text-left text-sm transition-all ${
              choice === k ? "border-blue-500 bg-blue-50 ring-1 ring-blue-500 dark:bg-blue-900/20" : "border-slate-200 dark:border-gray-600"
            }`}
          >
            <span className="font-semibold text-slate-800 dark:text-white">{PRICES[k].name}</span>
            <span className="block text-xs text-slate-500 dark:text-gray-400">
              ${PRICES[k].usd}/mes{currentPlan === k ? " · plan actual" : ""}
            </span>
          </button>
        ))}
      </div>
      {loadError ? (
        <p className="text-xs text-red-600">No se pudo cargar PayPal. Revisa tu conexión y recarga la página.</p>
      ) : (
        <div ref={box} />
      )}
    </div>
  );
}
