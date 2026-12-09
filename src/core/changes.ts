// What a backend stores and what a Save sends. These functions are pure, so a
// server can use the same validation the editor does.

import { layoutProblems, parseLayout, type LayoutDoc } from "./layout";
import { TEXT_KEY_PATTERN, TEXT_MAX_LENGTH, placeholderError, trimLineBreaks } from "./placeholders";

/** Everything saved: wording overrides by key, and layouts by page key. */
export type SavedState = {
  text: Record<string, string>;
  layouts: Record<string, LayoutDoc>;
};

/** One Save. `null` resets a text or a page to its code default. */
export type ChangeSet = {
  text: Record<string, string | null>;
  layouts: Record<string, LayoutDoc | null>;
  /**
   * The placeholder names each edited text's default allows, so a server can
   * refuse a text that uses another one.
   */
  placeholders?: Record<string, string[]>;
};

export const emptySaved = (): SavedState => ({ text: {}, layouts: {} });
export const emptyChanges = (): ChangeSet => ({ text: {}, layouts: {} });

export const changeCount = (changes: ChangeSet) => Object.keys(changes.text).length + Object.keys(changes.layouts).length;

/** Applies a change set to saved state (what a simple backend does on Save). */
export function applyChanges(saved: SavedState, changes: ChangeSet): SavedState {
  const text = { ...saved.text };
  for (const [key, value] of Object.entries(changes.text)) {
    if (value === null) delete text[key];
    else text[key] = trimLineBreaks(value);
  }
  const layouts = { ...saved.layouts };
  for (const [pageKey, doc] of Object.entries(changes.layouts)) {
    if (doc === null) delete layouts[pageKey];
    else layouts[pageKey] = doc;
  }
  return { text, layouts };
}

/** Every reason a change set can't be saved. Empty when it is fine. */
export function changeProblems(changes: ChangeSet): { path: string; message: string }[] {
  const problems: { path: string; message: string }[] = [];
  for (const [key, value] of Object.entries(changes.text)) {
    const path = `text.${key}`;
    if (!TEXT_KEY_PATTERN.test(key)) problems.push({ path, message: "Text keys look like home.hero.title." });
    if (value === null) continue;
    if (typeof value !== "string") {
      problems.push({ path, message: "Text must be a string." });
      continue;
    }
    if (!trimLineBreaks(value).trim()) problems.push({ path, message: "The text can't be empty." });
    if (value.length > TEXT_MAX_LENGTH) problems.push({ path, message: `The text can be at most ${TEXT_MAX_LENGTH} characters.` });
    const allowed = changes.placeholders?.[key];
    const error = allowed ? placeholderError(allowed, value) : null;
    if (error) problems.push({ path, message: error });
  }
  for (const [pageKey, doc] of Object.entries(changes.layouts)) {
    if (!TEXT_KEY_PATTERN.test(pageKey)) problems.push({ path: `layouts.${pageKey}`, message: "Page keys look like home or shop.product." });
    if (doc === null) continue;
    const parsed = parseLayout(doc);
    if (!parsed) {
      problems.push({ path: `layouts.${pageKey}`, message: "This isn't a page layout." });
      continue;
    }
    for (const problem of layoutProblems(doc)) problems.push({ path: `layouts.${pageKey}.${problem.path}`, message: problem.message });
  }
  return problems;
}

/** Reads saved state from untrusted input, dropping anything malformed. */
export function parseSaved(input: unknown): SavedState {
  const saved = emptySaved();
  if (typeof input !== "object" || input === null) return saved;
  const { text, layouts } = input as Record<string, unknown>;
  if (typeof text === "object" && text !== null)
    for (const [key, value] of Object.entries(text)) if (TEXT_KEY_PATTERN.test(key) && typeof value === "string") saved.text[key] = value;
  if (typeof layouts === "object" && layouts !== null)
    for (const [pageKey, doc] of Object.entries(layouts)) {
      const parsed = parseLayout(doc);
      if (parsed && TEXT_KEY_PATTERN.test(pageKey)) saved.layouts[pageKey] = parsed;
    }
  return saved;
}
