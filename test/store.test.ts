import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEditorStore, definitionFor, emptyLayout, memoryAdapter, nudgeBlock, restAdapter, localStorageAdapter } from "../src/core";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => void map.delete(key),
    setItem: (key, value) => void map.set(key, value),
  };
}

describe("editor store", () => {
  beforeEach(() => vi.useRealTimers());

  it("shows pending, then saved, then default wording", async () => {
    const adapter = memoryAdapter({ text: { "home.title": "Saved title" }, layouts: {} });
    const store = createEditorStore({ adapter, canEdit: true, draftStorage: null });
    expect(store.textFor("home.title", "Default")).toBe("Default");
    await store.load();
    expect(store.textFor("home.title", "Default")).toBe("Saved title");
    store.registerText("home.title", definitionFor("Default"));
    store.startEditing();
    store.stageText("home.title", "Pending");
    expect(store.textFor("home.title", "Default")).toBe("Pending");
    expect(store.pendingCount()).toBe(1);
    store.stageText("home.title", "Saved title");
    expect(store.pendingCount()).toBe(0); // back to what is saved
  });

  it("shows the default for a saved text whose placeholders changed", async () => {
    const store = createEditorStore({ adapter: memoryAdapter({ text: { greet: "Hi {oldName}" }, layouts: {} }), draftStorage: null });
    await store.load();
    expect(store.textFor("greet", "Hi {name}")).toBe("Hi {name}");
    expect(store.isStale("greet", "Hi {name}")).toBe(true);
  });

  it("saves, resets to default and undoes", async () => {
    const adapter = memoryAdapter({ text: { "a.b": "Saved" }, layouts: {} });
    const onSave = vi.fn();
    const store = createEditorStore({ adapter, canEdit: true, draftStorage: null, onSave });
    await store.load();
    store.registerText("a.b", definitionFor("Default"));
    store.registerText("c.d", definitionFor("Other"));
    store.startEditing();
    store.stageText("a.b", null);
    store.stageText("c.d", "Changed");
    expect(store.pendingCount()).toBe(2);
    store.undo();
    expect(store.pendingCount()).toBe(1);
    store.redo();
    expect(await store.save()).toBe(true);
    expect(adapter.saved.text).toEqual({ "c.d": "Changed" });
    expect(store.getState().editing).toBe(false);
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("refuses to save a text with an unknown placeholder", async () => {
    const adapter = memoryAdapter();
    const store = createEditorStore({ adapter, canEdit: true, draftStorage: null });
    await store.load();
    store.registerText("greet", definitionFor("Hi {name}"));
    store.startEditing();
    store.stageText("greet", "Hi {nmae}");
    expect(await store.save()).toBe(false);
    expect(store.getState().saveError).toBe("{nmae} isn't a value this text can show");
    expect(adapter.saved.text).toEqual({});
  });

  it("does nothing for visitors who can't edit", async () => {
    const store = createEditorStore({ adapter: memoryAdapter(), draftStorage: null });
    store.startEditing();
    expect(store.getState().editing).toBe(false);
  });

  it("stages layouts and drops ones that match the code default", async () => {
    const adapter = memoryAdapter();
    const store = createEditorStore({ adapter, canEdit: true, draftStorage: null });
    await store.load();
    const blockIds = ["hero", "features"];
    store.registerPage("home", { blockIds, names: {}, widths: {} });
    store.startEditing();
    store.updateLayout("home", (doc) => nudgeBlock(doc, blockIds, "features", -1));
    expect(store.layoutFor("home")?.order).toEqual(["features", "hero"]);
    store.updateLayout("home", (doc) => nudgeBlock(doc, blockIds, "features", 1));
    expect(store.pendingCount()).toBe(0);
    store.updateLayout("home", (doc) => nudgeBlock(doc, blockIds, "features", -1));
    await store.save();
    expect(adapter.saved.layouts.home?.order).toEqual(["features", "hero"]);
    // Resetting a saved page sends null.
    store.startEditing();
    store.resetLayout("home");
    expect(store.layoutFor("home")).toBeUndefined();
    await store.save();
    expect(adapter.saved.layouts).toEqual({});
  });

  it("keeps a draft and offers it next time", async () => {
    vi.useFakeTimers();
    const draftStorage = memoryStorage();
    const adapter = memoryAdapter();
    const first = createEditorStore({ adapter, canEdit: true, userId: "u1", draftStorage });
    await first.load();
    first.registerText("a.b", definitionFor("Default"));
    first.startEditing();
    first.stageText("a.b", "Unsaved");
    vi.advanceTimersByTime(1500);
    expect(draftStorage.getItem("live-ui-editor.draft.u1")).toContain("Unsaved");

    // Someone else saves the same text meanwhile.
    adapter.saved = { text: { "a.b": "Theirs" }, layouts: {} };
    const second = createEditorStore({ adapter, canEdit: true, userId: "u1", draftStorage });
    await second.load();
    second.startEditing();
    expect(second.getState().draft?.changes.text).toEqual({ "a.b": "Unsaved" });
    second.resumeDraft();
    expect(second.textFor("a.b", "Default")).toBe("Unsaved");
    expect(second.getState().conflicts).toEqual(["Wording"]);
    second.cancel();
    expect(draftStorage.getItem("live-ui-editor.draft.u1")).toBeNull();
  });

  it("reports save failures without losing edits", async () => {
    const store = createEditorStore({
      adapter: { load: async () => ({ text: {}, layouts: {} }), save: async () => Promise.reject(new Error("Server is down")) },
      canEdit: true,
      draftStorage: null,
    });
    await store.load();
    store.registerText("a.b", definitionFor("x"));
    store.startEditing();
    store.stageText("a.b", "y");
    expect(await store.save()).toBe(false);
    expect(store.getState().saveError).toBe("Server is down");
    expect(store.pendingCount()).toBe(1);
  });
});

describe("adapters", () => {
  it("restAdapter GETs and POSTs one endpoint", async () => {
    const fetch = vi.fn(async (_url: string, init?: RequestInit) =>
      new Response(JSON.stringify(init?.method === "POST" ? { text: { "a.b": "New" }, layouts: {} } : { text: {}, layouts: {} }), { status: 200 }),
    );
    const adapter = restAdapter({ url: "/api/live-edit", fetch: fetch as unknown as typeof globalThis.fetch, headers: () => ({ Authorization: "Bearer t" }) });
    expect(await adapter.load()).toEqual({ text: {}, layouts: {} });
    expect(await adapter.save({ text: { "a.b": "New" }, layouts: {} })).toEqual({ text: { "a.b": "New" }, layouts: {} });
    const [, init] = fetch.mock.calls[1]!;
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer t");
  });
  it("restAdapter turns errors into plain messages", async () => {
    const adapter = restAdapter({ url: "/x", fetch: (async () => new Response("{}", { status: 403 })) as typeof fetch });
    await expect(adapter.save({ text: {}, layouts: {} })).rejects.toThrow("You don't have permission to save changes.");
  });
  it("localStorageAdapter round-trips", async () => {
    const storage = memoryStorage();
    const adapter = localStorageAdapter("k", storage);
    await adapter.save({ text: { "a.b": "Hi" }, layouts: { home: nudgeBlock(emptyLayout(["x", "y"]), ["x", "y"], "y", -1) } });
    expect(await localStorageAdapter("k", storage).load()).toEqual({
      text: { "a.b": "Hi" },
      layouts: { home: { version: 1, order: ["y", "x"], blocks: {} } },
    });
  });
});
