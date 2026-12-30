import { describe, expect, it } from "vitest";
import { currentOperator, keyExpired, sourceAllowed, visibleKeys } from "./access";
import { testData } from "@/test/fixtures";
import type { ApiKey } from "./store";

const key = (id: string, ownerId: string, overrides: Partial<ApiKey> = {}): ApiKey => ({
  id,
  name: id,
  key: `sk-gw-${id}`,
  combos: [],
  created: 0,
  revoked: false,
  ownerId,
  expiresAt: null,
  ...overrides,
});

describe("Server-aligned access rules", () => {
  it("resolves the current operator from the server-injected identity", () => {
    const data = testData();
    data.users = [
      { id: "admin-1", username: "admin", name: "Admin", email: "", role: "admin", active: true },
    ];
    expect(currentOperator(data)?.username).toBe("admin");
    data.currentUserId = "missing";
    expect(currentOperator(data)).toBeNull();
  });

  it("admins see all keys while operators see only their own", () => {
    const data = testData();
    data.keys = [key("a", "admin-1"), key("b", "operator-1")];
    data.users = [
      { id: "admin-1", name: "Admin", email: "", role: "admin", active: true },
      { id: "operator-1", name: "Op", email: "", role: "operator", active: true },
    ];
    expect(visibleKeys(data).map((k) => k.id)).toEqual(["a", "b"]);
    data.currentUserId = "operator-1";
    expect(visibleKeys(data).map((k) => k.id)).toEqual(["b"]);
  });

  it("combos-only access allows an allowed combo but no direct provider source", () => {
    const data = testData();
    data.combos = [{ id: "c1", name: "coding", type: "smart", models: [], active: true }];
    const access = {
      role: "operator" as const,
      active: true,
      accessMode: "combos" as const,
      combos: ["coding"],
    };
    expect(sourceAllowed(data, "combo:c1", access)).toBe(true);
    expect(sourceAllowed(data, "provider:deep", access)).toBe(false);
    expect(sourceAllowed(data, "combo:c1", { ...access, combos: [] })).toBe(false);
  });

  it("admin and all-model access permit direct providers and combos", () => {
    const data = testData();
    expect(sourceAllowed(data, "provider:deep", { accessMode: "all", active: true })).toBe(true);
    expect(
      sourceAllowed(data, "combo:c1", { role: "admin", active: true, accessMode: "combos" }),
    ).toBe(true);
    expect(sourceAllowed(data, "provider:deep", { active: false, accessMode: "all" })).toBe(false);
  });

  it("key expiration is evaluated against an explicit instant", () => {
    expect(keyExpired(key("k", "u", { expiresAt: null }), 9_999_999_999_999)).toBe(false);
    const expiring = key("k", "u", { expiresAt: 2000 });
    expect(keyExpired(expiring, 1999)).toBe(false);
    expect(keyExpired(expiring, 2000)).toBe(true);
  });
});
