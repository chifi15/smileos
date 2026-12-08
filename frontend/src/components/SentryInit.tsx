"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/browser";
import { useAuthStore } from "@/stores/auth.store";

const DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;
let started = false;

function start() {
  if (started || !DSN) return;
  started = true;
  Sentry.init({
    dsn: DSN,
    environment: process.env.NODE_ENV,
    release: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,
    // Solo errores: sin trazas de rendimiento ni grabación de pantalla
    tracesSampleRate: 0,
    // Ruido que no es un fallo de la app
    ignoreErrors: [
      "ResizeObserver loop",
      "Network Error",
      "Request aborted",
      "canceled",
      /Loading chunk \d+ failed/,
      /status code 4\d\d/,
    ],
    // Es una app con datos médicos: no guardar textos de pantalla ni consola
    beforeBreadcrumb(crumb) {
      if (crumb.category === "ui.click" || crumb.category === "ui.input" || crumb.category === "console") return null;
      return crumb;
    },
    beforeSend(event) {
      if (event.request?.url) event.request.url = event.request.url.split("?")[0];
      delete event.user?.email;
      delete event.user?.username;
      delete event.user?.ip_address;
      return event;
    },
  });
}

export default function SentryInit() {
  const user = useAuthStore((s) => s.user);

  useEffect(() => { start(); }, []);

  useEffect(() => {
    if (!DSN) return;
    if (user) {
      Sentry.setUser({ id: user.id });
      Sentry.setTag("clinic_id", user.clinic_id);
    } else {
      Sentry.setUser(null);
    }
  }, [user]);

  return null;
}
