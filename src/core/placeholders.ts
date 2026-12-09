// Placeholders let a text show live values: "Hello {name}". An editor may
// remove a placeholder from the wording, but may only use placeholders the
// developer's default text has, so a saved edit can never show "{oops}".

const pattern = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

/** The distinct `{name}` placeholders in a text, sorted. */
export function placeholderNames(text: string): string[] {
  return [...new Set([...text.matchAll(pattern)].map((match) => match[1]!))].sort();
}

/**
 * Whether a saved text still fits its default: every placeholder it uses is
 * one the default has. Leaving one out is allowed. A text that doesn't fit
 * (a release renamed a placeholder) is "stale" and the default shows instead.
 */
export function placeholdersMatch(defaultText: string, text: string): boolean {
  const allowed = new Set(placeholderNames(defaultText));
  return placeholderNames(text).every((name) => allowed.has(name));
}

/** Placeholders the edit left out (fine) and ones it added (refused). */
export function comparePlaceholders(expected: readonly string[], text: string) {
  const found = placeholderNames(text);
  const want = new Set(expected);
  return {
    missing: [...want].filter((name) => !found.includes(name)).sort(),
    unknown: found.filter((name) => !want.has(name)),
  };
}

/** A plain-language error for a text that uses a value its default can't show, or null. */
export function placeholderError(expected: readonly string[], text: string): string | null {
  const { unknown } = comparePlaceholders(expected, text);
  if (!unknown.length) return null;
  const names = unknown.map((name) => `{${name}}`).join(", ");
  return unknown.length === 1 ? `${names} isn't a value this text can show` : `${names} aren't values this text can show`;
}

/** A readable name for a placeholder: `clientName` -> "client name". */
export function placeholderLabel(name: string): string {
  return name
    .replace(/_/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .trim();
}

export type TextPart = { text: string } | { name: string };

/** Splits a text into literal parts and placeholder names, in order. */
export function splitPlaceholders(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index! > last) parts.push({ text: text.slice(last, match.index) });
    parts.push({ name: match[1]! });
    last = match.index! + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** Fills placeholders with string values; unknown ones stay as `{name}`. */
export function fillPlaceholders(text: string, values?: Record<string, string | number>): string {
  if (!values) return text;
  return splitPlaceholders(text)
    .map((part) => ("text" in part ? part.text : part.name in values ? String(values[part.name]) : `{${part.name}}`))
    .join("");
}

/** Leading and trailing line breaks go; spaces are kept as typed. */
export function trimLineBreaks(text: string): string {
  return text.replace(/^(?:[ \t]*[\r\n])+/, "").replace(/(?:[\r\n][ \t]*)+$/, "");
}

/** Dotted lowercase keys such as `home.hero.title`. */
export const TEXT_KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)*$/;
export const TEXT_MAX_LENGTH = 2000;

/** A key segment from display text: "Staff & roles" -> "staff-roles". */
export function textSlug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48)
      .replace(/-+$/g, "") || "text"
  );
}
