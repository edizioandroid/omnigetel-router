/** Provider abbreviation: first 4 alphanumeric letters of the provider name, lowercase. */
export function providerAbbrev(name: string): string {
  const clean = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  return clean.slice(0, 4) || "cust";
}

/** Normalizes a raw model name into a route-safe slug. */
export function modelSlug(model: string): string {
  return model
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9.\-_/:]/g, "");
}

/** Public routed id: "<abbrev>-<model>", e.g. DeepSeek + deepseek-4.1-vl -> deep-deepseek-4.1-vl */
export function prefixedModelId(prefix: string, model: string): string {
  const slug = modelSlug(model);
  if (slug.startsWith(prefix + "-")) return slug;
  return `${prefix}-${slug}`;
}

export function maskKey(key: string): string {
  if (!key) return "—";
  if (key.length <= 8) return "••••";
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}
