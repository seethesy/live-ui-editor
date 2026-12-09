import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { placeholderLabel } from "../core/placeholders";
import { textEditError } from "../core/store";
import { useEditorState, useEditorStore } from "./context";

/** The popover that edits one text (or both forms of a plural). */
export function TextEditor() {
  const store = useEditorStore();
  const state = useEditorState();
  const active = state?.activeText;
  if (!store || !state || !active || !state.editing || state.previewing) return null;
  const definition = store.textDefinition(active.key);
  if (!definition) return null;
  const forms = definition.plural
    ? [
        { key: definition.plural.one.key, label: "When there is exactly one", defaultText: definition.plural.one.defaultText },
        { key: definition.plural.other.key, label: "Any other number", defaultText: definition.plural.other.defaultText },
      ]
    : [{ key: active.key, label: "Text", defaultText: definition.defaultText }];
  return <Popover key={active.key} anchor={active.anchor} forms={forms} placeholders={definition.placeholders} onClose={store.closeText} />;
}

type Form = { key: string; label: string; defaultText: string };

function Popover({ anchor, forms, placeholders, onClose }: { anchor: HTMLElement | null; forms: Form[]; placeholders: string[]; onClose: () => void }) {
  const store = useEditorStore()!;
  useEditorState();
  const ref = useRef<HTMLDivElement>(null);
  const fields = useRef<(HTMLTextAreaElement | null)[]>([]);
  const [focused, setFocused] = useState(0);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const box = ref.current?.getBoundingClientRect();
      const rect = anchor?.isConnected ? anchor.getBoundingClientRect() : null;
      const width = box?.width ?? 360;
      const height = box?.height ?? 200;
      if (!rect) return setPosition({ top: Math.max(16, (window.innerHeight - height) / 2), left: Math.max(16, (window.innerWidth - width) / 2) });
      const below = rect.bottom + 8;
      const top = below + height > window.innerHeight - 8 ? Math.max(8, rect.top - height - 8) : below;
      const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - width - 8));
      setPosition({ top, left });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [anchor]);

  useEffect(() => {
    fields.current[0]?.focus();
    fields.current[0]?.select();
  }, []);

  const definition = store.textDefinition(forms[0]!.key);
  const insert = (name: string) => {
    const index = focused;
    const field = fields.current[index];
    const form = forms[index]!;
    const current = store.textFor(form.key, form.defaultText);
    const start = field?.selectionStart ?? current.length;
    const end = field?.selectionEnd ?? current.length;
    const token = `{${name}}`;
    store.stageText(form.key, current.slice(0, start) + token + current.slice(end));
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  return (
    <div
      ref={ref}
      className="lue-popover"
      data-live-edit-chrome=""
      role="dialog"
      aria-label="Edit text"
      style={position ? { top: position.top, left: position.left } : { visibility: "hidden" }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      {forms.map((form, index) => {
        const value = store.textFor(form.key, form.defaultText);
        const error = textEditError(definition, value) ?? (value.trim() ? null : "The text can't be empty.");
        const changed = value !== form.defaultText;
        return (
          <div className="lue-form" key={form.key}>
            <label className="lue-field lue-field-block">
              <span>{form.label}</span>
              <textarea
                ref={(element) => {
                  fields.current[index] = element;
                }}
                rows={Math.min(8, Math.max(2, Math.ceil(value.length / 40)))}
                value={value}
                aria-invalid={Boolean(error)}
                onFocus={() => setFocused(index)}
                onChange={(event) => store.stageText(form.key, event.target.value)}
              />
            </label>
            {error && (
              <p className="lue-warning" role="alert">
                {error}
              </p>
            )}
            {changed && (
              <p className="lue-original">
                Original: <span>{form.defaultText}</span>{" "}
                <button type="button" className="lue-link" onClick={() => store.stageText(form.key, null)}>
                  Use original
                </button>
              </p>
            )}
          </div>
        );
      })}
      {placeholders.length > 0 && (
        <div className="lue-values">
          <span>Insert a value:</span>
          {placeholders.map((name) => (
            <button key={name} type="button" className="lue-chip" onClick={() => insert(name)} title={`Shows the ${placeholderLabel(name)} here`}>
              {placeholderLabel(name)}
            </button>
          ))}
        </div>
      )}
      <div className="lue-actions">
        <button type="button" className="lue-primary" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}
