import React, { useEffect } from 'react';
import { X, Keyboard } from 'lucide-react';

const SHORTCUT_GROUPS = [
  {
    title: 'Navigation',
    items: [
      { keys: ['⌘', 'K'], desc: 'Search everything' },
      { keys: ['Esc'], desc: 'Close a panel or dialog' },
    ],
  },
  {
    title: 'Writing',
    items: [
      { keys: ['/'], desc: 'Open the block type menu' },
      { keys: ['@'], desc: 'Link to another page' },
      { keys: ['Enter'], desc: 'New block' },
      { keys: ['Shift', 'Enter'], desc: 'New line within a block' },
      { keys: ['Backspace'], desc: 'Delete an empty block (merges with the one above)' },
      { keys: ['|', '-', '-', '-', '|'], desc: 'Type a separator row to create a table' },
    ],
  },
  {
    title: 'Formatting (select text first)',
    items: [
      { keys: ['⌘', 'B'], desc: 'Bold' },
      { keys: ['⌘', 'I'], desc: 'Italic' },
      { keys: ['⌘', 'U'], desc: 'Underline' },
    ],
  },
  {
    title: 'Blocks & layout',
    items: [
      { keys: ['Drag', '⠿'], desc: 'Reorder a block, or drop on the right edge of another block to create a column layout' },
    ],
  },
];

const Key = ({ children }) => (
  <kbd className="min-w-[22px] text-center px-1.5 py-0.5 text-[11px] font-medium rounded bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300">
    {children}
  </kbd>
);

const KeyboardShortcutsModal = ({ onClose }) => {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-md mx-4 max-h-[80vh] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}>

        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <div className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
            <Keyboard size={15} />
            <span className="font-medium text-sm">Keyboard shortcuts</span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <X size={15} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
          {SHORTCUT_GROUPS.map(group => (
            <div key={group.title}>
              <p className="text-[10px] font-medium uppercase tracking-wide text-gray-400 mb-1.5">{group.title}</p>
              <div className="space-y-1.5">
                {group.items.map((item, i) => (
                  <div key={i} className="flex items-center justify-between gap-4">
                    <span className="text-sm text-gray-600 dark:text-gray-300">{item.desc}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, j) => <Key key={j}>{k}</Key>)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default KeyboardShortcutsModal;
