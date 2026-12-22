import { expect, test } from "bun:test";
import { metadata } from "./metadata";

test("metadata preserves nested types, empty values, custom keys and array order", () => {
  const values = { custom: { missing: null, empty: "", object: {}, list: [], enabled: false, count: 0 }, concepts: [{ id: "second", text: "😀 café" }, { id: "first", text: "Full text\n".repeat(100) }] };
  const result = metadata(values, "---\n# Keep comments\ncustom: {}\n---\n");
  expect(result.source).toBe("---\n# Keep comments\ncustom: {}\n---\n");
  const custom = result.properties.find(property => property.name === "custom")!;
  expect(JSON.parse(custom.copy)).toEqual(values.custom);
  expect(custom.children.map(property => [property.name, property.kind, property.text])).toEqual([
    ["count", "number", "0"], ["empty", "string", '\"\"'], ["enabled", "boolean", "false"],
    ["list", "array", "[]"], ["missing", "null", "null"], ["object", "object", "{}"],
  ]);
  const concepts = result.properties.find(property => property.name === "concepts")!;
  expect(JSON.parse(concepts.copy)).toEqual(values.concepts);
  expect(concepts.children.map(property => JSON.parse(property.copy).id)).toEqual(["second", "first"]);
  expect(concepts.children[1]!.children.find(property => property.name === "text")!.copy).toBe(values.concepts[1]!.text);
});

test("metadata keeps an empty document distinct from empty properties", () => {
  expect(metadata({}, "")).toEqual({ source: "", properties: [] });
  expect(metadata({ missing: null, text: "null" }, "---\n---").properties.map(property => [property.kind, property.text])).toEqual([["null", "null"], ["string", "null"]]);
});
