import React, { useState, useEffect, useRef, useCallback } from 'react';
import { usePages } from '../../context/PageContext';
import { FileText, Database } from 'lucide-react';

const PageMention = ({ query, onSelect, onClose, position }) => {
  const { pages } = usePages();
  const [selected, setSelected] = useState(0);
  const ref = useRef(null);

  const filtered = pages
    .filter(p => (p.title || 'Untitled').toLowerCase().includes(query.toLowerCase()))
    .slice(0, 8);

  useEffect(() => { setSelected(0); }, [query]);

  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setSelected(s => Math.min(s + 1, filtered.length - 1)); }
      if (e.key === 'ArrowUp')   { e.preventDefault(); setSelected(s => Math.max(s - 1, 0)); }
      if (e.key === 'Enter')     { e.preventDefault(); if (filtered[selected]) onSelect(filtered[selected]); }
      if (e.key === 'Escape')    { onClose(); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [filtered, selected, onSelect, onClose]);

  if (filtered.length === 0) return (
    <div style={{ position: 'fixed', top: position.top, left: position.left, zIndex: 1000 }}
      className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 shadow-xl p-3 text-xs text-gray-400">
      No pages found
    </div>
  );

  return (
    <div
      ref={ref}
      style={{ position: 'fixed', top: position.top, left: position.left, zIndex: 1000 }}
      className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 shadow-xl overflow-hidden w-64"
    >
      <div className="px-3 py-2 text-xs text-gray-400 border-b border-gray-100 dark:border-gray-800">
        Link to page
      </div>
      {filtered.map((page, i) => {
        const Icon = page.type === 'database' ? Database : FileText;
        return (
          <button
            key={page.id}
            onClick={() => onSelect(page)}
            className={`w-full flex items-center gap-2 px-3 py-2 text-sm text-left transition-colors
              ${i === selected ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600' : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'}`}
          >
            <span>{page.icon || (page.type === 'database' ? '🗄️' : '📄')}</span>
            <span className="flex-1 truncate">{page.title || 'Untitled'}</span>
            <Icon size={11} className="shrink-0 text-gray-400" />
          </button>
        );
      })}
    </div>
  );
};

export default PageMention;
