import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Trash2 } from 'lucide-react';

// Default 3x3 table when first created
const defaultTable = () => ({
  rows: [
    { id: crypto.randomUUID(), cells: ['', '', ''] },
    { id: crypto.randomUUID(), cells: ['', '', ''] },
  ],
  headerRow: { id: crypto.randomUUID(), cells: ['Column 1', 'Column 2', 'Column 3'] },
  hasHeader: true,
});

// Editable cell — plain contentEditable span for simplicity and speed
const Cell = ({ value, onChange, canEdit, isHeader }) => {
  const [local, setLocal] = useState(value || '');
  useEffect(() => { setLocal(value || ''); }, [value]);

  if (!canEdit) {
    return (
      <div className={`px-2 py-1.5 text-sm ${isHeader ? 'font-medium text-gray-800 dark:text-gray-100' : 'text-gray-700 dark:text-gray-300'}`}>
        {value || ''}
      </div>
    );
  }

  return (
    <input
      value={local}
      onChange={e => setLocal(e.target.value)}
      onBlur={() => { if (local !== value) onChange(local); }}
      onKeyDown={e => { if (e.key === 'Enter') { e.target.blur(); } }}
      placeholder={isHeader ? 'Column' : ''}
      className={`w-full px-2 py-1.5 text-sm bg-transparent outline-none focus:bg-blue-50 dark:focus:bg-blue-900/20 transition-colors
        ${isHeader ? 'font-medium text-gray-800 dark:text-gray-100 placeholder-gray-300' : 'text-gray-700 dark:text-gray-300'}`}
    />
  );
};

const TableBlock = ({ block, onUpdate, onDelete, canEdit }) => {
  const content = (block.content && typeof block.content === 'object' && Array.isArray(block.content.rows))
    ? block.content : defaultTable();

  const colCount = content.headerRow?.cells?.length || content.rows[0]?.cells?.length || 3;

  const updateHeaderCell = (colIndex, value) => {
    const headerRow = { ...content.headerRow };
    headerRow.cells = [...headerRow.cells];
    headerRow.cells[colIndex] = value;
    onUpdate({ ...content, headerRow });
  };

  const updateCell = (rowIndex, colIndex, value) => {
    const rows = content.rows.map((r, i) => {
      if (i !== rowIndex) return r;
      const cells = [...r.cells];
      cells[colIndex] = value;
      return { ...r, cells };
    });
    onUpdate({ ...content, rows });
  };

  const addRow = () => {
    const newRow = { id: crypto.randomUUID(), cells: Array(colCount).fill('') };
    onUpdate({ ...content, rows: [...content.rows, newRow] });
  };

  const deleteRow = (rowIndex) => {
    if (content.rows.length <= 1) return;
    onUpdate({ ...content, rows: content.rows.filter((_, i) => i !== rowIndex) });
  };

  const addColumn = () => {
    const headerRow = content.hasHeader
      ? { ...content.headerRow, cells: [...content.headerRow.cells, `Column ${colCount + 1}`] }
      : content.headerRow;
    const rows = content.rows.map(r => ({ ...r, cells: [...r.cells, ''] }));
    onUpdate({ ...content, headerRow, rows });
  };

  const deleteColumn = (colIndex) => {
    if (colCount <= 1) return;
    const headerRow = content.hasHeader
      ? { ...content.headerRow, cells: content.headerRow.cells.filter((_, i) => i !== colIndex) }
      : content.headerRow;
    const rows = content.rows.map(r => ({ ...r, cells: r.cells.filter((_, i) => i !== colIndex) }));
    onUpdate({ ...content, headerRow, rows });
  };

  const toggleHeader = () => {
    onUpdate({ ...content, hasHeader: !content.hasHeader });
  };

  return (
    <div className="my-2 group/table relative">
      <div className="overflow-x-auto border border-gray-200 dark:border-gray-700 rounded-lg">
        <table className="w-full border-collapse">
          {content.hasHeader && (
            <thead>
              <tr className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                {content.headerRow.cells.map((cell, colIndex) => (
                  <th key={colIndex} className="relative border-r border-gray-200 dark:border-gray-700 last:border-r-0 group/col p-0 min-w-[100px]">
                    <Cell value={cell} onChange={(v) => updateHeaderCell(colIndex, v)} canEdit={canEdit} isHeader />
                    {canEdit && colCount > 1 && (
                      <button onClick={() => deleteColumn(colIndex)}
                        className="absolute top-0 right-0 opacity-0 group-hover/col:opacity-100 p-0.5 text-gray-300 hover:text-red-400 transition-opacity">
                        <Trash2 size={9} />
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {content.rows.map((row, rowIndex) => (
              <tr key={row.id} className="group/row border-b border-gray-100 dark:border-gray-800 last:border-b-0 hover:bg-gray-50 dark:hover:bg-gray-900/50">
                {row.cells.map((cell, colIndex) => (
                  <td key={colIndex} className="border-r border-gray-100 dark:border-gray-800 last:border-r-0 p-0 min-w-[100px]">
                    <Cell value={cell} onChange={(v) => updateCell(rowIndex, colIndex, v)} canEdit={canEdit} />
                  </td>
                ))}
                {canEdit && (
                  <td className="w-6 p-0 relative">
                    {content.rows.length > 1 && (
                      <button onClick={() => deleteRow(rowIndex)}
                        className="opacity-0 group-hover/row:opacity-100 p-1 text-gray-300 hover:text-red-400 transition-opacity">
                        <Trash2 size={10} />
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {canEdit && (
        <div className="flex items-center gap-3 mt-1.5">
          <button onClick={addRow} className="flex items-center gap-1 text-xs text-gray-400 hover:text-blue-500 transition-colors">
            <Plus size={11} /> Row
          </button>
          <button onClick={addColumn} className="flex items-center gap-1 text-xs text-gray-400 hover:text-blue-500 transition-colors">
            <Plus size={11} /> Column
          </button>
          <button onClick={toggleHeader} className="text-xs text-gray-400 hover:text-blue-500 transition-colors">
            {content.hasHeader ? 'Hide header' : 'Show header'}
          </button>
          <button onClick={onDelete} className="ml-auto text-xs text-gray-300 hover:text-red-400 transition-colors opacity-0 group-hover/table:opacity-100">
            Delete table
          </button>
        </div>
      )}
    </div>
  );
};

export default TableBlock;
