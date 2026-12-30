import { describe, expect, it } from "vitest";
import { removeModels, setModelsHidden, visibleModels, httpUrl } from "./catalog";
import { testData, testModel, testProvider } from "@/test/fixtures";

function catalogFixture() {
  const data = testData();
  data.providers = [testProvider("deep"), testProvider("open", { name: "OpenAI", prefix: "open" })];
  data.models = [
    testModel("m1", "chat", "deep"),
    testModel("m2", "coder", "deep"),
    testModel("m3", "gpt", "open"),
  ];
  data.combos = [
    { id: "c1", name: "coding", type: "smart", models: ["deep-chat", "deep-coder"], active: true },
  ];
  return data;
}

describe("Catalog rules", () => {
  it("bulk hiding preserves models in the system and can be reversed", () => {
    const data = catalogFixture();
    const ids = ["m1", "m2"];
    const hidden = setModelsHidden(data, ids, true);
    expect(hidden.models).toHaveLength(3);
    expect(visibleModels(hidden).filter((m) => ids.includes(m.id))).toHaveLength(0);
    expect(visibleModels(setModelsHidden(hidden, ids, false))).toHaveLength(3);
  });

  it("bulk deletion removes selected models and every combo reference", () => {
    const data = catalogFixture();
    const result = removeModels(data, ["m1", "m2"]);
    expect(result.models.map((m) => m.id)).toEqual(["m3"]);
    expect(result.combos[0]?.models).toEqual([]);
  });

  it("hidden models are excluded from visible candidates", () => {
    const data = catalogFixture();
    data.models[0] = { ...data.models[0]!, hidden: true };
    expect(visibleModels(data).map((m) => m.id)).toEqual(["m2", "m3"]);
  });

  it("blocked provider models are excluded", () => {
    const data = catalogFixture();
    data.providers[0] = { ...data.providers[0]!, blocked: true };
    expect(visibleModels(data).filter((m) => m.providerId === "deep")).toHaveLength(0);
  });

  it("hidden provider models are excluded from combo candidates", () => {
    const data = catalogFixture();
    data.providers[0] = { ...data.providers[0]!, hidden: true };
    expect(visibleModels(data).filter((m) => m.providerId === "deep")).toHaveLength(0);
  });

  it("fixed models and fixed combos cannot be removed", () => {
    const data = catalogFixture();
    data.models[0] = { ...data.models[0]!, fixed: true };
    data.combos[0] = { ...data.combos[0]!, fixed: true };
    const result = removeModels(data, ["m1", "m2"]);
    expect(result.models.map((m) => m.id)).toEqual(["m1", "m3"]);
    expect(result.combos[0]?.models).toEqual(["deep-chat", "deep-coder"]);
  });

  it("only accepts http/https URLs", () => {
    expect(httpUrl("https://api.example.com/v1")).toContain("api.example.com");
    expect(httpUrl("javascript:alert(1)")).toBeNull();
    expect(httpUrl("not a url")).toBeNull();
  });
});
