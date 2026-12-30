import type { Data, Model, Provider } from "@/lib/store";

/** Minimal, explicitly constructed state used only by unit tests. Never imported by app code. */
export function testData(): Data {
  return {
    currentUserId: "admin-1",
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
      visionModel: "",
      ocrModel: "",
      searchModel: "",
      memory: false,
      reserve: 1024,
      interceptor: false,
    },
  };
}

export function testProvider(id = "deep", overrides: Partial<Provider> = {}): Provider {
  return {
    id,
    name: "DeepSeek",
    prefix: id,
    kind: "apikey",
    apiKey: "server-side-key",
    baseUrl: "https://api.example.com/v1",
    status: "active",
    ...overrides,
  };
}

export function testModel(
  id: string,
  name: string,
  providerId = "deep",
  overrides: Partial<Model> = {},
): Model {
  return {
    id,
    providerId,
    name,
    prefixedId: `${providerId}-${name}`,
    context: 128000,
    caps: { vision: false, ocr: false, search: false, tools: true },
    quarantined: false,
    ...overrides,
  };
}
