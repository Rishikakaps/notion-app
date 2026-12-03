import React from "react";
import RichTextEditor from "./RichTextEditor";

const Heading2Block = ({
  block,
  onUpdate,
  onDelete,
  onAddAfter,
  canEdit,
  autoFocus,
  onSlashCommand,
}) => {
  const content =
    typeof block.content === "string"
      ? block.content
      : (block.content?.text ?? "");
  return (
    <RichTextEditor
      content={content}
      placeholder="Heading 2"
      onUpdate={onUpdate}
      onEnter={onAddAfter}
      onDelete={onDelete}
      canEdit={canEdit}
      onSlashCommand={onSlashCommand}
      autoFocus={autoFocus}
      editorClass="text-2xl font-semibold mt-5 mb-1 text-gray-900 dark:text-gray-50 outline-none"
    />
  );
};
export default Heading2Block;
