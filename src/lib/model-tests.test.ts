import { describe, expect, it } from "vitest";
import { testResultLabel, type ModelTestResult } from "./model-tests";

const result = (overrides: Partial<ModelTestResult> = {}): ModelTestResult => ({
  status: "online",
  reason: "response",
  checkedAt: 1000,
  latency: 142,
  ...overrides,
});

describe("Live model test results", () => {
  it("labels an untested model", () => {
    expect(testResultLabel(undefined)).toBe("not-tested");
  });
  it("reports real latency for a successful HTTP probe", () => {
    expect(testResultLabel(result())).toBe("online · 142 ms");
  });
  it("surfaces the server-provided failure detail", () => {
    expect(
      testResultLabel(result({ status: "error", reason: "missing-key", detail: "HTTP 401" })),
    ).toBe("missing-key · HTTP 401");
    expect(testResultLabel(result({ status: "error", reason: "connection-error" }))).toBe(
      "connection-error",
    );
  });
});
