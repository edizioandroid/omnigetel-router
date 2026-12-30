import type { Data } from "./store";
import { visibleModels } from "./catalog";
import { sourceAllowed } from "./access";

export function playgroundModels(data: Data, source: string) {
  if (!sourceAllowed(data, source)) return [];
  const combo = source.startsWith("combo:")
    ? data.combos.find((c) => `combo:${c.id}` === source)
    : undefined;
  return visibleModels(data).filter((model) =>
    combo
      ? combo.active && combo.models.includes(model.prefixedId)
      : source === `provider:${model.providerId}`,
  );
}
