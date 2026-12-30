import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Btn } from "@/components/metro-ui";
import {
  apiFetch,
  errorMessage,
  post,
  type ChatResponse,
  type HealthResponse,
  type ProviderProbe,
  type StateResponse,
} from "./api";
import {
  StoreContext,
  type ChatInput,
  type CredentialsInput,
  type KeyInput,
  type UserInput,
  type UserPatch,
} from "./store-context";
import type { ModelTestResult } from "./model-tests";
import { type ContextPolicy, guessContext } from "./routing";

export type Caps = { vision: boolean; ocr: boolean; search: boolean; tools: boolean };
export type ProviderKey = {
  id: string;
  label: string;
  key: string;
  active: boolean;
  createdAt?: number;
};
export type Provider = {
  id: string;
  name: string;
  prefix: string;
  kind: "apikey" | "free" | "oauth" | "search";
  apiKey: string;
  apiKeys?: ProviderKey[];
  baseUrl: string;
  status: "active" | "inactive" | "error";
  latency?: number;
  imageUrl?: string;
  bannerUrl?: string;
  officialUrl?: string;
  blocked?: boolean;
  fixed?: boolean;
  hidden?: boolean;
};
export type Model = {
  id: string;
  providerId: string;
  name: string;
  prefixedId: string;
  context: number;
  caps: Caps;
  quarantined: boolean;
  hidden?: boolean;
  fixed?: boolean;
  testResult?: ModelTestResult;
};
export type ComboType = "normal" | "smart" | "vision" | "ocr";
export type Combo = {
  id: string;
  name: string;
  type: ComboType;
  models: string[];
  active: boolean;
  interceptor?: boolean;
  fixed?: boolean;
};
export type Skill = {
  id: string;
  name: string;
  description: string;
  category: string;
  content: string;
  tokens: number;
  active: boolean;
};
export type Knowledge = {
  id: string;
  name: string;
  size: number;
  content: string;
  combos: string[];
};
export type ApiKey = {
  id: string;
  name: string;
  key: string;
  combos: string[];
  accessMode?: "all" | "combos";
  created: number;
  revoked: boolean;
  ownerId?: string;
  expiresAt?: number | null;
};
export type Operator = {
  id: string;
  username?: string;
  name: string;
  email: string;
  role: "admin" | "operator" | "viewer";
  active: boolean;
  accessMode?: "all" | "combos";
  combos?: string[];
};
export type LogRow = {
  id: string;
  ts: number;
  model: string;
  status: "ok" | "fallback" | "error";
  latency: number;
  tin: number;
  tout: number;
  saved?: number;
  attempts?: { provider: string; model: string; ms: number; result: string }[];
  smart: boolean;
  vision: boolean;
};
export type Audit = { id: string; ts: number; action: string };
export type Settings = {
  orchestrator: boolean;
  tokenLevel: number;
  visionModel: string;
  ocrModel: string;
  searchModel: string;
  memory: boolean;
  reserve: number;
  interceptor: boolean;
  contextPolicy?: ContextPolicy;
  contextPreview?: {
    original: string;
    result?: ReturnType<typeof import("./routing").compressContext>;
  };
  tokenSaverStats?: {
    requests: number;
    saved: number;
    lastSaved: number;
    updatedAt: number;
  };
};
export type Data = {
  /** Server-injected identity of the authenticated operator. Read-only. */
  currentUserId: string;
  providers: Provider[];
  models: Model[];
  combos: Combo[];
  skills: Skill[];
  knowledge: Knowledge[];
  keys: ApiKey[];
  users: Operator[];
  logs: LogRow[];
  audit: Audit[];
  settings: Settings;
};

let fallbackId = 0;
export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? `id-${Date.now().toString(36)}-${++fallbackId}`;

