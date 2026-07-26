import React, { useState, useEffect } from 'react';
import RichTextEditor from './RichTextEditor';

// Each numbered block is self-contained and always shows 1.
// Groups of consecutive numbered blocks are handled visually by CSS counter
const NumberedBlock = ({ block, onUpdate, onDelete, onAddAfter, canEdit, onSlashCommand, autoFocus }) => {
  const content = typeof block.content === 'string' ? block.content : (block.content?.text ?? '');
  return (
    <div className="flex items-start gap-2 py-0.5 notion-numbered-item">
      <span className="shrink-0 text-gray-400 dark:text-gray-500 text-sm mt-0.5 min-w-[1.5rem] text-right select-none notion-numbered-counter" />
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
export default NumberedBlock;
