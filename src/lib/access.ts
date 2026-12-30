import type { ApiKey, Data, Operator } from "./store";

/** Identity comes from the server-injected `currentUserId`, never from browser state. */
export function currentOperator(data: Data): Operator | null {
  return data.users.find((user) => user.id === data.currentUserId) ?? null;
}

/** Same visibility rule the API enforces: admins see all keys, others only their own. */
export function visibleKeys(data: Data): ApiKey[] {
  const operator = currentOperator(data);
  if (!operator?.active) return [];
  return operator.role === "admin"
    ? data.keys
    : data.keys.filter((key) => key.ownerId === operator.id);
}

export function keyExpired(key: ApiKey, now = Date.now()) {
  return key.expiresAt != null && key.expiresAt <= now;
}

export function sourceAllowed(
  data: Data,
  source: string,
  access:
    | {
        role?: Operator["role"];
        active?: boolean;
        accessMode?: "all" | "combos";
        combos?: string[];
      }
    | null
    | undefined = currentOperator(data),
) {
  if (!access || access.active === false) return false;
  if (access.role === "admin" || access.accessMode !== "combos") return true;
  const combo = data.combos.find((c) => `combo:${c.id}` === source);
  return !!combo && combo.active && !!access.combos?.includes(combo.name);
}
