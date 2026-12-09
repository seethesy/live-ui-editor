// The editor's state, independent of any UI framework. Bindings (React today)
// subscribe to it and call its methods. One store per app.

import type { StorageAdapter } from "./adapters";
import { changeCount, changeProblems, emptyChanges, emptySaved, type ChangeSet, type SavedState } from "./changes";
import { draftConflicts, draftKey, makeDraft, readDraft, writeDraft, type Draft } from "./draft";
import { record, redo, startHistory, undo, type History } from "./history";
import { emptyLayout, isDefaultLayout, type LayoutDoc } from "./layout";
import { placeholderError, placeholderNames, placeholdersMatch } from "./placeholders";

export type PluralForms = { one: { key: string; defaultText: string }; other: { key: string; defaultText: string } };

/** What the code says about one editable text. Registered as it renders. */
export type TextDefinition = { defaultText: string; placeholders: string[]; plural?: PluralForms };

/** What the code says about one editable page. */
export type PageDefinition = {
  /** Block ids in code order. */
  blockIds: string[];
  /** Friendly block names shown in the editor. */
  names: Record<string, string>;
  /** Each block's code default width, out of 12. */
  widths: Record<string, number>;
};

export type EditorState = {
  status: "loading" | "ready" | "error";
  loadError: string | null;
  saved: SavedState;
  history: History<ChangeSet>;
  editing: boolean;
  /** Editing, but showing the page as visitors will see it. */
  previewing: boolean;
  saving: boolean;
  saveError: string | null;
  /** Unsaved edits from an earlier session, offered when editing starts. */
  draft: Draft | null;
  /** After picking up a draft: what someone else saved since it was made. */
  conflicts: string[];
  activeText: { key: string; anchor: HTMLElement | null } | null;
  selected: { pageKey: string; blockId: string } | null;
};

export type EditorStoreOptions = {
  adapter: StorageAdapter;
  /** Whether this visitor may edit. The backend must enforce this too. */
  canEdit?: boolean;
  /** Who is editing; enables draft recovery on this device. */
  userId?: string | null;
  /** Prefix for storage keys. Default `live-ui-editor`. */
  namespace?: string;
  /** Where drafts are kept. Default `localStorage`; `null` turns recovery off. */
  draftStorage?: Storage | null;
  /** Called after a successful save. */
  onSave?: (changes: ChangeSet, saved: SavedState) => void;
  /** Called when loading or saving fails. */
  onError?: (error: unknown) => void;
  now?: () => number;
};

const DRAFT_DELAY_MS = 1000;

export type EditorStore = ReturnType<typeof createEditorStore>;

