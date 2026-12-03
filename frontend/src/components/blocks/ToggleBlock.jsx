import React, { useEffect, useState } from "react";
import RichTextEditor from "./RichTextEditor";
import NestedBlocks from "./NestedBlocks";

export default function ToggleBlock({
  block,
  onUpdate,
  onDelete,
  onAddAfter,
  canEdit,
  autoFocus,
  pageId,
  publicContext,
  depth,
  onSlashCommand,
}) {
  const content =
    block.content && typeof block.content === "object"
      ? block.content
      : { text: block.content || "", open: true, children: [] };
  const [open, setOpen] = useState(content.open !== false);
  useEffect(() => setOpen(content.open !== false), [content.open]);
  return (
    <div className="py-1">
      <div className="flex items-start gap-2">
        <button
          aria-label={open ? "Collapse toggle" : "Expand toggle"}
          aria-expanded={open}
          type="button"
          onClick={() => {
            setOpen(!open);
            if (canEdit) onUpdate({ ...content, open: !open });
          }}
          className="mt-1 text-gray-500"
        >
          {open ? "▾" : "▸"}
        </button>
        <RichTextEditor
          content={content.text || ""}
          onSlashCommand={onSlashCommand}
          onUpdate={(text) => onUpdate({ ...content, text })}
          onEnter={onAddAfter}
          onDelete={onDelete}
          canEdit={canEdit}
          autoFocus={autoFocus}
          className="flex-1 min-w-0"
          placeholder="Toggle heading…"
        />
      </div>
      {open && (
        <div className="ml-6 mt-2 border-l border-gray-200 pl-3 dark:border-gray-700">
          <NestedBlocks
            blocks={content.children || []}
            onChange={(children) => onUpdate({ ...content, children })}
            canEdit={canEdit}
            pageId={pageId}
            publicContext={publicContext}
            depth={depth}
          />
        </div>
      )}
    </div>
  );
}