/** Client placeholder before the server returns the fixed catalog state. */
export function emptyData(): Data {
  return {
    currentUserId: "",
    providers: [],
    models: [],
    combos: [],
    skills: [],
    knowledge: [],
    keys: [],
    users: [],
    logs: [],
    audit: [],
    settings: {
      orchestrator: false,
      tokenLevel: 70,
      visionModel: "getel-vision",
      ocrModel: "getel-vision",
      searchModel: "getel-auto",
      memory: true,
      reserve: 1024,
      interceptor: false,
    },
  };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(emptyData);
  const [session, setSession] = useState<StateResponse["session"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loaded = useRef(false);
  const dirty = useRef(false);
  const saveChain = useRef<Promise<unknown>>(Promise.resolve());

  const apply = useCallback((payload: StateResponse) => {
    dirty.current = false;
    let modified = false;
    const sanitizedModels = (payload.data.models || []).map((m) => {
      if (m.context === 8192) {
        const upgraded = guessContext(m.name);
        if (upgraded > 8192) {
          modified = true;
          return { ...m, context: upgraded };
        }
      }
      return m;
    });
    const sanitizedData = modified ? { ...payload.data, models: sanitizedModels } : payload.data;
    if (modified) {
      dirty.current = true;
    }
    setData(sanitizedData);
    setSession(payload.session);
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await apiFetch<StateResponse>("/state");
      apply(payload);
    } catch (cause) {
      const status = (cause as { status?: number }).status;
      dirty.current = false;
      if (status === 401) {
        setSession(null);
        setData(emptyData());
        setError(null);
      } else {
        setError(errorMessage(cause));
      }
    } finally {
      setLoading(false);
      loaded.current = true;
    }
  }, [apply]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** Sequential writes keep server state ordered even under rapid edits. */
  const persist = useCallback((next: Data) => {
    saveChain.current = saveChain.current
      .catch(() => undefined)
      .then(async () => {
        await apiFetch<StateResponse>("/state", {
          method: "PUT",
          body: JSON.stringify({ data: next }),
        });
        setError(null);
      })
      .catch((cause) => {
        const message = errorMessage(cause);
        setError(message);
        toast.error(message);
      });
    return saveChain.current;
  }, []);

  useEffect(() => {
    if (!loaded.current || !session || !dirty.current) return;
    dirty.current = false;
    void persist(data);
  }, [data, session, persist]);

  const update = useCallback((fn: (d: Data) => Data, audit?: string) => {
    dirty.current = true;
    setData((d) => {
      const next = fn(d);
      return audit
        ? {
            ...next,
            audit: [{ id: uid(), ts: Date.now(), action: audit }, ...next.audit].slice(0, 100),
          }
        : next;
    });
  }, []);

  const mutate = useCallback(
    async (path: string, body: unknown, method: "POST" | "PUT" = "POST") => {
      const payload =
        method === "POST"
          ? await post<StateResponse>(path, body)
          : await apiFetch<StateResponse>(path, { method: "PUT", body: JSON.stringify(body) });
      apply(payload);
      return payload;
    },
    [apply],
  );

  const reset = useCallback(async () => {
    await mutate("/state/reset", {});
    toast.success("Operational data cleared");
  }, [mutate]);

  const replace = useCallback(
    async (next: Data) => {
      await mutate("/state/restore", { data: next });
    },
    [mutate],
  );

  const login = useCallback(
    async (username: string, password: string) => {
      setLoading(true);
      try {
        apply(await post<StateResponse>("/auth/login", { username, password }));
      } finally {
        setLoading(false);
        loaded.current = true;
      }
    },
    [apply],
  );

  const logout = useCallback(async () => {
    await post<{ ok: boolean }>("/auth/logout", {});
    setSession(null);
    setData(emptyData());
    dirty.current = false;
  }, []);

  const changeCredentials = useCallback(
    async (input: CredentialsInput) => {
      await mutate("/auth/credentials", input);
    },
    [mutate],
  );

  const createUser = useCallback(
    async (input: UserInput) => {
      await mutate("/users", input);
    },
    [mutate],
  );

  const updateUser = useCallback(
    async (id: string, patch: UserPatch) => {
      await apiFetch<StateResponse>(`/users/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      }).then(apply);
    },
    [apply],
  );

  const deleteUser = useCallback(
    async (id: string) => {
      await apiFetch<StateResponse>(`/users/${encodeURIComponent(id)}`, { method: "DELETE" }).then(
        apply,
      );
    },
    [apply],
  );

  const resetUserPassword = useCallback(
    async (id: string, password: string) => {
      await mutate(`/users/${encodeURIComponent(id)}/password`, { password });
    },
    [mutate],
  );

  const createKey = useCallback(
    async (input: KeyInput) => (await mutate("/keys", input)).key ?? "",
    [mutate],
  );

  const regenerateKey = useCallback(
    async (id: string) =>
      (await mutate(`/keys/${encodeURIComponent(id)}/regenerate`, {})).key ?? "",
    [mutate],
  );

  const revokeKey = useCallback(
    async (id: string) => {
      await mutate(`/keys/${encodeURIComponent(id)}/revoke`, {});
    },
    [mutate],
  );

  const testProvider = useCallback(
    async (id: string) =>
      (await post<{ result: ProviderProbe }>(`/providers/${encodeURIComponent(id)}/test`, {}))
        .result,
    [],
  );

  const discoverProvider = useCallback(
    async (id: string) =>
      (await post<{ names: string[] }>(`/providers/${encodeURIComponent(id)}/discover`, {})).names,
    [],
  );

  const testModels = useCallback(
    async (ids: string[]) => {
      apply(await post<StateResponse>("/models/test", { ids }));
    },
    [apply],
  );

  const chat = useCallback(async (input: ChatInput) => {
    const response = await post<ChatResponse>("/playground/chat", input);
    setData(response.data);
    return response;
  }, []);

  const health = useCallback(() => apiFetch<HealthResponse>("/health"), []);

  const value = {
    data,
    session,
    loading,
    error,
    update,
    reset,
    replace,
    refresh,
    login,
    logout,
    changeCredentials,
    createUser,
    updateUser,
    deleteUser,
    resetUserPassword,
    createKey,
    regenerateKey,
    revokeKey,
    testProvider,
    discoverProvider,
    testModels,
    chat,
    health,
  };

  return (
    <StoreContext.Provider value={value}>
      {children}
      {loading && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/90 text-sm text-foreground">
          {error ? (
            <div className="flex flex-col items-center gap-3">
              <span>{error}</span>
              <Btn size="sm" variant="ghost" onClick={() => void refresh()}>
                Retry
              </Btn>
            </div>
          ) : (
            <span>Loading workspace…</span>
          )}
        </div>
      )}
      {error && !loading && (
        <div className="fixed bottom-4 right-4 z-[100] flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground">
          <span>{error}</span>
          <Btn size="sm" variant="ghost" onClick={() => void refresh()}>
            Retry
          </Btn>
        </div>
      )}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error("no store");
  return context;
}

// Re-exported so screens can type chat payloads without importing from ./api.
export type { ChatInput, ChatResponse, HealthResponse, ProviderProbe, StateResponse };
