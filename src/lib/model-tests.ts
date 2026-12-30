/** Result of a real HTTP probe performed by the server against a provider endpoint. */
export type ModelTestResult = {
  status: "online" | "error";
  reason:
    | "response"
    | "missing-provider"
    | "blocked"
    | "missing-key"
    | "quarantined"
    | "connection-error";
  checkedAt: number;
  latency: number;
  detail?: string;
};

export function testResultLabel(result: ModelTestResult | undefined) {
  if (!result) return "not-tested";
  if (result.status === "online") return `online · ${result.latency} ms`;
  return result.reason + (result.detail ? ` · ${result.detail}` : "");
}
