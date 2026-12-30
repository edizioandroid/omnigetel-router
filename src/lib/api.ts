import type { Data } from "./store";
import type { Session } from "./store-context";

export type ApiError = Error & { status: number };

export type StateResponse = {
  data: Data;
  session: Session;
  key?: string;
};

export type ProviderProbe = {
  ok: boolean;
  status: number;
  latency: number;
  error: "missing-key" | "http-error" | "connection-error" | null;
  message?: string;
};

export type HealthResponse = {
  database: { ok: boolean; engine: string; journalMode: string; users: number };
  api: { ok: boolean };
  sessions: { ok: boolean; active: number };
  checkedAt: number;
};

export type ChatResponse = StateResponse & {
  reply: string;
  error?: string;
  meta: { model: string; latency: number; tin: number; tout: number };
};

/** Same-origin JSON client. The session cookie is managed exclusively by the server. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    credentials: "same-origin",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();
  let payload: unknown = {};
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = {};
    }
  }
  if (!response.ok) {
    const detail = (payload as { error?: string }).error;
    const error = new Error(detail || `HTTP ${response.status}`) as ApiError;
    error.status = response.status;
    throw error;
  }
  return payload as T;
}

export const post = <T>(path: string, body: unknown = {}) =>
  apiFetch<T>(path, { method: "POST", body: JSON.stringify(body) });

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
