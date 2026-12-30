import { describe, expect, it } from "vitest";
import { maskKey, prefixedModelId, providerAbbrev } from "./prefix";

describe("model prefix rule", () => {
  it("derives abbreviation from provider name", () => {
    expect(providerAbbrev("DeepSeek")).toBe("deep");
  });
  it("builds provider-model id", () => {
    expect(prefixedModelId(providerAbbrev("DeepSeek"), "deepseek-4.1-vl")).toBe(
      "deep-deepseek-4.1-vl",
    );
  });
  it("does not double-prefix", () => {
    expect(prefixedModelId("deep", "deep-deepseek-chat")).toBe("deep-deepseek-chat");
  });
  it("masks keys showing first and last 4", () => {
    expect(maskKey("sk-proj-1234567889ab")).toBe("sk-p…89ab");
  });
});
