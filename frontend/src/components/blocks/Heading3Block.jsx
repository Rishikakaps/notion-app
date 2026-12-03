import React from "react";
import RichTextEditor from "./RichTextEditor";

const Heading3Block = ({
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
      placeholder="Heading 3"
      onUpdate={onUpdate}
      onEnter={onAddAfter}
      onDelete={onDelete}
      canEdit={canEdit}
      onSlashCommand={onSlashCommand}
      autoFocus={autoFocus}
      editorClass="text-xl font-semibold mt-4 mb-0.5 text-gray-900 dark:text-gray-50 outline-none"
    />
  );
};
export default Heading3Block;
