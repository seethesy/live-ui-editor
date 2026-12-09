// Where saved edits live. Pass any object with `load` and `save` to the
// editor; three ready-made adapters cover the common cases.

import { applyChanges, emptySaved, parseSaved, type ChangeSet, type SavedState } from "./changes";

export interface StorageAdapter {
  /** Everything saved so far. */
  load(): Promise<SavedState>;
  /** Saves one batch. May return the new saved state; otherwise `load` is called again. */
  save(changes: ChangeSet): Promise<SavedState | void>;
}

/** Keeps edits in memory. Useful for tests and demos. */
export function memoryAdapter(initial: SavedState = emptySaved()): StorageAdapter & { saved: SavedState } {
  const adapter = {
    saved: initial,
    async load() {
      return adapter.saved;
    },
    async save(changes: ChangeSet) {
      adapter.saved = applyChanges(adapter.saved, changes);
      return adapter.saved;
    },
  };
  return adapter;
}

/**
 * Keeps edits in this browser's localStorage. Edits are only visible on this
 * device: good for prototypes and personal customisation, not for sharing
 * changes with every visitor.
 */
export function localStorageAdapter(key = "live-ui-editor.saved", storage?: Storage): StorageAdapter {
  const store = () => storage ?? globalThis.localStorage;
  const read = () => {
    try {
      const raw = store().getItem(key);
      return raw ? parseSaved(JSON.parse(raw)) : emptySaved();
    } catch {
      return emptySaved();
    }
  };
  return {
    async load() {
      return read();
    },
    async save(changes) {
      const next = applyChanges(read(), changes);
      store().setItem(key, JSON.stringify(next));
      return next;
    },
  };
}

export type RestAdapterOptions = {
  /** The endpoint. `GET` returns the saved state; `POST` takes a change set and returns the new saved state. */
  url: string;
  /** Extra headers, such as an auth token or CSRF header. Can be a function so tokens stay fresh. */
  headers?: Record<string, string> | (() => Record<string, string> | Promise<Record<string, string>>);
  /** Send cookies. Default `same-origin`. */
  credentials?: RequestCredentials;
  fetch?: typeof fetch;
};

export class SaveError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
    this.name = "SaveError";
  }
}

/** Talks to a backend with one endpoint: `GET url` and `POST url`. See docs/backend.md. */
export function restAdapter(options: RestAdapterOptions): StorageAdapter {
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  const headers = async () => (typeof options.headers === "function" ? await options.headers() : (options.headers ?? {}));
  const call = async (init: RequestInit) => {
    const response = await doFetch(options.url, {
      credentials: options.credentials ?? "same-origin",
      ...init,
      headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...(await headers()) },
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const message =
        (body && typeof body === "object" && "message" in body && typeof body.message === "string" && body.message) ||
        (response.status === 401 || response.status === 403 ? "You don't have permission to save changes." : "Your changes couldn't be saved.");
      throw new SaveError(message, response.status, body);
    }
    return parseSaved(body);
  };
  return {
    load: () => call({ method: "GET" }),
    save: (changes) => call({ method: "POST", body: JSON.stringify(changes) }),
  };
}
