export type Property = { key: string; name: string; kind: string; text: string; copy: string; children: Property[] };
export type Metadata = { source: string; properties: Property[] };

export function metadata(frontmatter: Record<string, unknown>, source: string): Metadata {
  function property(name: string, value: unknown, key: string): Property {
    const kind = value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
    const children = Array.isArray(value)
      ? value.map((item, index) => property(`[${index + 1}]`, item, `${key}/${index}`))
      : value !== null && typeof value === "object"
        ? Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([name, item], index) => property(name, item, `${key}/${index}`))
        : [];
    const copy = typeof value === "string" ? value : JSON.stringify(value);
    const text = kind === "array" ? (children.length ? `${children.length} items` : "[]")
      : kind === "object" ? (children.length ? `${children.length} properties` : "{}")
        : copy === "" ? '""' : copy;
    return { key, name, kind, text, copy, children };
  }
  return {
    source,
    properties: Object.entries(frontmatter).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([name, value], index) => property(name, value, String(index))),
  };
}
