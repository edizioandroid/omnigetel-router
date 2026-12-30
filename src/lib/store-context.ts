import { createContext, type Context } from "react";
import type { ChatResponse, HealthResponse, ProviderProbe } from "./api";
import type { Data } from "./store";

export type Role = "admin" | "operator" | "viewer";
export type AccessMode = "all" | "combos";

export type Session = {
  id: string;
  username: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  accessMode: AccessMode;
  combos: string[];
};

export type CredentialsInput = {
  currentPassword: string;
  newUsername?: string | undefined;
  newPassword?: string | undefined;
  name?: string | undefined;
  email?: string | undefined;
};

export type UserInput = {
  username: string;
  password: string;
  name?: string;
  email?: string;
  role?: Role;
  accessMode?: AccessMode;
  combos?: string[];
};

export type UserPatch = {
  name?: string;
  email?: string;
  role?: Role;
  active?: boolean;
  accessMode?: AccessMode;
  combos?: string[];
};

export type KeyInput = {
  name: string;
  ownerId?: string;
  expiresAt?: number | null;
  accessMode?: AccessMode;
  combos?: string[];
};

export type ChatInput = {
  source: string;
  model: string;
  messages: { role: "user" | "assistant" | "system"; content: string }[];
  image?: string;
};

export type StoreContextValue = {
  data: Data;
  session: Session | null;
  loading: boolean;
  error: string | null;
  update: (fn: (data: Data) => Data, audit?: string) => void;
  reset: () => Promise<void>;
  replace: (data: Data) => Promise<void>;
  refresh: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  changeCredentials: (input: CredentialsInput) => Promise<void>;
  createUser: (input: UserInput) => Promise<void>;
  updateUser: (id: string, patch: UserPatch) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;
  resetUserPassword: (id: string, password: string) => Promise<void>;
  createKey: (input: KeyInput) => Promise<string>;
  regenerateKey: (id: string) => Promise<string>;
  revokeKey: (id: string) => Promise<void>;
  testProvider: (id: string) => Promise<ProviderProbe>;
  discoverProvider: (id: string) => Promise<string[]>;
  testModels: (ids: string[]) => Promise<void>;
  chat: (input: ChatInput) => Promise<ChatResponse>;
  health: () => Promise<HealthResponse>;
};

// Preserve identity across hot updates so mounted providers and lazy routes
// continue to read the same context instead of a newly created empty one.
export const StoreContext: Context<StoreContextValue | null> =
  import.meta.hot?.data?.storeContext ?? createContext<StoreContextValue | null>(null);
if (import.meta.hot?.data) import.meta.hot.data.storeContext = StoreContext;
