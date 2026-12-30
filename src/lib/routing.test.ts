import { describe, expect, it } from "vitest";
import { compressContext, defaultContext } from "./routing";

describe("Local context compaction", () => {
  it("keeps repeated context recoverable instead of discarding it", () => {
    const paragraph = "Keep all instructions and decisions available for retrieval. ".repeat(5);
    const result = compressContext(`${paragraph}\n\n${paragraph}`, {
      ...defaultContext,
      whitespace: false,
    });
    expect(result.text).toBe(`${paragraph}\n\n[REF:CONTEXT_1]`);
    expect(result.originals["CONTEXT_1"]).toBe(paragraph);
    expect(result.saved).toBeGreaterThan(0);
  });
  it("never edits fenced code", () => {
    const code = '```python\n  x = "  spaced  "  \n\n\n```';
    const result = compressContext(code, defaultContext);
    expect(result.text).toBe(code);
    expect(result.excluded).toBe(true);
  });
  it("retains every cell when compacting a table", () => {
    const table =
      "| Name              | Value              |\n| Alpha             | 123                |";
    const result = compressContext(table, { ...defaultContext, tables: true });
    expect(JSON.parse(result.text)).toEqual([
      ["Name", "Value"],
      ["Alpha", "123"],
    ]);
    expect(result.originals["TABLE_1"]).toBe(table);
  });
  it("is a pure function of its inputs", () => {
    const input = "Alpha\n\n\nBeta   \n";
    expect(compressContext(input, defaultContext)).toEqual(compressContext(input, defaultContext));
  });
});
