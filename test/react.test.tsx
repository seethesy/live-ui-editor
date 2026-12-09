import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Block, EditablePage, LiveEditProvider, memoryAdapter, Plural, T, useText } from "../src";

afterEach(cleanup);

function Page() {
  const placeholder = useText("search.placeholder", "Search…");
  return (
    <EditablePage pageKey="home">
      <Block id="hero" name="Welcome banner">
        <h1>
          <T id="home.hero.title" values={{ shop: <b>Acme</b> }}>
            {"Welcome to {shop}"}
          </T>
        </h1>
        <a href="https://example.com/buy">
          <T id="home.hero.cta">Buy now</T>
        </a>
      </Block>
      <Block id="search" name="Search">
        <input placeholder={placeholder} data-live-text="search.placeholder" />
        <Plural id="home.items" count={2} one="{count} item" other="{count} items" />
      </Block>
    </EditablePage>
  );
}

describe("React bindings", () => {
  it("renders defaults outside a provider", () => {
    render(<Page />);
    expect(screen.getByRole("heading").textContent).toBe("Welcome to Acme");
    expect(screen.getByText("2 items")).toBeTruthy();
  });

  it("renders saved wording and layout for visitors, with no editor", async () => {
    const adapter = memoryAdapter({
      text: { "home.hero.title": "Hello from {shop}" },
      layouts: { home: { version: 1, order: ["search", "hero"], blocks: { search: { hidden: true } } } },
    });
    render(
      <LiveEditProvider adapter={adapter}>
        <Page />
      </LiveEditProvider>,
    );
    await waitFor(() => expect(screen.getByRole("heading").textContent).toBe("Hello from Acme"));
    expect(screen.queryByPlaceholderText("Search…")).toBeNull(); // hidden block
    expect(screen.queryByText(/Edit page/)).toBeNull();
  });

  it("edits a text in place and saves it", async () => {
    const adapter = memoryAdapter();
    render(
      <LiveEditProvider adapter={adapter} canEdit draftStorage={null}>
        <Page />
      </LiveEditProvider>,
    );
    fireEvent.click(await screen.findByText("✎ Edit page"));
    // Clicking the link's words edits them instead of following the link.
    const cta = screen.getByText("Buy now");
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    act(() => {
      cta.dispatchEvent(click);
    });
    expect(click.defaultPrevented).toBe(true);
    const box = screen.getByRole("dialog", { name: "Edit text" }).querySelector("textarea")!;
    fireEvent.change(box, { target: { value: "Order today" } });
    expect(screen.getByRole("link").textContent).toBe("Order today");
    expect(screen.getByText("1 unsaved change")).toBeTruthy();
    fireEvent.click(screen.getByText("Save changes"));
    await waitFor(() => expect(adapter.saved.text).toEqual({ "home.hero.cta": "Order today" }));
    expect(screen.getByText("✎ Edit page")).toBeTruthy();
  });

  it("offers the default's values and refuses unknown ones", async () => {
    render(
      <LiveEditProvider adapter={memoryAdapter()} canEdit draftStorage={null}>
        <Page />
      </LiveEditProvider>,
    );
    fireEvent.click(await screen.findByText("✎ Edit page"));
    act(() => {
      screen.getByText("Welcome to").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    const dialog = screen.getByRole("dialog", { name: "Edit text" });
    expect(dialog.textContent).toContain("shop");
    fireEvent.change(dialog.querySelector("textarea")!, { target: { value: "Hi {shoop}" } });
    expect(screen.getAllByText("{shoop} isn't a value this text can show").length).toBeGreaterThan(0);
    expect((screen.getByText("Save changes") as HTMLButtonElement).disabled).toBe(true);
  });

  it("selects a section and moves, hides and undoes", async () => {
    const adapter = memoryAdapter();
    const { container } = render(
      <LiveEditProvider adapter={adapter} canEdit draftStorage={null}>
        <Page />
      </LiveEditProvider>,
    );
    fireEvent.click(await screen.findByText("✎ Edit page"));
    const search = container.querySelector('[data-live-block="search"]')!;
    act(() => {
      search.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    fireEvent.click(screen.getByRole("button", { name: "Move up" }));
    const ids = () => [...container.querySelectorAll("[data-live-block]")].map((element) => element.getAttribute("data-live-block"));
    expect(ids()).toEqual(["search", "hero"]);
    fireEvent.click(screen.getByText("Hide"));
    expect(screen.getByText("Hidden from visitors")).toBeTruthy();
    fireEvent.click(screen.getByText("Undo"));
    expect(screen.queryByText("Hidden from visitors")).toBeNull();
    fireEvent.click(screen.getByText("Save changes"));
    await waitFor(() => expect(adapter.saved.layouts.home?.order).toEqual(["search", "hero"]));
  });

  it("cancel asks before throwing changes away", async () => {
    render(
      <LiveEditProvider adapter={memoryAdapter()} canEdit draftStorage={null}>
        <Page />
      </LiveEditProvider>,
    );
    fireEvent.click(await screen.findByText("✎ Edit page"));
    act(() => {
      screen.getByText("Buy now").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    fireEvent.change(screen.getByRole("dialog").querySelector("textarea")!, { target: { value: "Go" } });
    fireEvent.click(screen.getByText("Cancel"));
    fireEvent.click(screen.getByText("Throw away"));
    expect(screen.getByText("Buy now")).toBeTruthy();
    expect(screen.getByText("✎ Edit page")).toBeTruthy();
  });
});
