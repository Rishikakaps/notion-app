import React, { useState, useEffect } from 'react';
import { ChevronRight, ChevronDown } from 'lucide-react';
import RichTextEditor from './RichTextEditor';

const ToggleBlock = ({ block, onUpdate, onDelete, onAddAfter, canEdit, autoFocus }) => {
  const init = typeof block.content === 'object' && block.content !== null
    ? block.content : { text: block.content ?? '', open: false };
  const [open, setOpen] = useState(!!init.open);

  useEffect(() => {
    const c = typeof block.content === 'object' && block.content !== null
      ? block.content : { text: block.content ?? '', open: false };
    setOpen(!!c.open);
  }, [block.content]);

  const text = typeof init.text === 'string' ? init.text : '';

  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    onUpdate({ text, open: next });
  };

  return (
    <div className="py-0.5">
      <div className="flex items-start gap-1">
        <button onClick={toggleOpen} className="mt-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 shrink-0 transition-colors">
          {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        </button>
        <RichTextEditor
          content={text}
          placeholder="Toggle..."
          onUpdate={(html) => onUpdate({ text: html, open })}
          onEnter={onAddAfter}
          onDelete={onDelete}
          canEdit={canEdit}
          autoFocus={autoFocus}
          className="flex-1 min-w-0"
          editorClass="font-medium text-gray-700 dark:text-gray-300 outline-none"
        />
      </div>
      {open && (
        <div className="ml-5 mt-1 pl-3 border-l-2 border-gray-200 dark:border-gray-700 text-sm text-gray-500 dark:text-gray-400 italic py-1">
          Toggle content — add child blocks coming soon
        </div>
      )}
    </div>
  );
};
export default ToggleBlock;
