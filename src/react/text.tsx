import { Fragment, type ReactNode } from "react";
import { splitPlaceholders, fillPlaceholders, textSlug } from "../core/placeholders";
import { definitionFor, type PluralForms } from "../core/store";
import { useEditorState, useEditorStore } from "./context";

function interpolate(text: string, values?: Record<string, ReactNode>): ReactNode {
  if (!values) return text;
  return splitPlaceholders(text).map((part, index) => (
    <Fragment key={index}>{"text" in part ? part.text : part.name in values ? values[part.name] : `{${part.name}}`}</Fragment>
  ));
}

export type TProps = {
  /** A stable key such as `home.hero.title`. Never change it once released, or saved edits stop matching. */
  id: string;
  /** Values for `{placeholders}` in the text. */
  values?: Record<string, ReactNode>;
  /** The default wording. */
  children: string;
  /** Set by <Plural>. */
  plural?: PluralForms;
};

/**
 * One editable text. The children are the default wording; an editor's saved
 * wording replaces it. Saved wording always renders as plain text, never HTML.
 *
 *   <h1><T id="home.hero.title">Welcome to {shop}</T></h1>
 */
export function T({ id, values, children, plural }: TProps) {
  const store = useEditorStore();
  const state = useEditorState();
  if (!store || !state) return <>{interpolate(children, values)}</>;
  store.registerText(id, definitionFor(children, plural));
  const text = store.textFor(id, children);
  const content = interpolate(text, values);
  if (!state.editing || state.previewing) return <>{content}</>;
  const edited = text !== children;
  const stale = store.isStale(id, children);
  const className = [
    "lue-text",
    edited && "lue-text-edited",
    stale && "lue-text-stale",
    state.activeText?.key === id && "lue-text-active",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <span className={className} data-live-text={id} title={stale ? "This text was saved for an older version. Click to update it." : undefined}>
      {content}
    </span>
  );
}

export type PluralProps = {
  id: string;
  count: number;
  /** Wording for exactly one, e.g. "{count} item". */
  one: string;
  /** Wording for any other count, e.g. "{count} items". */
  other: string;
  values?: Record<string, ReactNode>;
};

/** A text with a singular and a plural form, edited side by side. Keys are `<id>.one` and `<id>.other`. */
export function Plural({ id, count, one, other, values }: PluralProps) {
  const all = { count, ...values };
  const forms: PluralForms = { one: { key: `${id}.one`, defaultText: one }, other: { key: `${id}.other`, defaultText: other } };
  return count === 1 ? (
    <T id={forms.one.key} values={all} plural={forms}>
      {one}
    </T>
  ) : (
    <T id={forms.other.key} values={all} plural={forms}>
      {other}
    </T>
  );
}

/**
 * Editable text that can't be an element, such as an input placeholder or
 * an image's alt text. Put `data-live-text={id}` on the element so a click
 * opens the editor:
 *
 *   const placeholder = useText("search.placeholder", "Search products…");
 *   <input placeholder={placeholder} data-live-text="search.placeholder" />
 */
export function useText(id: string, defaultText: string, values?: Record<string, string | number>): string {
  const store = useEditorStore();
  useEditorState();
  if (!store) return fillPlaceholders(defaultText, values);
  store.registerText(id, definitionFor(defaultText));
  return fillPlaceholders(store.textFor(id, defaultText), values);
}

/**
 * A label taken from a map of values, keyed by the value, so one map shares
 * its keys everywhere: <LabelT id="labels.status" value={order.status}>{statusLabels[order.status]}</LabelT>
 */
export function LabelT({ id, value, children }: { id: string; value: string; children: string }) {
  return <T id={`${id}.${textSlug(value)}`}>{children}</T>;
}
