// Unsaved edits survive a closed tab, a crash or a reload. While editing, the
// pending changes are kept in this device's storage; the next time the same
// person starts editing they can pick them up or throw them away. Nothing
// reaches the server until Save. Storage errors fail silently.

import { changeCount, type ChangeSet, type SavedState } from "./changes";

export const DRAFT_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export type Draft = {
  version: 1;
  savedAt: number;
  changes: ChangeSet;
  /** What each change was made against, to tell whether someone else saved since. */
  bases: { text: Record<string, string | null>; layouts: Record<string, string | null> };
};

export const draftKey = (namespace: string, userId: string) => `${namespace}.draft.${userId}`;

const fingerprint = (value: unknown) => {
  const text = JSON.stringify(value ?? null);
  let hash = 5381;
  for (let index = 0; index < text.length; index++) hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0;
  return String(hash >>> 0);
};

export function makeDraft(changes: ChangeSet, saved: SavedState, now: number): Draft {
  const text: Record<string, string | null> = {};
  for (const key of Object.keys(changes.text)) text[key] = saved.text[key] ?? null;
  const layouts: Record<string, string | null> = {};
  for (const pageKey of Object.keys(changes.layouts)) layouts[pageKey] = saved.layouts[pageKey] ? fingerprint(saved.layouts[pageKey]) : null;
  return { version: 1, savedAt: now, changes, bases: { text, layouts } };
}

export function readDraft(storage: Storage | null, key: string, now: number): Draft | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const draft = JSON.parse(raw) as Draft;
    const valid =
      draft?.version === 1 && typeof draft.savedAt === "number" && draft.changes?.text && draft.changes?.layouts && draft.bases;
    if (!valid || now - draft.savedAt > DRAFT_MAX_AGE || !changeCount(draft.changes)) {
      storage.removeItem(key);
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

export function writeDraft(storage: Storage | null, key: string, draft: Draft | null) {
  if (!storage) return;
  try {
    if (draft) storage.setItem(key, JSON.stringify(draft));
    else storage.removeItem(key);
  } catch {
    // Private windows and full storage: editing still works, without recovery.
  }
}

/** What someone else saved since the draft was made: page keys, then "Wording". */
export function draftConflicts(draft: Draft, saved: SavedState): string[] {
  const pages = Object.keys(draft.bases.layouts).filter(
    (pageKey) => draft.bases.layouts[pageKey] !== (saved.layouts[pageKey] ? fingerprint(saved.layouts[pageKey]) : null),
  );
  const wording = Object.keys(draft.bases.text).some((key) => draft.bases.text[key] !== (saved.text[key] ?? null));
  return [...pages, ...(wording ? ["Wording"] : [])];
}
