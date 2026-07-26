import React, { useState, useRef } from 'react';
import { Plus, Settings2, X, Check } from 'lucide-react';
import api from '../../utils/api';
import CellEditor from './CellEditor';

// Shared table view — used by the full DatabaseView page and InlineDatabaseBlock alike.
// `compact` trims it down for embedded use (fewer columns shown, smaller add-row affordance).
const TableView = ({ rows, properties, onCellChange, onRowClick, onNewRow, onEditOptions, setProperties, dbId, compact = false, allowAddProperty = true }) => {
  const [addingProp, setAddingProp] = useState(false);
  const [newPropName, setNewPropName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const submittedRef = useRef(false); // guards against double-submit from Enter + blur firing together

  const resetAddProp = () => {
    setAddingProp(false);
    setNewPropName('');
    setError(null);
    submittedRef.current = false;
  };

  const handleAddProp = async () => {
    if (submittedRef.current) return; // already submitting/submitted this round
    const name = newPropName.trim();
    if (!name) { resetAddProp(); return; }

    submittedRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const res = await api.post(`/databases/${dbId}/properties`, { name, type: 'text', config: {} });
      setProperties?.(prev => [...prev, res.data.data]);
      resetAddProp();
    } catch (e) {
      setError(e.response?.data?.error || 'Could not add property');
      submittedRef.current = false; // allow retry
    } finally {
      setSaving(false);
    }
  };

  const visibleProps = compact ? properties.slice(0, 5) : properties;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="border-b border-gray-200 dark:border-gray-700">
            {visibleProps.map(prop => (
              <th key={prop.id} className="text-left px-3 py-2 font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap group">
                <div className="flex items-center gap-1">
                  <span>{prop.name}</span>
                  {prop.type === 'select' && onEditOptions && (
                    <button onClick={() => onEditOptions(prop)}
                      className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-blue-400 transition-opacity">
                      <Settings2 size={10} />
                    </button>
                  )}
                </div>
              </th>
            ))}
            {allowAddProperty && !compact && (
              <th className="px-3 py-2 align-top">
                {addingProp ? (
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-1">
                      <input
                        autoFocus
                        value={newPropName}
                        onChange={e => setNewPropName(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') { e.preventDefault(); handleAddProp(); }
                          if (e.key === 'Escape') resetAddProp();
                        }}
                        placeholder="Property name"
                        disabled={saving}
                        className="text-xs border border-blue-400 rounded px-1.5 py-1 outline-none w-32 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 disabled:opacity-50"
                      />
                      <button onClick={handleAddProp} disabled={saving || !newPropName.trim()}
                        title="Add property"
                        className="p-1 rounded text-green-600 hover:bg-green-50 dark:hover:bg-green-900/30 disabled:opacity-30 disabled:cursor-not-allowed shrink-0">
                        {saving ? (
                          <div className="w-3 h-3 border-2 border-green-400 border-t-transparent rounded-full animate-spin" />
                        ) : <Check size={13} />}
                      </button>
                      <button onClick={resetAddProp} disabled={saving} title="Cancel"
                        className="p-1 rounded text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 shrink-0">
                        <X size={13} />
                      </button>
                    </div>
                    {error && (
                      <span className="text-[10px] text-red-500 normal-case font-normal whitespace-nowrap">{error}</span>
                    )}
                  </div>
                ) : (
                  <button onClick={() => setAddingProp(true)} title="Add property"
                    className="flex items-center gap-1 text-gray-400 hover:text-blue-500 transition-colors text-xs font-normal whitespace-nowrap">
                    <Plus size={13} /> Add property
                  </button>
                )}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {(compact ? rows.slice(0, 10) : rows).map(row => (
            <tr key={row.id} className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-900 group">
              {visibleProps.map((prop, i) => (
                <td key={prop.id} className="px-3 py-1.5" onClick={() => i === 0 && onRowClick(row.id)}>
                  <CellEditor
                    value={row.cells?.[prop.id] ?? ''}
                    property={prop}
                    onChange={(val) => onCellChange(row.id, prop.id, val)}
                    isName={i === 0}
                    onEditOptions={() => onEditOptions?.(prop)}
                    compact={compact}
                  />
                </td>
              ))}
              {!compact && <td />}
            </tr>
          ))}
          {!compact && (
            <tr>
              <td colSpan={properties.length + 1} className="px-3 py-2">
                <button onClick={onNewRow}
                  className="text-xs text-gray-400 hover:text-blue-500 transition-colors flex items-center gap-1">
                  <Plus size={12} /> New row
                </button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {rows.length === 0 && (
        <p className="text-xs text-gray-400 text-center py-4">No rows yet.</p>
      )}
      {compact && rows.length > 10 && (
        <button onClick={() => onRowClick?.(null, true)}
          className="w-full text-xs text-blue-500 hover:text-blue-600 py-2 border-t border-gray-50 dark:border-gray-800">
          View all {rows.length} rows →
        </button>
      )}
    </div>
  );
};

export default TableView;
