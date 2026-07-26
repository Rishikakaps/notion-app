import React from 'react';
import RichTextEditor from './RichTextEditor';

const BulletBlock = ({ block, onUpdate, onDelete, onAddAfter, canEdit, onSlashCommand, autoFocus }) => {
  const content = typeof block.content === 'string' ? block.content : (block.content?.text ?? '');
  return (
    <div className="flex items-start gap-2 py-0.5">
      <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-gray-400 dark:bg-gray-500 shrink-0" />
      <RichTextEditor
        content={content}
        placeholder="List item..."
        onUpdate={onUpdate}
        onEnter={onAddAfter}
        onDelete={onDelete}
        onSlashCommand={onSlashCommand}
        canEdit={canEdit}
      autoFocus={autoFocus}
        className="flex-1 min-w-0"
        editorClass="text-gray-700 dark:text-gray-300 outline-none"
      />
    </div>
  );
};
export default BulletBlock;
