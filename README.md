# live-ui-editor

Let the people who run your app change its wording and page layout **right on
the live page**, without filing a request with a developer (or an AI agent)
and waiting for a release.

An editor clicks **Edit page**, clicks any text to rewrite it, clicks a section
to move, resize, hide or recolor it, previews the result, and clicks **Save
changes**. Everyone sees the new version immediately. Nothing is deployed.

![Editing a button's words in place](docs/images/editing-text.png)

- **Safe by design.** Editors change words and arrangement, never code or data.
  Saved wording renders as plain text (never HTML), colors are checked for
  readability (WCAG AA, 4.5:1), and every save is validated by pure functions
  your server can run too.
- **Forgiving.** Undo and Redo for everything, Preview before saving, Cancel
  asks before throwing work away, leaving with unsaved changes asks first,
  and unsaved edits survive a closed tab or crash on that device.
- **Release-proof.** Edits are keyed by stable ids you choose in code. A text
  whose `{placeholders}` changed in a release falls back to the new default
  instead of breaking, and sections added in code slot into saved layouts.
- **Small and dependency-free.** React bindings plus a framework-agnostic core
  (`live-ui-editor/core`). Bring any backend through a two-method adapter.

> Extracted from the live-editing features of Flowbase, a production
> operations app, and generalised for any React app.

## Install

```sh
npm install live-ui-editor
```

React 18 or newer is required for the components. The `live-ui-editor/core`
entry point has no dependencies at all.

## Quick start

```tsx
import { createRoot } from "react-dom/client";
import { LiveEditProvider, EditablePage, Block, T, restAdapter } from "live-ui-editor";
import "live-ui-editor/styles.css";

const adapter = restAdapter({ url: "/api/live-edit" });

function Home() {
  return (
    <EditablePage pageKey="home">
      <Block id="hero" name="Welcome banner">
        <h1><T id="home.hero.title">Welcome to our shop</T></h1>
        <p><T id="home.hero.subtitle">Fresh bread every morning.</T></p>
      </Block>
      <Block id="menu" name="Menu" width={8}>…</Block>
      <Block id="hours" name="Opening hours" width={4}>…</Block>
    </EditablePage>
  );
}

createRoot(document.getElementById("root")!).render(
  <LiveEditProvider adapter={adapter} canEdit={user.isEditor} userId={user.id}>
    <Home />
  </LiveEditProvider>,
);
```

That's it. Visitors see the page with any saved edits applied. People with
`canEdit` also see an **✎ Edit page** button.

Try it locally: `npm install && npm run example` starts the bakery demo in
[`examples/basic`](examples/basic), which saves to your browser.

## Making text editable

Wrap each piece of built-in wording in `<T>` with a stable id. The children
are the default text.

```tsx
<h2><T id="orders.list.title">Your orders</T></h2>
```

**Live values** go in `{placeholders}`. The editor shows them as "Insert a
value" buttons with readable names, and refuses wording that uses a value the
text can't show. Leaving a value out is allowed.

```tsx
<T id="orders.greeting" values={{ name: <b>{user.firstName}</b> }}>
  {"Welcome back, {name}"}
</T>
```

Never build a sentence by gluing strings around `<T>`: the editor should get
the whole sentence.

**Singular and plural** forms are edited side by side:

```tsx
<Plural id="cart.count" count={items.length} one="{count} item" other="{count} items" />
```

**Text that can't be an element** (an input placeholder, alt text, a document
title) uses `useText`. Put `data-live-text` on the element so a click edits it:

```tsx
const placeholder = useText("search.placeholder", "Search products…");
<input placeholder={placeholder} data-live-text="search.placeholder" />
```

**Labels from a map** (statuses, categories) share one key per value:

```tsx
<LabelT id="labels.order-status" value={order.status}>{statusLabels[order.status]}</LabelT>
// key: labels.order-status.shipped
```

### Key rules

- Keys are dotted lowercase words: `area.screen.element`, e.g. `checkout.summary.title`.
- One key, one default. A different string needs a different key.
- **Never rename a released key**: saved edits are matched by key. If you must,
  migrate the stored row on your backend.
- If a release changes a text's placeholders, older saved wording that uses a
  removed placeholder is ignored (the new default shows) and is marked for the
  editor to update.

## Making a page arrangeable

Wrap the page in `<EditablePage pageKey="…">` and each section in a `<Block>`:

| Prop | |
| --- | --- |
| `id` | Stable, unique on the page, lowercase-with-hyphens. Saved; don't rename. |
| `name` | What editors see the section called ("Opening hours"). |
| `width` | Default width in columns out of 12. Default 12. |

