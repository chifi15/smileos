"use client";

import { useEffect, useRef } from "react";
import { useAuthStore } from "@/stores/auth.store";
import apiClient, { setAccessToken, clearAccessToken } from "@/lib/api-client";
import { AuthUser } from "@/types";

// ─── Proactive token refresh ────────────────────────────────────────────────
// Refreshes the access token 60 s before it expires so background React Query
// fetches never hit an expired token and trigger a full-page reload.

let _proactiveTimer: ReturnType<typeof setTimeout> | null = null;

function decodeExp(token: string): number {
  try {
    const b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(b64)).exp * 1000; // ms
  } catch {
    return 0;
  }
}

export function scheduleProactiveRefresh(
  token: string,
  onExpired: () => void
) {
  if (_proactiveTimer) clearTimeout(_proactiveTimer);

  const delay = Math.max(0, decodeExp(token) - Date.now() - 60_000);
  if (delay === 0) return; // already near expiry — let the 401 interceptor handle it

  _proactiveTimer = setTimeout(async () => {
    try {
      const { data } = await apiClient.post<{ data: { access_token: string } }>(
        "/api/v1/auth/refresh"
      );
      const newToken = data.data.access_token;
      setAccessToken(newToken);
      scheduleProactiveRefresh(newToken, onExpired); // chain the next refresh
    } catch {
      clearAccessToken();
      onExpired();
    }
  }, delay);
}

export function clearProactiveRefresh() {
  if (_proactiveTimer) {
    clearTimeout(_proactiveTimer);
    _proactiveTimer = null;
  }
}

// El servidor gratuito puede tardar en despertar (hasta ~1 min). Solo un 401 significa "sin sesión":
// un timeout o un error de red se reintenta para no sacar al usuario por una demora.
const INIT_TIMEOUT_MS = 25_000;
const INIT_MAX_ATTEMPTS = 4;

function isUnauthorized(err: unknown): boolean {
  return (err as { response?: { status?: number } })?.response?.status === 401;
}

// ─── Provider ───────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, setUser, setInitialized, logout } = useAuthStore();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    if (isAuthenticated) {
      setInitialized();
      return;
    }

    async function initSession() {
      for (let attempt = 1; attempt <= INIT_MAX_ATTEMPTS; attempt++) {
        try {
          const { data: refreshData } = await apiClient.post<{
            data: { access_token: string };
          }>("/api/v1/auth/refresh", undefined, { timeout: INIT_TIMEOUT_MS });

          setAccessToken(refreshData.data.access_token);

          const { data: meData } = await apiClient.get<{
            data: AuthUser;
          }>("/api/v1/auth/me", { timeout: INIT_TIMEOUT_MS });

          setUser(meData.data, refreshData.data.access_token);

          scheduleProactiveRefresh(refreshData.data.access_token, () => {
            logout();
            window.location.href = "/login";
          });
          return;
        } catch (err) {
          // 401 = no hay sesión guardada (o expiró): se muestra el login.
          // Cualquier otra falla (servidor dormido, red): reintentar antes de rendirse.
          if (isUnauthorized(err) || attempt === INIT_MAX_ATTEMPTS) break;
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
      setInitialized();
    }

    initSession();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return <>{children}</>;
}
