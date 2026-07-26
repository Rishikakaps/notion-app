import React from 'react';
import RichTextEditor from './RichTextEditor';

const TextBlock = ({ block, onUpdate, onDelete, onAddAfter, canEdit, onSlashCommand, onTableTrigger, autoFocus }) => {
  const content = typeof block.content === 'string' ? block.content : (block.content?.text ?? '');
  return (
    <RichTextEditor
      content={content}
      placeholder="Type / for commands, @ to link a page, or | --- | for a table..."
      onUpdate={onUpdate}
      onEnter={onAddAfter}
      onDelete={onDelete}
      onSlashCommand={onSlashCommand}
      onTableTrigger={onTableTrigger}
      canEdit={canEdit}
      autoFocus={autoFocus}
      editorClass="text-gray-700 dark:text-gray-300 leading-relaxed outline-none min-h-[1.5rem] py-0.5"
    />
  );
};
export default TextBlock;
