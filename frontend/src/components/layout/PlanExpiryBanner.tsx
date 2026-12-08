"use client";

import { AlertTriangle } from "lucide-react";
import { usePlanStatus } from "@/hooks/useBilling";

/** Aviso cuando la suscripción de pago está por vencer (7 días o menos) o ya venció. */
export default function PlanExpiryBanner() {
  const { data: plan } = usePlanStatus();
  if (!plan || plan.days_left === null) return null;

  const expired = plan.is_expired || plan.days_left < 0;
  if (!expired && plan.days_left > 7) return null;

  const msg = expired
    ? "Tu suscripción venció y la cuenta volvió al plan gratuito. Contacta a SmileOS para renovarla."
    : plan.days_left === 0
    ? "Tu suscripción vence hoy. Contacta a SmileOS para renovarla."
    : `Tu suscripción vence en ${plan.days_left} ${plan.days_left === 1 ? "día" : "días"}. Contacta a SmileOS para renovarla.`;

  return (
    <div
      className={`flex items-center gap-2 px-4 py-2 text-sm ${
        expired
          ? "bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-200"
          : "bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200"
      }`}
    >
      <AlertTriangle size={16} className="shrink-0" />
      {msg}
    </div>
  );
}
