import { useState } from "react";
import { useLiveEdit } from "./context";

const changesText = (count: number) => (count === 1 ? "1 unsaved change" : `${count} unsaved changes`);

/** The Edit page button, and while editing the bar with Undo, Redo, Preview, Cancel and Save. */
export function EditorToolbar() {
  const live = useLiveEdit();
  const [confirmCancel, setConfirmCancel] = useState(false);
  if (!live || !live.canEdit) return null;

  if (!live.editing) {
    if (live.status !== "ready") return null;
    return (
      <button type="button" className="lue-start" data-live-edit-chrome="" onClick={live.startEditing}>
        ✎ Edit page
      </button>
    );
  }

  const count = live.pendingCount;
  const problem = live.problems[0]?.message;
  return (
    <div className="lue-bar" data-live-edit-chrome="" role="region" aria-label="Page editor">
      <div className="lue-bar-main">
        <strong className="lue-bar-title">{live.previewing ? "Previewing" : "Editing"}</strong>
        <span className="lue-bar-hint">
          {live.previewing ? "This is what visitors will see." : "Click any text to change it. Click a section to move, resize or hide it."}
        </span>
        <span className="lue-bar-spacer" />
        {count > 0 && <span className="lue-count">{changesText(count)}</span>}
        <button type="button" onClick={live.undo} disabled={!live.canUndo} title="Undo (Ctrl+Z)">
          Undo
        </button>
        <button type="button" onClick={live.redo} disabled={!live.canRedo} title="Redo (Ctrl+Shift+Z)">
          Redo
        </button>
        <button type="button" onClick={() => live.setPreviewing(!live.previewing)}>
          {live.previewing ? "Back to editing" : "Preview"}
        </button>
        {confirmCancel ? (
          <span className="lue-confirm">
            Throw away {changesText(count)}?
            <button
              type="button"
              className="lue-danger"
              onClick={() => {
                setConfirmCancel(false);
                live.cancel();
              }}
            >
              Throw away
            </button>
            <button type="button" onClick={() => setConfirmCancel(false)}>
              Keep editing
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => (count ? setConfirmCancel(true) : live.cancel())}>
            {count ? "Cancel" : "Done"}
          </button>
        )}
        <button
          type="button"
          className="lue-primary"
          disabled={!count || live.saving || Boolean(problem)}
          title={problem}
          onClick={() => void live.save()}
        >
          {live.saving ? "Saving…" : "Save changes"}
        </button>
      </div>
      {live.draft && (
        <div className="lue-notice" role="status">
          You have {changesText(Object.keys(live.draft.changes.text).length + Object.keys(live.draft.changes.layouts).length)} from{" "}
          {new Date(live.draft.savedAt).toLocaleString()}.
          <button type="button" className="lue-primary" onClick={live.resumeDraft}>
            Pick up where I left off
          </button>
          <button type="button" onClick={live.discardDraft}>
            Throw them away
          </button>
        </div>
      )}
      {live.conflicts.length > 0 && (
        <div className="lue-notice lue-warning" role="status">
          Check before saving: someone else changed {live.conflicts.join(", ")} since these edits were made.
        </div>
      )}
      {(live.saveError || problem) && (
        <div className="lue-notice lue-warning" role="alert">
          {live.saveError ?? problem}
        </div>
      )}
    </div>
  );
}
