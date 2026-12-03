import React, { useState, useEffect } from "react";
import RichTextEditor from "./RichTextEditor";

const ChecklistBlock = ({
  block,
  onUpdate,
  onDelete,
  onAddAfter,
  canEdit,
  autoFocus,
  onSlashCommand,
}) => {
  const init =
    typeof block.content === "object" && block.content !== null
      ? block.content
      : { text: block.content ?? "", checked: false };
  const [checked, setChecked] = useState(!!init.checked);

  useEffect(() => {
    const c =
      typeof block.content === "object" && block.content !== null
        ? block.content
        : { text: block.content ?? "", checked: false };
    setChecked(!!c.checked);
  }, [block.content]);

  const toggle = () => {
    const next = !checked;
    setChecked(next);
    const text =
      typeof block.content === "object" ? block.content.text : block.content;
    onUpdate({ text: text ?? "", checked: next });
  };

  const text = typeof init.text === "string" ? init.text : "";

  return (
    <div className="flex items-start gap-2 py-0.5">
      <input
        type="checkbox"
        checked={checked}
        onChange={toggle}
        disabled={!canEdit}
        className="mt-1.5 rounded border-gray-300 text-blue-500 shrink-0 cursor-pointer"
      />
      <RichTextEditor
        content={text}
        placeholder="To-do..."
        onUpdate={(html) => onUpdate({ text: html, checked })}
        onEnter={onAddAfter}
        onDelete={onDelete}
        canEdit={canEdit}
        onSlashCommand={onSlashCommand}
        autoFocus={autoFocus}
        className="flex-1 min-w-0"
        editorClass={`outline-none ${checked ? "line-through text-gray-400" : "text-gray-700 dark:text-gray-300"}`}
      />
    </div>
  );
};
export default ChecklistBlock;
