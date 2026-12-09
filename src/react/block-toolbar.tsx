import { useState } from "react";
import { contrastRatio, DEFAULT_BACKGROUND_COLOR, DEFAULT_TEXT_COLOR, MIN_CONTRAST, readableTextOn, styleContrastOk } from "../core/contrast";
import { emptyLayout, GRID_COLUMNS, nudgeBlock, resolveOrder, updateBlock } from "../core/layout";
import type { EditorStore } from "../core/store";

const WIDTHS: { value: number; label: string }[] = [
  { value: 12, label: "Full width" },
  { value: 9, label: "Three quarters" },
  { value: 8, label: "Two thirds" },
  { value: 6, label: "Half" },
  { value: 4, label: "One third" },
  { value: 3, label: "One quarter" },
];

/** The controls for the selected section. */
export function BlockToolbar({ store, pageKey, blockId }: { store: EditorStore; pageKey: string; blockId: string }) {
  const [colorsOpen, setColorsOpen] = useState(false);
  const page = store.pageDefinition(pageKey);
  const codeIds = page?.blockIds ?? [];
  const layout = store.layoutFor(pageKey) ?? emptyLayout(codeIds);
  const order = resolveOrder(codeIds, layout.order);
  const index = order.indexOf(blockId);
  const settings = layout.blocks[blockId] ?? {};
  const codeWidth = page?.widths[blockId] ?? GRID_COLUMNS;
  const width = settings.width ?? codeWidth;
  const name = page?.names[blockId] ?? blockId;
  const update = (change: Parameters<typeof updateBlock>[2], join?: string) =>
    store.updateLayout(pageKey, (doc) => updateBlock(doc, blockId, change), { join });
  const widths = WIDTHS.some((option) => option.value === width) ? WIDTHS : [...WIDTHS, { value: width, label: `${width} of 12 columns` }];
  const text = settings.style?.text;
  const background = settings.style?.background;
  const readable = styleContrastOk(settings.style);
  const ratio = contrastRatio(text ?? DEFAULT_TEXT_COLOR, background ?? DEFAULT_BACKGROUND_COLOR);
  // Picking a background with no text color set picks a readable text color too.
  const setColor = (which: "text" | "background", value: string | undefined) =>
    update((current) => {
      const style = { ...current.style, [which]: value };
      if (which === "background" && value && !current.style?.text && !styleContrastOk(style)) style.text = readableTextOn(value);
      return { ...current, style };
    }, `${blockId}.${which}`);

  return (
    <div className="lue-block-toolbar" data-live-edit-chrome="" role="toolbar" aria-label={`${name} section`}>
      <span className="lue-block-name">{name}</span>
      <button type="button" disabled={index <= 0} onClick={() => store.updateLayout(pageKey, (doc) => nudgeBlock(doc, codeIds, blockId, -1))} aria-label="Move up">
        ↑ Up
      </button>
      <button
        type="button"
        disabled={index < 0 || index >= order.length - 1}
        onClick={() => store.updateLayout(pageKey, (doc) => nudgeBlock(doc, codeIds, blockId, 1))}
        aria-label="Move down"
      >
        ↓ Down
      </button>
      <label className="lue-field">
        <span className="lue-sr-only">Width</span>
        <select
          value={width}
          onChange={(event) => {
            const value = Number(event.target.value);
            update((current) => ({ ...current, width: value === codeWidth ? undefined : value }));
          }}
        >
          {widths.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <button type="button" aria-expanded={colorsOpen} onClick={() => setColorsOpen((open) => !open)}>
        Colors
      </button>
      <button type="button" onClick={() => update((current) => ({ ...current, hidden: !current.hidden }))}>
        {settings.hidden ? "Show" : "Hide"}
      </button>
      {(settings.hidden || settings.width !== undefined || settings.style) && (
        <button type="button" onClick={() => update(() => ({}))}>
          Reset
        </button>
      )}
      <button type="button" className="lue-close" aria-label="Close" onClick={() => store.clearSelection()}>
        ×
      </button>
      {colorsOpen && (
        <div className="lue-colors">
          <ColorRow label="Text color" value={text} fallback={DEFAULT_TEXT_COLOR} onChange={(value) => setColor("text", value)} />
          <ColorRow label="Background" value={background} fallback={DEFAULT_BACKGROUND_COLOR} onChange={(value) => setColor("background", value)} />
          <p className={readable ? "lue-ok" : "lue-warning"} role="status">
            {readable
              ? "Easy to read."
              : `Hard to read (${ratio.toFixed(1)}:1, needs ${MIN_CONTRAST}:1). Pick colors further apart to save.`}
          </p>
        </div>
      )}
    </div>
  );
}

function ColorRow({ label, value, fallback, onChange }: { label: string; value?: string; fallback: string; onChange: (value: string | undefined) => void }) {
  return (
    <div className="lue-color-row">
      <label className="lue-field">
        <span>{label}</span>
        <input type="color" value={value ?? fallback} onChange={(event) => onChange(event.target.value.toLowerCase())} />
      </label>
      {value && (
        <button type="button" onClick={() => onChange(undefined)}>
          Default
        </button>
      )}
    </div>
  );
}
