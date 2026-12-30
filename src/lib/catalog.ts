import type { Data } from "./store";

export function visibleModels(data: Data) {
  return data.models.filter(
    (m) =>
      !m.hidden && data.providers.some((p) => p.id === m.providerId && !p.blocked && !p.hidden),
  );
}

export function removeModels(data: Data, ids: string[]): Data {
  const removable = data.models.filter((m) => ids.includes(m.id) && !m.fixed);
  const removableIds = new Set(removable.map((m) => m.id));
  const removed = new Set(removable.map((m) => m.prefixedId));
  return {
    ...data,
    models: data.models.filter((m) => !removableIds.has(m.id)),
    combos: data.combos.map((c) =>
      c.fixed ? c : { ...c, models: c.models.filter((id) => !removed.has(id)) },
    ),
  };
}

export function setModelsHidden(data: Data, ids: string[], hidden: boolean): Data {
  return { ...data, models: data.models.map((m) => (ids.includes(m.id) ? { ...m, hidden } : m)) };
}

export function httpUrl(value: string) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}
