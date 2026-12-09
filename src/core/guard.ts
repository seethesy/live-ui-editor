// While editing, nothing on the page acts: links don't navigate, buttons don't
// press, forms don't submit and typing doesn't reach fields. A click on
// editable text opens its editor, and a click inside a section selects it.
// Installed once at the document (capture phase), not per component.

export const ACTING =
  "a, button, input, select, textarea, label, summary, [contenteditable=''], [contenteditable='true'], [role='button'], [role='link'], [role='switch'], [role='checkbox'], [role='menuitem'], [role='option'], [role='combobox'], [role='textbox'], [role='radio'], [role='tab']";

/** The editor's own controls. Mark any of yours the same way to keep them working. */
export const CHROME = "[data-live-edit-chrome]";
export const TEXT_ATTR = "data-live-text";
export const BLOCK_ATTR = "data-live-block";
export const PAGE_ATTR = "data-live-page";

export type GuardHandlers = {
  /** Editable text was clicked. */
  onText: (element: HTMLElement, key: string) => void;
  /** A section was clicked. */
  onBlock: (pageKey: string, blockId: string, element: HTMLElement) => void;
  /** A click landed outside any section and outside the editor. */
  onNothing?: () => void;
};

const elementOf = (target: EventTarget | null): Element | null =>
  target instanceof Element ? target : ((target as Node | null)?.parentElement ?? null);

/** Installs the guard; returns its removal. */
export function guardPage(handlers: GuardHandlers, doc: Document = document): () => void {
  const stop = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const outsideChrome = (event: Event) => {
    const element = elementOf(event.target);
    return element && !element.closest(CHROME) ? element : null;
  };
  const press = (event: Event) => {
    const element = outsideChrome(event);
    if (element?.closest(ACTING)) event.preventDefault();
  };
  const click = (event: MouseEvent) => {
    const element = outsideChrome(event);
    if (!element) return;
    const text = element.closest<HTMLElement>(`[${TEXT_ATTR}]`);
    if (text) {
      stop(event);
      handlers.onText(text, text.getAttribute(TEXT_ATTR)!);
      return;
    }
    const acting = element.closest(ACTING);
    if (acting) stop(event);
    const block = element.closest<HTMLElement>(`[${BLOCK_ATTR}]`);
    if (block) {
      const page = block.getAttribute(PAGE_ATTR);
      if (page) handlers.onBlock(page, block.getAttribute(BLOCK_ATTR)!, block);
    } else handlers.onNothing?.();
  };
  const key = (event: KeyboardEvent) => {
    const element = outsideChrome(event);
    const acting = element?.closest<HTMLElement>(ACTING);
    if (!element || !acting) return;
    if (event.key === "Enter" || event.key === " ") {
      stop(event);
      const text = element.closest<HTMLElement>(`[${TEXT_ATTR}]`) ?? acting.querySelector<HTMLElement>(`[${TEXT_ATTR}]`);
      if (text) handlers.onText(text, text.getAttribute(TEXT_ATTR)!);
      return;
    }
    // Typing never reaches a field on the page; Tab and the arrows still move.
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) stop(event);
  };
  const block = (event: Event) => {
    if (outsideChrome(event)?.closest(ACTING) || event.type === "submit") {
      if (outsideChrome(event)) stop(event);
    }
  };
  const options = { capture: true } as const;
  const listeners: [string, EventListener][] = [
    ["pointerdown", press],
    ["mousedown", press],
    ["click", click as EventListener],
    ["auxclick", click as EventListener],
    ["keydown", key as EventListener],
    ["beforeinput", block],
    ["submit", block],
    ["change", block],
  ];
  for (const [type, listener] of listeners) doc.addEventListener(type, listener, options);
  return () => {
    for (const [type, listener] of listeners) doc.removeEventListener(type, listener, options);
  };
}
