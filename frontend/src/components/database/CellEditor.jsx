import React, { useState, useEffect } from 'react';
import { toCheckboxBool } from '../../utils/checkboxValue';
import { RelationCell, RollupCell } from './RelationCell';

// Shared cell editor used by Table view (full and inline), reused across DatabaseView and InlineDatabaseBlock.
const CellEditor = ({ value, property, onChange, isName, onEditOptions, compact = false }) => {
  const [editing, setEditing] = useState(false);
  const [local, setLocal] = useState(value);
  useEffect(() => { setLocal(value); }, [value]);
  const commit = () => { setEditing(false); if (local !== value) onChange(local); };

  if (property.type === 'relation') {
    return <RelationCell value={value} property={property} onChange={onChange} compact={compact} />;
  }
  if (property.type === 'rollup') {
    // Rollups are computed server-side on every read — never directly editable.
    return <RollupCell value={value} property={property} />;
  }

  if (property.type === 'checkbox') {
    return <input type="checkbox" checked={toCheckboxBool(value)} onChange={e => onChange(e.target.checked)}
      className="rounded border-gray-300 text-blue-500 cursor-pointer" />;
  }
  if (property.type === 'select') {
    const opts = property.config?.options || [];
    return (
      <select value={value || ''} onChange={e => onChange(e.target.value)}
        className={`text-xs bg-transparent border-0 outline-none text-gray-700 dark:text-gray-300 cursor-pointer ${compact ? 'max-w-[100px]' : 'max-w-[120px]'}`}>
        <option value="">—</option>
        {opts.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  return editing ? (
    <input autoFocus value={local}
      type={property.type === 'number' ? 'number' : property.type === 'date' ? 'date' : 'text'}
      onChange={e => setLocal(e.target.value)}
      onBlur={commit} onKeyDown={e => e.key === 'Enter' && commit()}
      className="w-full bg-transparent outline-none border-b border-blue-400 text-sm text-gray-800 dark:text-gray-200" />
  ) : (
    <span onClick={() => setEditing(true)}
      className={`cursor-text min-w-[40px] inline-block text-gray-800 dark:text-gray-200 text-sm ${isName ? 'font-medium' : ''} ${!value ? 'text-gray-300' : ''}`}>
      {value ? String(value) : (isName ? 'Untitled' : '—')}
    </span>
  );
};

export default CellEditor;
