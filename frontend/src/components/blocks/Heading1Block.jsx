import React from "react";
import RichTextEditor from "./RichTextEditor";

const Heading1Block = ({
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
      placeholder="Heading 1"
      onUpdate={onUpdate}
      onEnter={onAddAfter}
      onDelete={onDelete}
      canEdit={canEdit}
      onSlashCommand={onSlashCommand}
      autoFocus={autoFocus}
      editorClass="text-3xl font-bold mt-6 mb-1 text-gray-900 dark:text-gray-50 outline-none"
    />
  );
};
export default Heading1Block;
