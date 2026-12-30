import { describe, expect, it } from "vitest";
import { playgroundModels } from "./playground";
import { testData, testModel, testProvider } from "@/test/fixtures";

function fixture() {
  const data = testData();
  data.providers = [testProvider("deep"), testProvider("open", { name: "OpenAI", prefix: "open" })];
  data.models = [
    testModel("m1", "chat", "deep"),
    testModel("m2", "coder", "deep"),
    testModel("m3", "gpt", "open"),
  ];
  data.combos = [
    { id: "c1", name: "coding", type: "smart", models: ["deep-chat", "open-gpt"], active: true },
  ];
  data.users = [
    { id: "admin-1", username: "admin", name: "Admin", email: "", role: "admin", active: true },
  ];
  return data;
}

describe("Playground source selection", () => {
  it("only offers models of the selected provider", () => {
    expect(playgroundModels(fixture(), "provider:deep").map((m) => m.prefixedId)).toEqual([
      "deep-chat",
      "deep-coder",
    ]);
  });
  it("only offers models belonging to the selected combo", () => {
    expect(playgroundModels(fixture(), "combo:c1").map((m) => m.prefixedId)).toEqual([
      "deep-chat",
      "open-gpt",
    ]);
  });
  it("returns no models for an unknown source", () => {
    expect(playgroundModels(fixture(), "combo:deleted")).toEqual([]);
  });
  it("an inactive current operator gets no models", () => {
    const data = fixture();
    data.users[0] = { ...data.users[0]!, active: false };
    expect(playgroundModels(data, "provider:deep")).toEqual([]);
  });
});
