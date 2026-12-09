import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import type { StorageAdapter } from "../core/adapters";
import type { ChangeSet, SavedState } from "../core/changes";
import { guardPage } from "../core/guard";
import { createEditorStore, type EditorState, type EditorStore } from "../core/store";
import { EditorToolbar } from "./toolbar";
import { TextEditor } from "./text-editor";

const StoreContext = createContext<EditorStore | null>(null);

/** The editor store, or null outside a LiveEditProvider (texts then show their defaults). */
export const useEditorStore = () => useContext(StoreContext);

const inertState: EditorState | null = null;
const noop = () => () => {};

/** Re-renders when the editor's state changes. Null outside a provider. */
export function useEditorState(): EditorState | null {
  const store = useEditorStore();
  return useSyncExternalStore(store ? store.subscribe : noop, store ? store.getState : () => inertState, store ? store.getState : () => inertState);
}

export type LiveEditProviderProps = {
  /** Where saved edits are loaded from and saved to. */
  adapter: StorageAdapter;
  /**
   * Whether this visitor may edit (shows the Edit page button). Hiding the
   * button is not security: your backend must refuse saves from others.
   */
  canEdit?: boolean;
  /** Who is editing; turns on recovery of unsaved edits on this device. */
  userId?: string | null;
  /** Prefix for browser storage keys. */
  namespace?: string;
  /** Where unsaved drafts are kept. Default localStorage; null turns recovery off. */
  draftStorage?: Storage | null;
  /** Show the built-in toolbar and text editor. Turn off to build your own with useLiveEdit(). */
  ui?: boolean;
  onSave?: (changes: ChangeSet, saved: SavedState) => void;
  onError?: (error: unknown) => void;
  /** Use a store you created yourself (createEditorStore) instead. */
  store?: EditorStore;
  children: ReactNode;
};

/** Wrap your app once. Every <T>, useText and <EditablePage> inside it becomes editable. */
export function LiveEditProvider({ adapter, canEdit = false, userId, namespace, draftStorage, ui = true, onSave, onError, store: given, children }: LiveEditProviderProps) {
  const [store] = useState(
    () => given ?? createEditorStore({ adapter, canEdit, userId, namespace, draftStorage, onSave, onError }),
  );
  useEffect(() => {
    void store.load();
  }, [store]);
  useEffect(() => store.setCanEdit(canEdit), [store, canEdit]);
  useEffect(() => () => {
    if (!given) store.destroy();
  }, [store, given]);

  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const active = state.editing && !state.previewing;

  // While editing, nothing on the page acts; clicks edit text or select sections.
  useEffect(() => {
    if (!active) return;
    return guardPage({
      onText: (element, key) => store.openText(key, element),
      onBlock: (pageKey, blockId) => store.select(pageKey, blockId),
      onNothing: () => {
        store.clearSelection();
        store.closeText();
      },
    });
  }, [active, store]);

  // Undo / Redo shortcuts and Escape.
  useEffect(() => {
    if (!state.editing) return;
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && event.target.closest("input, textarea, [contenteditable]");
      if (event.key === "Escape") {
        store.closeText();
        store.clearSelection();
        return;
      }
      if (typing || !(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        store.undo();
      } else if ((key === "z" && event.shiftKey) || key === "y") {
        event.preventDefault();
        store.redo();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [state.editing, store]);

  // Leaving with unsaved edits asks first.
  const count = store.pendingCount();
  useEffect(() => {
    if (!count) return;
    const onLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [count]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("lue-editing", state.editing);
    root.classList.toggle("lue-previewing", state.editing && state.previewing);
    return () => root.classList.remove("lue-editing", "lue-previewing");
  }, [state.editing, state.previewing]);

  return (
    <StoreContext.Provider value={store}>
      {children}
      {ui && <EditorToolbar />}
      {ui && <TextEditor />}
    </StoreContext.Provider>
  );
}

/**
 * Everything needed to build your own editor UI: state plus actions.
 * Outside a provider, returns null.
 */
export function useLiveEdit() {
  const store = useEditorStore();
  const state = useEditorState();
  if (!store || !state) return null;
  return {
    ...state,
    canEdit: store.canEdit,
    pendingCount: store.pendingCount(),
    canUndo: store.canUndo(),
    canRedo: store.canRedo(),
    problems: store.problems(),
    startEditing: store.startEditing,
    save: store.save,
    cancel: store.cancel,
    undo: store.undo,
    redo: store.redo,
    setPreviewing: store.setPreviewing,
    resumeDraft: store.resumeDraft,
    discardDraft: store.discardDraft,
    store,
  };
}
