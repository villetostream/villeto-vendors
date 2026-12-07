/**
 * API CLIENT
 * Central axios instance for all API calls.
 *
 * Company/tenant scoping now comes from the JWT itself (companyId claim,
 * set server-side on login/switch-company) — NOT an X-Org-Id header. This
 * replaced the earlier header-based design specifically because it lets
 * two tabs silently diverge (tab A switches company, tab B keeps sending
 * the old header and gets tab-A's-old data mixed with tab-B's-new token).
 * A superseded JWT is the enforcement point instead: see
 * lib/hooks/useCompany.ts for the switch flow and the cross-tab broadcast
 * that keeps other tabs from acting on a stale context.
 */

import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from "axios";
import Cookies from "js-cookie";
import { AUTH_COOKIE_NAMES } from "@/lib/constants/auth";
import { broadcastAuthEvent } from "@/lib/utils/authBroadcast";
import { clearAllClientSessionState } from "@/lib/security/session";
import { getApiBaseUrl } from "@/lib/security/urls";

const BASE_URL = getApiBaseUrl();

let inMemoryLegalEntityId: string | null = null;

/**
 * Synchronously mirrors the active legal entity ID for Axios request interceptors
 * so requests fired immediately after switching entities always attach the new
 * `X-Villeto-Legal-Entity` header without waiting for cookie flush.
 */
export function setClientLegalEntityId(legalEntityId: string | null): void {
  inMemoryLegalEntityId = legalEntityId || null;
}

function getActiveLegalEntityId(): string | null {
  if (inMemoryLegalEntityId) return inMemoryLegalEntityId;
  const fromCookie = Cookies.get(AUTH_COOKIE_NAMES.activeLegalEntityId);
  if (fromCookie) {
    inMemoryLegalEntityId = fromCookie;
    return fromCookie;
  }
  if (typeof window !== "undefined") {
    try {
      const raw = sessionStorage.getItem("villeto-company");
      if (raw) {
        const parsed = JSON.parse(raw);
        const fromStorage = parsed?.state?.activeLegalEntityId;
        if (typeof fromStorage === "string" && fromStorage) {
          inMemoryLegalEntityId = fromStorage;
          return fromStorage;
        }
      }
    } catch {
      // Ignore storage read errors
    }
  }
  return null;
}

/**
 * Endpoints a vendor can hit *without* an existing session. A 401 from one
 * of these almost always means "wrong credentials" or "invalid/expired
 * token", not "your session expired" — so it must NOT trigger the global
 * clear-cookies-and-hard-redirect behavior below.
 */
const PUBLIC_AUTH_PATHS = [
  "/vendors/auth/login",
  "/auth/invite/validate",
  "/vendors/invitations/accept",
  "/vendors/invitations/preview",
];

function isPublicAuthRequest(url?: string): boolean {
  if (!url) return false;
  return PUBLIC_AUTH_PATHS.some((path) => url.includes(path));
}

function handleSessionExpired() {
  clearAllClientSessionState();
  if (typeof window !== "undefined") {
    // Don't force-redirect if the user is on a public page that doesn't
    // require a session — /invite and /signup are entry points for new
    // vendors who have no auth token yet.
    const publicPaths = ["/invite", "/signup", "/auth/login"];
    const isPublicPage = publicPaths.some((p) =>
      window.location.pathname.startsWith(p)
    );
    if (isPublicPage) return;

    // Tell any other open tabs their session/token is gone too — a
    // superseded or expired token in tab A should not let tab B keep
    // acting on a company context that's no longer valid anywhere.
    broadcastAuthEvent({ type: "logout" });
    window.location.href = "/auth/login";
  }
}

function shouldAttachLegalEntityHeader(url?: string): boolean {
  if (!url) return false;
  // Exempt listing the company's legal entities themselves so we always see all entities
  if (/\/vendor-network\/v2\/me\/companies\/[^/]+\/legal-entities/.test(url)) {
    return false;
  }
  // Exact exemption for company list & global invitation inbox (unless caller passed header explicitly)
  if (
    url === "/vendor-network/me/companies" ||
    url.startsWith("/vendor-network/me/companies?") ||
    url === "/vendors/me/companies" ||
    url.startsWith("/vendors/me/companies?") ||
    url === "/vendor-network/v2/me/entity-invitations" ||
    url.startsWith("/vendor-network/v2/me/entity-invitations?")
  ) {
    return false;
  }
  return !PUBLIC_AUTH_PATHS.some((path) => url.includes(path)) &&
    !url.includes("/vendors/auth/") &&
    !url.includes("/vendors/me/switch-company");
}

function hasExplicitLegalEntityHeader(headers: any): boolean {
  if (!headers) return false;
  if (typeof headers.has === "function") {
    return Boolean(headers.has("X-Villeto-Legal-Entity"));
  }
  return Object.keys(headers).some(
    (key) => key.toLowerCase() === "x-villeto-legal-entity" && headers[key] !== undefined
  );
}

function setHeaderValue(headers: any, name: string, value: string): void {
  if (typeof headers.set === "function") {
    headers.set(name, value);
  } else {
    headers[name] = value;
  }
}

function attachAuthInterceptors(
  instance: AxiosInstance,
  fallbackMessage: string,
  stripContentType = false
): void {
  instance.interceptors.request.use(
    (config: InternalAxiosRequestConfig) => {
      const token = Cookies.get(AUTH_COOKIE_NAMES.authToken);
      if (token) {
        setHeaderValue(config.headers, "Authorization", `Bearer ${token}`);
      }
      const activeLegalEntityId = getActiveLegalEntityId();
      if (
        activeLegalEntityId &&
        shouldAttachLegalEntityHeader(config.url) &&
        !hasExplicitLegalEntityHeader(config.headers)
      ) {
        setHeaderValue(config.headers, "X-Villeto-Legal-Entity", activeLegalEntityId);
      }
      if (stripContentType) {
        if (typeof (config.headers as any).delete === "function") {
          (config.headers as any).delete("Content-Type");
        } else {
          delete config.headers["Content-Type"];
        }
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  instance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const status = error.response?.status;

      if (status === 401 && !isPublicAuthRequest(error.config?.url)) {
        handleSessionExpired();
      }

      const responseData = error.response?.data as Record<string, any> | undefined;
      const apiError = {
        message: responseData?.message ?? error.message ?? fallbackMessage,
        status,
        code: responseData?.code as string | undefined,
        missingRequests: Array.isArray(responseData?.missingRequests)
          ? (responseData.missingRequests as string[])
          : undefined,
        data: responseData,
      };

      return Promise.reject(apiError);
    }
  );
}

export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 30_000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

attachAuthInterceptors(apiClient, "An unexpected error occurred");

// ─────────────────────────────────────────────
// MULTIPART CLIENT (file uploads)
// ─────────────────────────────────────────────

export const uploadClient = axios.create({
  baseURL: BASE_URL,
  timeout: 120_000,
});

attachAuthInterceptors(uploadClient, "Upload failed", true);
