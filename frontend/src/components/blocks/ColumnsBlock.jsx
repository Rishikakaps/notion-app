import React, { useEffect, useMemo, useRef } from "react";
import NestedBlocks from "./NestedBlocks";
import { buildContentForType } from "../../utils/blockContent";

export default function ColumnsBlock({
  block,
  onUpdate,
  canEdit,
  pageId,
  publicContext,
  depth,
}) {
  const initial = useMemo(() => buildContentForType("columns", ""), [block.id]);
  const content = block.content?.columns?.length >= 2 ? block.content : initial;
  const container = useRef(null);
  const dragCleanup = useRef(null);
  useEffect(() => () => dragCleanup.current?.(), []);
  const save = (columns) => canEdit && onUpdate({ ...content, columns });
  const resize = (event, index) => {
    event.preventDefault();
    dragCleanup.current?.();
    const width = container.current?.getBoundingClientRect().width || 1;
    const start = event.clientX;
    const original = content.columns.map((c) => ({ ...c }));
    const total = original.reduce((s, c) => s + (c.width || 1), 0);
    let next = original;
    const move = (e) => {
      const delta = ((e.clientX - start) / width) * total;
      next = original.map((c) => ({ ...c }));
      const sum =
        (original[index].width || 1) + (original[index + 1].width || 1);
      const left = Math.max(
        sum * 0.15,
        Math.min(sum * 0.85, (original[index].width || 1) + delta),
      );
      next[index].width = left;
      next[index + 1].width = sum - left;
      if (container.current) {
        [
          ...container.current.querySelectorAll(":scope > [data-column]"),
        ].forEach((element, i) => {
          element.style.flex = next[i].width || 1;
        });
      }
    };
    const up = () => {
      dragCleanup.current?.();
      save(next);
    };
    dragCleanup.current = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      dragCleanup.current = null;
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up, { once: true });
  };
  return (
    <div className="my-2">
      <div ref={container} className="flex min-w-0 gap-2 max-sm:flex-col">
        {content.columns.map((column, i) => (
          <React.Fragment key={column.id}>
            <div
              data-column
              className="min-w-0 rounded border border-transparent p-2 hover:border-gray-100 dark:hover:border-gray-800"
              style={{ flex: column.width || 1 }}
            >
              {canEdit && content.columns.length > 2 && (
                <button
                  type="button"
                  onClick={() => {
                    // Retain every child by moving content into the previous column.
                    const next = content.columns
                      .filter((c) => c.id !== column.id)
                      .map((c) => ({ ...c, blocks: [...(c.blocks || [])] }));
                    const target = Math.max(0, i - 1);
                    next[target].blocks.push(...(column.blocks || []));
                    save(next);
                  }}
                  className="mb-2 text-xs text-gray-400"
                >
                  Merge column left
                </button>
              )}
              <NestedBlocks
                blocks={column.blocks || []}
                canEdit={canEdit}
                pageId={pageId}
                publicContext={publicContext}
                depth={depth}
                onChange={(blocks) =>
                  save(
                    content.columns.map((c) =>
                      c.id === column.id ? { ...c, blocks } : c,
                    ),
                  )
                }
              />
            </div>
            {canEdit && i < content.columns.length - 1 && (
              <button
                aria-label="Resize columns"
                type="button"
                onPointerDown={(e) => resize(e, i)}
                className="w-1 cursor-col-resize bg-gray-100 hover:bg-blue-300 dark:bg-gray-800 max-sm:hidden"
              />
            )}
          </React.Fragment>
        ))}
      </div>
      {canEdit && content.columns.length < 5 && (
        <button
          type="button"
          className="mt-1 text-xs text-gray-400"
          onClick={() =>
            save([
              ...content.columns,
              { id: crypto.randomUUID(), width: 1, blocks: [] },
            ])
          }
        >
          + Add column
        </button>
      )}
    </div>
  );
}
