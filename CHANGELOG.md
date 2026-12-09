# Changelog

## 0.1.0 (unreleased)

First release, extracted from Flowbase's live edit.

- `<T>`, `<Plural>`, `useText`, `<LabelT>`: editable wording with `{placeholder}` values.
- `<EditablePage>` and `<Block>`: reorder, resize (12 columns), hide and recolor sections.
- Editor toolbar with Undo/Redo, Preview, Cancel and Save; inline text editor.
- Draft recovery on the same device; leave-page warning; page is inert while editing.
- `restAdapter`, `localStorageAdapter`, `memoryAdapter`, and server-side validation (`changeProblems`, `applyChanges`).
- Framework-agnostic core at `live-ui-editor/core`.