Editors can move a section up or down, change its width (Full, Three quarters,
Two thirds, Half, One third, One quarter), hide it from visitors, and set its
text and background colors. Picking a background picks a readable text color
automatically, and an unreadable combination can't be saved.

![A selected section with its toolbar and the readability check](docs/images/editing-section.png)

 On screens
narrower than 640px every section is full width.

With no saved layout the page renders exactly as your code does. Sections you
add in a later release appear right after the section that precedes them in
code; sections you remove are ignored.

Every direct child of `EditablePage` should be a `Block` (fragments are fine).

## Who can edit

`canEdit` only decides whether the **Edit page** button shows. It is **not a
security boundary**: your backend must refuse saves from anyone who isn't
allowed to edit. See [docs/backend.md](docs/backend.md).

## Storing edits

The provider takes an `adapter` with two methods:

```ts
interface StorageAdapter {
  load(): Promise<SavedState>;                      // { text, layouts }
  save(changes: ChangeSet): Promise<SavedState | void>;
}
```

Three come built in:

| Adapter | Use it for |
| --- | --- |
| `restAdapter({ url, headers?, credentials?, fetch? })` | Production. `GET url` loads, `POST url` saves. Contract and a sample Express server in [docs/backend.md](docs/backend.md). |
| `localStorageAdapter(key?)` | Demos, prototypes, per-device personalisation. Edits stay in one browser. |
| `memoryAdapter(initial?)` | Tests. |

Anything else (Supabase, Firebase, a CMS, a file) is a few lines: load the
saved state, and apply a change set with the exported `applyChanges`.

## Provider options

| Prop | Default | |
| --- | --- | --- |
| `adapter` | required | Where edits are loaded from and saved to. |
| `canEdit` | `false` | Show the Edit page button. |
| `userId` | none | Turns on recovery of unsaved edits on this device (kept per user, 7 days). |
| `draftStorage` | `localStorage` | Where drafts are kept; `null` turns recovery off. |
| `namespace` | `"live-ui-editor"` | Prefix for browser storage keys. |
| `ui` | `true` | Render the built-in toolbar and text editor. Set `false` to build your own. |
| `onSave(changes, saved)` | | Called after each successful save (analytics, cache busting). |
| `onError(error)` | | Called when loading or saving fails. |

## Building your own editor UI

`useLiveEdit()` returns the editor's state and actions: `editing`,
`previewing`, `pendingCount`, `problems`, `canUndo`, `canRedo`, `saving`,
`saveError`, `draft`, `startEditing()`, `save()`, `cancel()`, `undo()`,
`redo()`, `setPreviewing()`, `resumeDraft()`, `discardDraft()`, plus the
underlying `store`. Pass `ui={false}` to the provider and compose
`EditorToolbar`, `TextEditor` and `BlockToolbar` or your own components.

Mark any control of yours that must keep working during editing with
`data-live-edit-chrome`; everything else on the page is inert while editing
(links don't navigate, buttons don't press, forms don't submit).

## Theming

The editor's chrome reads CSS variables you can override:

```css
:root {
  --lue-accent: #7a3e12;     /* buttons, outlines */
  --lue-font: "Inter", sans-serif;
  --lue-bar-height: 52px;    /* space reserved at the top while editing */
  --lue-gap: 24px;           /* space between sections */
}
```

## Without React

`live-ui-editor/core` is framework-agnostic: `createEditorStore` holds the
session (pending edits, undo history, drafts, save), and the pure helpers
(`resolveOrder`, `updateBlock`, `nudgeBlock`, `placeholderError`,
`changeProblems`, `applyChanges`, `contrastRatio`, …) do the rest. Vue, Svelte
or vanilla bindings can be built on it; contributions welcome.

## For the people doing the editing

[docs/editor-guide.md](docs/editor-guide.md) is a one-page, plain-language
guide you can hand to the people who will edit your app.

## What it doesn't do (yet)

- Edit record data, emails, PDFs or server-generated messages. It edits the
  built-in wording and layout of screens.
- Role-specific layouts ("show this section only to managers"). Hidden
  sections are hidden from everyone.
- Rich text in edits. Saved wording is plain text by design.
- Drag and drop. Sections move with Up and Down buttons, which are easier to
  use precisely and work with a keyboard.

## Development

```sh
npm install
npm test          # vitest
npm run typecheck
npm run build     # dist/ (ESM, CJS, types, styles.css)
npm run example   # the demo app
```

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