export function createEditorStore(options: EditorStoreOptions) {
  const now = options.now ?? Date.now;
  const namespace = options.namespace ?? "live-ui-editor";
  const storage = options.draftStorage === undefined ? (typeof localStorage === "undefined" ? null : safeLocalStorage()) : options.draftStorage;
  const key = options.userId ? draftKey(namespace, options.userId) : null;
  let canEdit = options.canEdit ?? false;

  const texts = new Map<string, TextDefinition>();
  const pages = new Map<string, PageDefinition>();
  const listeners = new Set<() => void>();
  let draftTimer: ReturnType<typeof setTimeout> | undefined;
  let step = 0;

  let state: EditorState = {
    status: "loading",
    loadError: null,
    saved: emptySaved(),
    history: startHistory(emptyChanges()),
    editing: false,
    previewing: false,
    saving: false,
    saveError: null,
    draft: null,
    conflicts: [],
    activeText: null,
    selected: null,
  };

  const set = (patch: Partial<EditorState>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };

  const pending = () => state.history.present;

  const scheduleDraft = () => {
    if (!key || !storage) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      const changes = pending();
      writeDraft(storage, key, changeCount(changes) ? makeDraft(changes, state.saved, now()) : null);
    }, DRAFT_DELAY_MS);
  };
  const clearDraft = () => {
    clearTimeout(draftTimer);
    if (key) writeDraft(storage, key, null);
  };

  const change = (historyKey: string, apply: (changes: ChangeSet) => ChangeSet) => {
    const next = apply(pending());
    if (next === pending()) return;
    set({ history: record(state.history, next, historyKey, now()), saveError: null });
    scheduleDraft();
  };

  const store = {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get canEdit() {
      return canEdit;
    },
    setCanEdit(value: boolean) {
      canEdit = value;
      if (!value && state.editing) store.cancel();
      else listeners.forEach((listener) => listener());
    },

    async load() {
      try {
        const saved = await options.adapter.load();
        set({ saved, status: "ready", loadError: null });
      } catch (error) {
        options.onError?.(error);
        set({ status: "error", loadError: messageOf(error, "Saved changes couldn't be loaded.") });
      }
    },

    // ---- Registration (called by bindings while rendering) ----
    registerText(textKey: string, definition: TextDefinition) {
      texts.set(textKey, definition);
    },
    textDefinition: (textKey: string) => texts.get(textKey),
    registerPage(pageKey: string, definition: PageDefinition) {
      pages.set(pageKey, definition);
    },
    pageDefinition: (pageKey: string) => pages.get(pageKey),

    // ---- Reading ----
    /** The words a text shows now: a pending edit, else the saved one (if it still fits), else the default. */
    textFor(textKey: string, defaultText: string): string {
      const edit = pending().text[textKey];
      if (edit !== undefined) return edit ?? defaultText;
      const saved = state.saved.text[textKey];
      return saved !== undefined && placeholdersMatch(defaultText, saved) ? saved : defaultText;
    },
    /** A saved text written for an older default whose placeholders changed. */
    isStale(textKey: string, defaultText: string) {
      const saved = state.saved.text[textKey];
      return pending().text[textKey] === undefined && saved !== undefined && !placeholdersMatch(defaultText, saved);
    },
    /** The layout a page shows now, or undefined for its code default. */
    layoutFor(pageKey: string): LayoutDoc | undefined {
      const edit = pending().layouts[pageKey];
      if (edit !== undefined) return edit ?? undefined;
      return state.saved.layouts[pageKey];
    },
    pendingCount: () => changeCount(pending()),
    canUndo: () => state.history.past.length > 0,
    canRedo: () => state.history.future.length > 0,
    /** Why the pending changes can't be saved, in plain language. */
    problems() {
      return changeProblems(withPlaceholders(pending()));
    },

    // ---- Editing ----
    startEditing() {
      if (!canEdit) return;
      const draft = changeCount(pending()) || !key ? null : readDraft(storage, key, now());
      set({ editing: true, previewing: false, draft });
    },
    setPreviewing(previewing: boolean) {
      set({ previewing, activeText: null, selected: null });
    },
    openText(textKey: string, anchor: HTMLElement | null = null) {
      if (state.editing && !state.previewing) set({ activeText: { key: textKey, anchor }, selected: null });
    },
    closeText: () => set({ activeText: null }),
    select(pageKey: string, blockId: string) {
      if (state.editing && !state.previewing) set({ selected: { pageKey, blockId }, activeText: null });
    },
    clearSelection: () => set({ selected: null }),

    /** Stages new words for a text; `null` puts back the default. */
    stageText(textKey: string, text: string | null) {
      change(`text:${textKey}`, (changes) => {
        const definition = texts.get(textKey);
        const saved = state.saved.text[textKey];
        const next = { ...changes.text };
        const backToSaved = text === null ? saved === undefined : text === (saved ?? definition?.defaultText);
        if (backToSaved) {
          if (!(textKey in next)) return changes;
          delete next[textKey];
        } else next[textKey] = text;
        return { ...changes, text: next };
      });
    },

    /**
     * Changes a page's layout, starting from its code default when it has
     * none. Each call is its own Undo step, unless calls share a `join` key
     * (e.g. dragging a color picker), which joins quick repeats into one.
     */
    updateLayout(pageKey: string, apply: (doc: LayoutDoc) => LayoutDoc, options_: { join?: string } = {}) {
      change(options_.join ? `layout:${pageKey}:${options_.join}` : `layout:${pageKey}:#${++step}`, (changes) => {
        const blockIds = pages.get(pageKey)?.blockIds ?? [];
        const current = store.layoutFor(pageKey) ?? emptyLayout(blockIds);
        const doc = apply(current);
        if (doc === current) return changes;
        const next = { ...changes.layouts };
        const hasSaved = pageKey in state.saved.layouts;
        if (isDefaultLayout(doc, blockIds)) {
          if (hasSaved) next[pageKey] = null;
          else delete next[pageKey];
        } else next[pageKey] = doc;
        return { ...changes, layouts: next };
      });
    },
    /** Puts a page back to its code default. */
    resetLayout(pageKey: string) {
      change(`layout:${pageKey}:#${++step}`, (changes) => {
        const next = { ...changes.layouts };
        if (pageKey in state.saved.layouts) next[pageKey] = null;
        else delete next[pageKey];
        return { ...changes, layouts: next };
      });
    },

    undo() {
      set({ history: undo(state.history) });
      scheduleDraft();
    },
    redo() {
      set({ history: redo(state.history) });
      scheduleDraft();
    },

    /** Saves everything pending. Resolves true on success. */
    async save(options_: { keepEditing?: boolean } = {}): Promise<boolean> {
      const changes = withPlaceholders(pending());
      if (!changeCount(changes) || state.saving) {
        if (!options_.keepEditing) store.stopEditing();
        return true;
      }
      const problems = changeProblems(changes);
      if (problems.length) {
        set({ saveError: problems[0]!.message });
        return false;
      }
      set({ saving: true, saveError: null });
      try {
        const result = await options.adapter.save(changes);
        const saved = result ?? (await options.adapter.load());
        clearDraft();
        set({
          saved,
          saving: false,
          history: startHistory(emptyChanges()),
          conflicts: [],
          activeText: null,
          ...(options_.keepEditing ? {} : { editing: false, previewing: false, selected: null }),
        });
        options.onSave?.(changes, saved);
        return true;
      } catch (error) {
        options.onError?.(error);
        set({ saving: false, saveError: messageOf(error, "Your changes couldn't be saved. Try again.") });
        return false;
      }
    },
    /** Throws away everything pending and stops editing. */
    cancel() {
      clearDraft();
      set({
        history: startHistory(emptyChanges()),
        editing: false,
        previewing: false,
        activeText: null,
        selected: null,
        saveError: null,
        draft: null,
        conflicts: [],
      });
    },
    /** Stops editing when nothing is pending. */
    stopEditing() {
      if (changeCount(pending())) return;
      set({ editing: false, previewing: false, activeText: null, selected: null, draft: null });
    },
    /** Applies the offered draft as pending edits (one Undo step). */
    resumeDraft() {
      const draft = state.draft;
      if (!draft) return;
      const conflicts = draftConflicts(draft, state.saved);
      set({ draft: null, conflicts, history: record(state.history, draft.changes, "draft", now()) });
      scheduleDraft();
    },
    discardDraft() {
      clearDraft();
      set({ draft: null });
    },

    destroy() {
      clearTimeout(draftTimer);
      listeners.clear();
    },
  };

  function withPlaceholders(changes: ChangeSet): ChangeSet {
    const placeholders: Record<string, string[]> = {};
    for (const textKey of Object.keys(changes.text)) {
      const definition = texts.get(textKey);
      if (definition) placeholders[textKey] = definition.placeholders;
    }
    return { ...changes, placeholders };
  }

  return store;
}

/** The inline error for an edit, or null. */
export const textEditError = (definition: TextDefinition | undefined, text: string) =>
  definition ? placeholderError(definition.placeholders, text) : null;

export const definitionFor = (defaultText: string, plural?: PluralForms): TextDefinition => ({
  defaultText,
  placeholders: placeholderNames(plural ? `${plural.one.defaultText} ${plural.other.defaultText}` : defaultText),
  plural,
});

function messageOf(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function safeLocalStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
