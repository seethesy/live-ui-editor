import { describe, expect, it } from "vitest";
import {
  applyChanges,
  changeProblems,
  comparePlaceholders,
  contrastRatio,
  emptyLayout,
  fillPlaceholders,
  isDefaultLayout,
  layoutProblems,
  moveBlock,
  nudgeBlock,
  parseLayout,
  parseSaved,
  placeholderError,
  placeholderLabel,
  placeholderNames,
  placeholdersMatch,
  record,
  redo,
  resolveOrder,
  splitPlaceholders,
  startHistory,
  styleContrastOk,
  trimLineBreaks,
  undo,
  updateBlock,
} from "../src/core";

describe("placeholders", () => {
  it("finds, splits and fills placeholders", () => {
    expect(placeholderNames("Hi {name}, {count} new {name}")).toEqual(["count", "name"]);
    expect(splitPlaceholders("Hi {name}!")).toEqual([{ text: "Hi " }, { name: "name" }, { text: "!" }]);
    expect(fillPlaceholders("{count} items for {who}", { count: 3 })).toBe("3 items for {who}");
  });
  it("allows leaving a value out but not adding one", () => {
    expect(placeholdersMatch("Hi {name}", "Hello")).toBe(true);
    expect(placeholdersMatch("Hi {name}", "Hello {first}")).toBe(false);
    expect(comparePlaceholders(["name"], "Hi")).toEqual({ missing: ["name"], unknown: [] });
    expect(placeholderError(["name"], "Hi {foo}")).toBe("{foo} isn't a value this text can show");
    expect(placeholderError(["name"], "Hi {name}")).toBeNull();
  });
  it("makes readable labels and trims line breaks only", () => {
    expect(placeholderLabel("clientName")).toBe("client name");
    expect(placeholderLabel("first_name")).toBe("first name");
    expect(trimLineBreaks("\n Save \n\n")).toBe(" Save ");
  });
});

describe("contrast", () => {
  it("measures WCAG contrast", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(styleContrastOk({ text: "#777777", background: "#888888" })).toBe(false);
    expect(styleContrastOk({ background: "#0b3d2e" })).toBe(false); // default dark text on dark green
    expect(styleContrastOk({ text: "#ffffff", background: "#0b3d2e" })).toBe(true);
    expect(styleContrastOk(undefined)).toBe(true);
  });
});

describe("history", () => {
  it("undoes, redoes and joins quick edits to the same key", () => {
    let h = startHistory(0);
    h = record(h, 1, "a", 0);
    h = record(h, 2, "a", 500); // joins
    h = record(h, 3, "b", 600);
    expect(h.past).toEqual([0, 2]);
    h = undo(h);
    expect(h.present).toBe(2);
    h = undo(h);
    expect(h.present).toBe(0);
    h = redo(h);
    expect(h.present).toBe(2);
  });
});

describe("layout", () => {
  const code = ["hero", "features", "pricing", "footer"];
  it("keeps saved order and slots in blocks the code added later", () => {
    expect(resolveOrder(code)).toEqual(code);
    expect(resolveOrder(code, ["pricing", "hero", "footer"])).toEqual(["pricing", "hero", "features", "footer"]);
    expect(resolveOrder(["a", "b"], ["b", "gone", "a"])).toEqual(["b", "a"]);
  });
  it("moves and updates blocks", () => {
    let doc = emptyLayout(code);
    doc = nudgeBlock(doc, code, "pricing", -1);
    expect(doc.order).toEqual(["hero", "pricing", "features", "footer"]);
    doc = moveBlock(doc, code, "footer", 0);
    expect(doc.order[0]).toBe("footer");
    doc = updateBlock(doc, "hero", (s) => ({ ...s, width: 6, hidden: true }));
    expect(doc.blocks.hero).toEqual({ hidden: true, width: 6 });
    doc = updateBlock(doc, "hero", () => ({}));
    expect(doc.blocks.hero).toBeUndefined();
  });
  it("knows when a layout is the code default", () => {
    expect(isDefaultLayout(emptyLayout(code), code)).toBe(true);
    expect(isDefaultLayout(nudgeBlock(emptyLayout(code), code, "footer", -1), code)).toBe(false);
  });
  it("refuses bad widths, colors and unreadable text", () => {
    const doc = { version: 1 as const, order: [], blocks: { a: { width: 13 }, b: { style: { text: "red" } }, c: { style: { text: "#777777", background: "#888888" } } } };
    expect(layoutProblems(doc).map((p) => p.path)).toEqual(["blocks.a.width", "blocks.b.style.text", "blocks.c.style"]);
  });
  it("parses untrusted layouts, dropping what it doesn't know", () => {
    expect(parseLayout(null)).toBeNull();
    expect(parseLayout({ version: 2, order: [], blocks: {} })).toBeNull();
    expect(
      parseLayout({ version: 1, order: ["a", "<script>", 3], blocks: { a: { width: 99, hidden: true, style: { text: "javascript:" } }, "B!": {} } }),
    ).toEqual({ version: 1, order: ["a"], blocks: { a: { hidden: true } } });
  });
});

describe("changes", () => {
  it("applies saves and resets", () => {
    const saved = { text: { "a.b": "Old", "c.d": "Keep" }, layouts: { home: emptyLayout(["x"]) } };
    const next = applyChanges(saved, { text: { "a.b": null, "e.f": "New\n" }, layouts: { home: null } });
    expect(next).toEqual({ text: { "c.d": "Keep", "e.f": "New" }, layouts: {} });
  });
  it("validates a change set the way a server should", () => {
    expect(changeProblems({ text: { "a.b": "Hi {name}" }, layouts: {}, placeholders: { "a.b": ["name"] } })).toEqual([]);
    const problems = changeProblems({
      text: { "Bad Key": "x", "a.b": "  ", "a.c": "Hi {who}" },
      layouts: { home: { version: 1, order: [], blocks: { a: { width: 0 } } } },
      placeholders: { "a.c": ["name"] },
    });
    expect(problems.map((p) => p.path)).toEqual(["text.Bad Key", "text.a.b", "text.a.c", "layouts.home.blocks.a.width"]);
  });
  it("parses saved state from untrusted input", () => {
    expect(parseSaved({ text: { "a.b": "x", BAD: "y", "c.d": 4 }, layouts: { home: { version: 1, order: [], blocks: {} }, x: 1 } })).toEqual({
      text: { "a.b": "x" },
      layouts: { home: { version: 1, order: [], blocks: {} } },
    });
  });
});
