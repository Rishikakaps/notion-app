import React from 'react';
import { Plus } from 'lucide-react';

// Shared board view — used by the full DatabaseView page and InlineDatabaseBlock alike.
const BoardView = ({ rows, properties, onRowClick, onNewRow, compact = false }) => {
  const selectProp = properties.find(p => p.type === 'select');
  if (!selectProp) return <div className="text-gray-400 text-sm p-4">Add a Select property to use Board view.</div>;
  const opts = ['', ...(selectProp.config?.options || [])];
  const nameProp = properties[0];

  return (
    <div className={`flex gap-4 overflow-x-auto ${compact ? 'pb-2' : 'pb-4'}`}>
      {opts.map(opt => {
        const colRows = rows.filter(r => (r.cells?.[selectProp.id] || '') === opt);
        return (
          <div key={opt || '__none__'} className={`shrink-0 bg-gray-50 dark:bg-gray-900 rounded-lg p-3 ${compact ? 'min-w-[160px]' : 'min-w-[220px]'}`}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">
                {opt || 'No status'}
              </span>
              <span className="text-xs text-gray-400">{colRows.length}</span>
            </div>
            {(compact ? colRows.slice(0, 4) : colRows).map(row => (
              <div key={row.id} onClick={() => onRowClick(row.id)}
                className="bg-white dark:bg-gray-800 rounded p-2.5 mb-2 shadow-sm cursor-pointer hover:shadow-md transition-shadow text-sm text-gray-800 dark:text-gray-200">
                {row.cells?.[nameProp?.id] || 'Untitled'}
              </div>
            ))}
            {compact && colRows.length > 4 && (
              <p className="text-[10px] text-gray-400 px-1">+ {colRows.length - 4} more</p>
            )}
            {!compact && onNewRow && (
              <button onClick={onNewRow}
                className="w-full text-xs text-gray-400 hover:text-blue-500 py-1 flex items-center gap-1 justify-center transition-colors">
                <Plus size={11} /> Add
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default BoardView;
