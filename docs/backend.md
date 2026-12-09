# Backend contract

`restAdapter({ url })` talks to one endpoint.

## `GET <url>`

Returns everything saved. Anyone who views the app needs this (the saved
wording and layouts are part of the page), so it is usually public.

```json
{
  "text": { "home.hero.title": "Welcome to Corner Bakery" },
  "layouts": {
    "home": {
      "version": 1,
      "order": ["hero", "hours", "menu", "news"],
      "blocks": { "hours": { "width": 4, "style": { "text": "#ffffff", "background": "#7a3e12" } } }
    }
  }
}
```

## `POST <url>`

Saves one batch and returns the new saved state (same shape as `GET`).

```json
{
  "text": { "home.hero.cta": "Order for pickup", "home.hero.subtitle": null },
  "layouts": { "home": { "version": 1, "order": ["hero", "menu"], "blocks": {} } },
  "placeholders": { "home.hero.cta": [] }
}
```

- A `null` text or layout resets it to the code default: delete the stored row.
- `placeholders` lists, for each edited text, the `{names}` its default allows.
- Apply the whole batch in one transaction.

On failure, answer with a 4xx or 5xx and `{ "message": "Plain words for the editor" }`;
the editor shows the message. 401 and 403 without a message show "You don't
have permission to save changes."

## Security checklist

1. **Authorise every POST.** `canEdit` on the client only hides a button.
   Check the session or token and the user's role on the server.
2. **Validate every POST** with `changeProblems` (refuses bad keys, empty or
   too-long text, unknown placeholders, invalid layouts and unreadable colors).
   Answer 400 with the first problem's message.
3. **Store text as text.** The library renders saved wording as React text
   nodes, never as HTML. Don't render it with `dangerouslySetInnerHTML`
   anywhere else either.
4. **Protect against CSRF** if you authenticate with cookies (pass a CSRF
   header through `restAdapter({ headers })`).
5. **Keep an audit log** of who saved what, so a change can be traced and
   undone.

## Sample server (Express)

```js
import express from "express";
import { applyChanges, changeProblems, parseSaved } from "live-ui-editor/core";

const app = express();
app.use(express.json({ limit: "256kb" }));

let saved = { text: {}, layouts: {} }; // use your database

app.get("/api/live-edit", (req, res) => res.json(saved));

app.post("/api/live-edit", requireEditor, (req, res) => {
  const changes = { text: req.body?.text ?? {}, layouts: req.body?.layouts ?? {}, placeholders: req.body?.placeholders };
  const problems = changeProblems(changes);
  if (problems.length) return res.status(400).json({ message: problems[0].message, problems });
  saved = parseSaved(applyChanges(saved, changes));
  audit(req.user, changes);
  res.json(saved);
});

function requireEditor(req, res, next) {
  if (req.user?.role === "admin") return next();
  res.status(403).json({ message: "Only admins can change the page." });
}
```

## A SQL schema that fits

```sql
create table ui_text   (key text primary key, text text not null, updated_by text, updated_at timestamptz default now());
create table ui_layout (page_key text primary key, doc jsonb not null, updated_by text, updated_at timestamptz default now());
```

`GET` selects both tables into the JSON above; `POST` upserts or deletes rows
per entry, in one transaction.

## Other backends

Write your own adapter:

```ts
import { applyChanges, type StorageAdapter } from "live-ui-editor";

const supabaseAdapter: StorageAdapter = {
  async load() { /* read rows, return { text, layouts } */ },
  async save(changes) { /* write rows; return the new state or nothing */ },
};
```

Writes from the browser straight to a database must still be protected by the
database's own rules (for example row-level security that only lets editors
write).
