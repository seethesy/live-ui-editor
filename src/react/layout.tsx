import { Children, Fragment, isValidElement, useMemo, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { GRID_COLUMNS, isBlockId, resolveOrder } from "../core/layout";
import { useEditorState, useEditorStore } from "./context";
import { BlockToolbar } from "./block-toolbar";
import { isDev } from "./dev";

export type BlockProps = {
  /** A stable id, unique on the page: lowercase words joined by hyphens (`hero`, `price-table`). */
  id: string;
  /** What editors see this section called, e.g. "Welcome banner". */
  name?: string;
  /** Default width in columns out of 12. Default 12 (full width). */
  width?: number;
  className?: string;
  children?: ReactNode;
};

/** One section of an EditablePage. Editors can move it, resize it, hide it and change its colors. */
export function Block({ children }: BlockProps) {
  return <>{children}</>;
}

function collectBlocks(children: ReactNode): ReactElement<BlockProps>[] {
  const blocks: ReactElement<BlockProps>[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment) blocks.push(...collectBlocks((child.props as { children?: ReactNode }).children));
    else if (child.type === Block) blocks.push(child as ReactElement<BlockProps>);
    else if (isDev())
      console.warn("live-ui-editor: every child of <EditablePage> should be a <Block>. Other children aren't shown.");
  });
  return blocks;
}

export type EditablePageProps = {
  /** Names this page's saved layout, e.g. `home` or `shop.product`. Never change it once released. */
  pageKey: string;
  className?: string;
  style?: CSSProperties;
  /** Space between sections. Default 16px. */
  gap?: string;
  children: ReactNode;
};

/**
 * A page whose sections an editor can rearrange. With no saved layout it
 * renders the blocks in code order, each at its code width.
 */
export function EditablePage({ pageKey, className, style, gap, children }: EditablePageProps) {
  const store = useEditorStore();
  const state = useEditorState();
  const blocks = collectBlocks(children);
  const byId = new Map(blocks.map((block) => [block.props.id, block]));
  const codeIds = blocks.map((block) => block.props.id);
  if (isDev()) {
    for (const id of codeIds) if (!isBlockId(id)) console.warn(`live-ui-editor: block id "${id}" should be lowercase words joined by hyphens.`);
    if (new Set(codeIds).size !== codeIds.length) console.warn(`live-ui-editor: page "${pageKey}" has two blocks with the same id.`);
  }
  const signature = codeIds.join("|");
  const definition = useMemo(
    () => ({
      blockIds: codeIds,
      names: Object.fromEntries(blocks.map((block) => [block.props.id, block.props.name ?? block.props.id])),
      widths: Object.fromEntries(blocks.map((block) => [block.props.id, block.props.width ?? GRID_COLUMNS])),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signature, blocks.map((block) => `${block.props.name}:${block.props.width}`).join("|")],
  );
  store?.registerPage(pageKey, definition);

  const layout = store?.layoutFor(pageKey);
  const order = resolveOrder(codeIds, layout?.order);
  const editing = Boolean(state?.editing && !state.previewing);

  return (
    <div className={["lue-page", className].filter(Boolean).join(" ")} style={{ ...style, ...(gap ? { "--lue-gap": gap } : {}) } as CSSProperties}>
      {order.map((id) => {
        const block = byId.get(id)!;
        const settings = layout?.blocks[id] ?? {};
        if (settings.hidden && !editing) return null;
        const width = settings.width ?? block.props.width ?? GRID_COLUMNS;
        const selected = editing && state?.selected?.pageKey === pageKey && state.selected.blockId === id;
        const vars: Record<string, string | number> = { "--lue-span": Math.min(GRID_COLUMNS, Math.max(1, width)) };
        if (settings.style?.text) vars["--lue-block-text"] = settings.style.text;
        if (settings.style?.background) vars["--lue-block-background"] = settings.style.background;
        const classes = [
          "lue-block",
          block.props.className,
          settings.style?.text && "lue-block-has-text",
          settings.style?.background && "lue-block-has-background",
          editing && "lue-block-editing",
          settings.hidden && "lue-block-hidden",
          selected && "lue-block-selected",
        ]
          .filter(Boolean)
          .join(" ");
        return (
          <div
            key={id}
            className={classes}
            style={vars as CSSProperties}
            {...(editing ? { "data-live-block": id, "data-live-page": pageKey } : {})}
          >
            {editing && settings.hidden && (
              <span className="lue-hidden-badge" data-live-edit-chrome="">
                Hidden from visitors
              </span>
            )}
            {block.props.children}
            {selected && store && <BlockToolbar store={store} pageKey={pageKey} blockId={id} />}
          </div>
        );
      })}
    </div>
  );
}
