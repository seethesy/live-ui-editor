// Page layouts. A page is a set of blocks (sections) the developer declares
// in code, each with a stable id. The editor may reorder blocks, change how
// wide each one is on a 12-column grid, hide one, and change its colors.
// A page with no saved layout renders exactly as the code does.

import { HEX_COLOR, styleContrastOk, type ColorStyle } from "./contrast";

export const GRID_COLUMNS = 12;
export const MAX_BLOCKS = 100;

export type BlockSettings = {
  /** Hidden from visitors (the editor still sees it, dimmed). */
  hidden?: boolean;
  /** Columns out of 12. Absent: the block's code default. */
  width?: number;
  /** Text and background colors, `#rrggbb`. */
  style?: ColorStyle;
};

export type LayoutDoc = {
  version: 1;
  /** Block ids in display order. Ids the code no longer renders are ignored. */
  order: string[];
  blocks: Record<string, BlockSettings>;
};

export const emptyLayout = (order: string[] = []): LayoutDoc => ({ version: 1, order: [...order], blocks: {} });

/**
 * The order blocks render in: the saved order, with blocks the code added
 * since the save placed right after the block that comes before them in code
 * (or first, when nothing does).
 */
export function resolveOrder(codeIds: readonly string[], saved?: readonly string[]): string[] {
  if (!saved?.length) return [...codeIds];
  const present = new Set(codeIds);
  const result = saved.filter((id, index) => present.has(id) && saved.indexOf(id) === index);
  const placed = new Set(result);
  codeIds.forEach((id, index) => {
    if (placed.has(id)) return;
    const before = codeIds.slice(0, index).reverse().find((earlier) => placed.has(earlier));
    const after = codeIds.slice(index + 1).find((later) => placed.has(later));
    const at = before !== undefined ? result.indexOf(before) + 1 : after !== undefined ? result.indexOf(after) : result.length;
    result.splice(at, 0, id);
    placed.add(id);
  });
  return result;
}

/** Moves a block to a position in the resolved order. */
export function moveBlock(doc: LayoutDoc, codeIds: readonly string[], id: string, toIndex: number): LayoutDoc {
  const order = resolveOrder(codeIds, doc.order);
  const from = order.indexOf(id);
  if (from < 0) return doc;
  const to = Math.max(0, Math.min(order.length - 1, toIndex));
  if (from === to) return doc;
  order.splice(from, 1);
  order.splice(to, 0, id);
  return { ...doc, order };
}

/** Moves a block one place up (-1) or down (+1). */
export function nudgeBlock(doc: LayoutDoc, codeIds: readonly string[], id: string, by: -1 | 1): LayoutDoc {
  const order = resolveOrder(codeIds, doc.order);
  return moveBlock(doc, codeIds, id, order.indexOf(id) + by);
}

/** Changes one block's settings; empty settings are dropped. */
export function updateBlock(doc: LayoutDoc, id: string, change: (settings: BlockSettings) => BlockSettings): LayoutDoc {
  const next = clean(change({ ...doc.blocks[id] }));
  const blocks = { ...doc.blocks };
  if (next) blocks[id] = next;
  else delete blocks[id];
  return { ...doc, blocks };
}

function clean(settings: BlockSettings): BlockSettings | null {
  const out: BlockSettings = {};
  if (settings.hidden) out.hidden = true;
  if (settings.width !== undefined) out.width = settings.width;
  const style: ColorStyle = {};
  if (settings.style?.text) style.text = settings.style.text;
  if (settings.style?.background) style.background = settings.style.background;
  if (style.text || style.background) out.style = style;
  return Object.keys(out).length ? out : null;
}

/** Whether a layout changes nothing compared with the code default. */
export function isDefaultLayout(doc: LayoutDoc, codeIds: readonly string[]): boolean {
  const order = resolveOrder(codeIds, doc.order);
  return Object.keys(doc.blocks).length === 0 && order.every((id, index) => id === codeIds[index]);
}

/** Problems that make a layout unsaveable, in plain language, with the path. */
export function layoutProblems(doc: LayoutDoc): { path: string; message: string }[] {
  const problems: { path: string; message: string }[] = [];
  if (doc.order.length > MAX_BLOCKS) problems.push({ path: "order", message: `A page can have at most ${MAX_BLOCKS} sections.` });
  for (const [id, block] of Object.entries(doc.blocks)) {
    const path = `blocks.${id}`;
    if (block.width !== undefined && (!Number.isInteger(block.width) || block.width < 1 || block.width > GRID_COLUMNS))
      problems.push({ path: `${path}.width`, message: `Width must be 1 to ${GRID_COLUMNS} columns.` });
    const style = block.style;
    if (style?.text && !HEX_COLOR.test(style.text)) problems.push({ path: `${path}.style.text`, message: "Use a color like #1f2933." });
    if (style?.background && !HEX_COLOR.test(style.background))
      problems.push({ path: `${path}.style.background`, message: "Use a color like #ffffff." });
    else if (style && !styleContrastOk(style))
      problems.push({ path: `${path}.style`, message: "The text would be hard to read on this background." });
  }
  return problems;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const ID = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;

/**
 * Reads a layout from untrusted input (a server response, local storage).
 * Returns null when it isn't a layout; drops anything it doesn't recognise.
 */
export function parseLayout(input: unknown): LayoutDoc | null {
  if (!isObject(input) || input.version !== 1 || !Array.isArray(input.order) || !isObject(input.blocks)) return null;
  const order = input.order.filter((id): id is string => typeof id === "string" && ID.test(id)).slice(0, MAX_BLOCKS);
  const blocks: Record<string, BlockSettings> = {};
  for (const [id, raw] of Object.entries(input.blocks)) {
    if (!ID.test(id) || !isObject(raw)) continue;
    const settings: BlockSettings = {};
    if (raw.hidden === true) settings.hidden = true;
    if (typeof raw.width === "number" && Number.isInteger(raw.width) && raw.width >= 1 && raw.width <= GRID_COLUMNS) settings.width = raw.width;
    if (isObject(raw.style)) {
      const style: ColorStyle = {};
      if (typeof raw.style.text === "string" && HEX_COLOR.test(raw.style.text)) style.text = raw.style.text;
      if (typeof raw.style.background === "string" && HEX_COLOR.test(raw.style.background)) style.background = raw.style.background;
      if ((style.text || style.background) && styleContrastOk(style)) settings.style = style;
    }
    const cleaned = clean(settings);
    if (cleaned) blocks[id] = cleaned;
  }
  return { version: 1, order, blocks };
}

/** Block ids must be lowercase words joined by hyphens: `hero`, `price-table`. */
export const isBlockId = (id: string) => ID.test(id);
