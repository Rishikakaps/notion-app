import React, { useState } from 'react';
import { Filter, ArrowUpDown, Plus, X, ChevronDown } from 'lucide-react';

// ─── Filter Bar ───────────────────────────────────────────────────────────────
const FILTER_OPS = {
  text:     ['contains', 'does not contain', 'is', 'is not', 'is empty', 'is not empty'],
  number:   ['=', '≠', '>', '<', '≥', '≤', 'is empty', 'is not empty'],
  checkbox: ['is checked', 'is not checked'],
  select:   ['is', 'is not', 'is empty', 'is not empty'],
  date:     ['is', 'is before', 'is after', 'is empty', 'is not empty'],
  relation: ['is empty', 'is not empty'],
  rollup:   ['is empty', 'is not empty'],
  default:  ['contains', 'is', 'is empty', 'is not empty'],
};

const getOps = (type) => FILTER_OPS[type] || FILTER_OPS.default;
const noValue = (op) => ['is empty', 'is not empty', 'is checked', 'is not checked'].includes(op);

export const FilterBar = ({ properties, filters, setFilters }) => {
  const addFilter = () => {
    const prop = properties[0];
    if (!prop) return;
    setFilters(f => [...f, { id: Date.now(), propId: prop.id, op: getOps(prop.type)[0], value: '' }]);
  };

  const updateFilter = (id, changes) => setFilters(f => f.map(fi => fi.id === id ? { ...fi, ...changes } : fi));
  const removeFilter = (id) => setFilters(f => f.filter(fi => fi.id !== id));

  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-2 bg-orange-50 dark:bg-orange-900/10 border-b border-orange-100 dark:border-orange-900/30">
      <span className="flex items-center gap-1 text-xs font-medium text-orange-600 dark:text-orange-400 shrink-0">
        <Filter size={11} /> Filter
      </span>
      {filters.map(fi => {
        const prop = properties.find(p => p.id === fi.propId);
        const ops = getOps(prop?.type);
        return (
          <div key={fi.id} className="flex items-center gap-1 bg-white dark:bg-gray-800 border border-orange-200 dark:border-orange-800 rounded-lg px-2 py-1 text-xs">
            {/* Property selector */}
            <select value={fi.propId}
              onChange={e => {
                const p = properties.find(p => p.id === e.target.value);
                updateFilter(fi.id, { propId: e.target.value, op: getOps(p?.type)[0], value: '' });
              }}
              className="bg-transparent outline-none text-gray-700 dark:text-gray-300 font-medium cursor-pointer">
              {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>

            {/* Operator selector */}
            <select value={fi.op} onChange={e => updateFilter(fi.id, { op: e.target.value, value: '' })}
              className="bg-transparent outline-none text-gray-500 dark:text-gray-400 cursor-pointer">
              {ops.map(op => <option key={op} value={op}>{op}</option>)}
            </select>

            {/* Value input */}
            {!noValue(fi.op) && prop?.type !== 'checkbox' && (
              prop?.type === 'select' ? (
                <select value={fi.value} onChange={e => updateFilter(fi.id, { value: e.target.value })}
                  className="bg-transparent outline-none text-gray-700 dark:text-gray-300 cursor-pointer">
                  <option value="">Any</option>
                  {(prop?.config?.options || []).map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : (
                <input value={fi.value} onChange={e => updateFilter(fi.id, { value: e.target.value })}
                  placeholder="value"
                  className="bg-transparent outline-none text-gray-700 dark:text-gray-300 w-20 border-b border-gray-200 dark:border-gray-700" />
              )
            )}

            <button onClick={() => removeFilter(fi.id)} className="text-gray-300 hover:text-red-400 ml-1">
              <X size={11} />
            </button>
          </div>
        );
      })}
      <button onClick={addFilter}
        className="flex items-center gap-1 text-xs text-orange-500 hover:text-orange-700 dark:text-orange-400 dark:hover:text-orange-300">
        <Plus size={11} /> Add filter
      </button>
      {filters.length > 0 && (
        <button onClick={() => setFilters([])} className="text-xs text-gray-400 hover:text-red-400 ml-auto">
          Clear all
        </button>
      )}
    </div>
  );
};

// ─── Sort Bar ─────────────────────────────────────────────────────────────────
export const SortBar = ({ properties, sorts, setSorts }) => {
  const addSort = () => {
    const prop = properties[0];
    if (!prop) return;
    setSorts(s => [...s, { id: Date.now(), propId: prop.id, dir: 'asc' }]);
  };

  const updateSort = (id, changes) => setSorts(s => s.map(si => si.id === id ? { ...si, ...changes } : si));
  const removeSort = (id) => setSorts(s => s.filter(si => si.id !== id));

  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-2 bg-blue-50 dark:bg-blue-900/10 border-b border-blue-100 dark:border-blue-900/30">
      <span className="flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 shrink-0">
        <ArrowUpDown size={11} /> Sort
      </span>
      {sorts.map(si => {
        const prop = properties.find(p => p.id === si.propId);
        return (
          <div key={si.id} className="flex items-center gap-1 bg-white dark:bg-gray-800 border border-blue-200 dark:border-blue-800 rounded-lg px-2 py-1 text-xs">
            <select value={si.propId} onChange={e => updateSort(si.id, { propId: e.target.value })}
              className="bg-transparent outline-none text-gray-700 dark:text-gray-300 font-medium cursor-pointer">
              {properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select value={si.dir} onChange={e => updateSort(si.id, { dir: e.target.value })}
              className="bg-transparent outline-none text-gray-500 dark:text-gray-400 cursor-pointer">
              <option value="asc">↑ Ascending</option>
              <option value="desc">↓ Descending</option>
            </select>
            <button onClick={() => removeSort(si.id)} className="text-gray-300 hover:text-red-400 ml-1">
              <X size={11} />
            </button>
          </div>
        );
      })}
      <button onClick={addSort}
        className="flex items-center gap-1 text-xs text-blue-500 hover:text-blue-700 dark:text-blue-400">
        <Plus size={11} /> Add sort
      </button>
      {sorts.length > 0 && (
        <button onClick={() => setSorts([])} className="text-xs text-gray-400 hover:text-red-400 ml-auto">
          Clear all
        </button>
      )}
    </div>
  );
};
