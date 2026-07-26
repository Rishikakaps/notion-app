import React, { useState, useEffect, useRef } from 'react';
import { Plus, X, Search, Link2 } from 'lucide-react';
import api from '../../utils/api';

// ─── Relation cell — shows linked rows as chips, click + to search & link more ──
export const RelationCell = ({ value, property, onChange, compact = false }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState(null); // null = not loaded yet
  const wrapRef = useRef(null);
  const targetDatabaseId = property.config?.targetDatabaseId;
  const linkedIds = Array.isArray(value) ? value : [];

  useEffect(() => {
    if (!open || options !== null || !targetDatabaseId) return;
    api.get(`/databases/${targetDatabaseId}/rows`)
      .then(res => setOptions(res.data.data || []))
      .catch(() => setOptions([]));
  }, [open, targetDatabaseId]);

  // Also load once (not just when picker opens) so chips can show real titles
  useEffect(() => {
    if (options !== null || !targetDatabaseId || linkedIds.length === 0) return;
    api.get(`/databases/${targetDatabaseId}/rows`)
      .then(res => setOptions(res.data.data || []))
      .catch(() => setOptions([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetDatabaseId]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  const titleFor = (rowId) => options?.find(r => r.id === rowId)?.page_title || 'Untitled';

  const toggle = (rowId) => {
    const next = linkedIds.includes(rowId) ? linkedIds.filter(i => i !== rowId) : [...linkedIds, rowId];
    onChange(next);
  };

  if (!targetDatabaseId) {
    return <span className="text-xs text-gray-300 italic">No database linked</span>;
  }

  const filtered = (options || []).filter(r =>
    (r.page_title || 'Untitled').toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="relative" ref={wrapRef} onClick={e => e.stopPropagation()}>
      <div className="flex flex-wrap items-center gap-1">
        {linkedIds.slice(0, compact ? 2 : 5).map(rid => (
          <span key={rid}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-300 text-[11px] max-w-[100px] truncate">
            {titleFor(rid)}
          </span>
        ))}
        {linkedIds.length > (compact ? 2 : 5) && (
          <span className="text-[10px] text-gray-400">+{linkedIds.length - (compact ? 2 : 5)}</span>
        )}
        <button onClick={() => setOpen(o => !o)} title="Link a page"
          className="p-0.5 rounded text-gray-300 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20">
          <Plus size={12} />
        </button>
      </div>

      {open && (
        <div className="absolute z-30 top-full left-0 mt-1 w-56 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl overflow-hidden">
          <div className="flex items-center gap-1.5 px-2 py-1.5 border-b border-gray-100 dark:border-gray-800">
            <Search size={12} className="text-gray-400 shrink-0" />
            <input autoFocus value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search rows..."
              className="flex-1 text-xs bg-transparent outline-none text-gray-700 dark:text-gray-300 placeholder-gray-400" />
          </div>
          <div className="max-h-48 overflow-y-auto py-1">
            {options === null ? (
              <p className="text-xs text-gray-400 text-center py-3">Loading...</p>
            ) : filtered.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-3">No rows found</p>
            ) : filtered.map(r => (
              <button key={r.id} onClick={() => toggle(r.id)}
                className={`w-full flex items-center justify-between px-2 py-1.5 text-xs text-left hover:bg-gray-50 dark:hover:bg-gray-800 ${linkedIds.includes(r.id) ? 'text-blue-500' : 'text-gray-700 dark:text-gray-300'}`}>
                <span className="truncate">{r.page_title || 'Untitled'}</span>
                {linkedIds.includes(r.id) && <X size={11} className="shrink-0 ml-1" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ─── Rollup cell — read-only, computed server-side, formatted per aggregation ──
export const RollupCell = ({ value, property }) => {
  const agg = property.config?.aggregation;

  if (agg === 'values') {
    const vals = Array.isArray(value) ? value : [];
    if (vals.length === 0) return <span className="text-xs text-gray-300">—</span>;
    return (
      <span className="text-xs text-gray-600 dark:text-gray-400 flex items-center gap-1 flex-wrap">
        <Link2 size={10} className="text-gray-300 shrink-0" />
        {vals.slice(0, 3).map(String).join(', ')}
        {vals.length > 3 && <span className="text-gray-400">+{vals.length - 3}</span>}
      </span>
    );
  }

  if (value === null || value === undefined) return <span className="text-xs text-gray-300">—</span>;

  if (agg === 'average') {
    const n = Number(value);
    return <span className="text-xs text-gray-600 dark:text-gray-400">{Number.isFinite(n) ? n.toFixed(2) : '—'}</span>;
  }

  return <span className="text-xs text-gray-600 dark:text-gray-400">{String(value)}</span>;
};
