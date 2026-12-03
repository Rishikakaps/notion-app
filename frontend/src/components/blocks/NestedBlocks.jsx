import React, { useState } from "react";
import BlockRenderer from "./BlockRenderer";
import BlockTypePicker from "./BlockTypePicker";
import { buildContentForType, colorClasses } from "../../utils/blockContent";
import { plainText } from "./editorUtils";

export default function NestedBlocks({
  blocks = [],
  onChange,
  canEdit,
  pageId,
  publicContext,
  depth = 0,
}) {
  const [picker, setPicker] = useState(false);
  const [focused, setFocused] = useState(null);
  if (depth > 12)
    return (
      <p className="text-sm text-red-600">Maximum nesting depth reached.</p>
    );
  const add = (type, after = blocks.length - 1, split) => {
    if (!canEdit) return;
    const id = crypto.randomUUID();
    const next = [...blocks];
    if (split && next[after])
      next[after] = {
        ...next[after],
        content:
          typeof next[after].content === "object"
            ? { ...next[after].content, text: split.before }
            : split.before,
      };
    next.splice(after + 1, 0, {
      id,
      type,
      content: buildContentForType(type, split?.after || ""),
    });
    onChange(next);
    setFocused(id);
    setPicker(false);
  };
  const update = (id, content) =>
    canEdit &&
    onChange(blocks.map((b) => (b.id === id ? { ...b, content } : b)));
  const remove = (id) => canEdit && onChange(blocks.filter((b) => b.id !== id));
  const reorder = (i, delta) => {
    if (!canEdit || !blocks[i + delta]) return;
    const next = [...blocks];
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    onChange(next);
  };
  return (
    <div className="space-y-1">
      {blocks.map((b, i) => (
        <div
          key={b.id}
          id={`block-${b.id}`}
          className={`group/nested relative scroll-mt-24 ${colorClasses(b.color)}`}
        >
          {canEdit && (
            <div className="mb-1 flex gap-2 text-xs text-gray-400 opacity-0 group-focus-within/nested:opacity-100 group-hover/nested:opacity-100">
              <button
                aria-label="Move nested block up"
                onClick={() => reorder(i, -1)}
                disabled={i === 0}
              >
                ↑
              </button>
              <button
                aria-label="Move nested block down"
                onClick={() => reorder(i, 1)}
                disabled={i === blocks.length - 1}
              >
                ↓
              </button>
              <button onClick={() => remove(b.id)}>Delete block</button>
            </div>
          )}
          <BlockRenderer
            block={b}
            index={i}
            canEdit={canEdit}
            pageId={pageId}
            publicContext={publicContext}
            depth={depth + 1}
            autoFocus={focused === b.id}
            onUpdate={(c) => update(b.id, c)}
            onDelete={() => remove(b.id)}
            onAddAfter={(split) => {
              if (
                split &&
                !plainText(split.before) &&
                !plainText(split.after) &&
                ["bullet", "numbered", "checklist"].includes(b.type)
              ) {
                onChange(
                  blocks.map((x) =>
                    x.id === b.id ? { ...x, type: "text", content: "" } : x,
                  ),
                );
                return;
              }
              add(
                ["bullet", "numbered", "checklist"].includes(b.type)
                  ? b.type
                  : "text",
                i,
                split,
              );
            }}
            onSlashCommand={(type) => {
              if (!canEdit) return;
              if (plainText(b.content).trim()) add(type, i);
              else
                onChange(
                  blocks.map((x) =>
                    x.id === b.id
                      ? { ...x, type, content: buildContentForType(type, "") }
                      : x,
                  ),
                );
            }}
            onTableTrigger={(count) => {
              if (!canEdit) return;
              const cells = Array.from(
                { length: Math.max(2, Math.min(10, count)) },
                () => "",
              );
              onChange(
                blocks.map((x) =>
                  x.id === b.id
                    ? {
                        ...x,
                        type: "table",
                        content: {
                          hasHeader: true,
                          headerRow: {
                            id: crypto.randomUUID(),
                            cells: cells.map((_, i) => `Column ${i + 1}`),
                          },
                          rows: [{ id: crypto.randomUUID(), cells }],
                        },
                      }
                    : x,
                ),
              );
            }}
          />
        </div>
      ))}
      {canEdit && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setPicker((x) => !x)}
            className="py-1 text-xs text-gray-400"
          >
            + Add nested block
          </button>
          {picker && (
            <BlockTypePicker
              onCreate={(type) => add(type)}
              onClose={() => setPicker(false)}
            />
          )}
        </div>
      )}
    </div>
  );
}
