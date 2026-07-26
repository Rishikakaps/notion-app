import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Trash2, X, Settings2, Link2, Sigma } from 'lucide-react';
import api from '../../utils/api';
import { usePages } from '../../context/PageContext';

const PROP_TYPES = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'checkbox', label: 'Checkbox' },
  { value: 'select', label: 'Select' },
  { value: 'multi_select', label: 'Multi-select' },
  { value: 'date', label: 'Date' },
  { value: 'person', label: 'Person' },
  { value: 'url', label: 'URL' },
  { value: 'relation', label: 'Relation' },
  { value: 'rollup', label: 'Rollup' },
];

const AGGREGATIONS = [
  { value: 'count', label: 'Count' },
  { value: 'sum', label: 'Sum' },
  { value: 'average', label: 'Average' },
  { value: 'values', label: 'Show all values' },
];

const PropertyManager = ({ dbId, properties, setProperties, onClose }) => {
  const { pages } = usePages();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('text');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  // Relation config
  const [targetDatabaseId, setTargetDatabaseId] = useState('');

  // Rollup config
  const [relationPropertyId, setRelationPropertyId] = useState('');
  const [targetPropertyId, setTargetPropertyId] = useState('');
  const [aggregation, setAggregation] = useState('count');
  const [targetDbProps, setTargetDbProps] = useState([]);

  const databases = useMemo(() => pages.filter(p => p.type === 'database'), [pages]);
  const relationProps = useMemo(() => properties.filter(p => p.type === 'relation'), [properties]);

  // When the chosen relation changes, load that relation's target database's properties
  // so the person can pick which one to aggregate through.
  useEffect(() => {
    if (newType !== 'rollup' || !relationPropertyId) { setTargetDbProps([]); return; }
    const rel = relationProps.find(p => p.id === relationPropertyId);
    const relDbId = rel?.config?.targetDatabaseId;
    if (!relDbId) { setTargetDbProps([]); return; }
    api.get(`/databases/${relDbId}/schema`)
      .then(res => setTargetDbProps(res.data.data || []))
      .catch(() => setTargetDbProps([]));
  }, [newType, relationPropertyId, relationProps]);

  useEffect(() => {
    // Reset dependent fields when switching type
    setError(null);
    if (newType === 'relation') setTargetDatabaseId(databases[0]?.id || '');
    if (newType === 'rollup') {
      setRelationPropertyId(relationProps[0]?.id || '');
      setTargetPropertyId('');
      setAggregation('count');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newType]);

  const canSubmit = () => {
    if (!newName.trim()) return false;
    if (newType === 'relation') return !!targetDatabaseId;
    if (newType === 'rollup') return !!relationPropertyId && (aggregation === 'count' || !!targetPropertyId);
    return true;
  };

  const addProperty = async () => {
    if (!canSubmit()) return;
    setSaving(true);
    setError(null);
    try {
      let config = {};
      if (newType === 'relation') config = { targetDatabaseId };
      if (newType === 'rollup') config = { relationPropertyId, targetPropertyId, aggregation };

      const res = await api.post(`/databases/${dbId}/properties`, { name: newName.trim(), type: newType, config });
      setProperties(prev => [...prev, res.data.data]);
      setNewName('');
      setNewType('text');
      setAdding(false);
    } catch (e) {
      setError(e.response?.data?.error || 'Could not add property');
    } finally {
      setSaving(false);
    }
  };

  const deleteProperty = async (propId) => {
    if (properties.length <= 1) return alert('Cannot delete the last property.');
    if (!confirm('Delete this property? All data in this column will be lost.')) return;
    try {
      await api.delete(`/databases/${dbId}/properties/${propId}`);
      setProperties(prev => prev.filter(p => p.id !== propId));
    } catch (e) { console.error(e); }
  };

  const describe = (prop) => {
    if (prop.type === 'relation') {
      const db = pages.find(p => p.id === prop.config?.targetDatabaseId);
      return `→ ${db?.title || 'Untitled'}`;
    }
    if (prop.type === 'rollup') {
      return AGGREGATIONS.find(a => a.value === prop.config?.aggregation)?.label || '';
    }
    return prop.type.replace('_', ' ');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-sm mx-4"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
            <Settings2 size={15} />
            <span className="font-medium text-sm">Properties</span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"><X size={15} /></button>
        </div>

        <div className="p-4 space-y-2 max-h-72 overflow-y-auto">
          {properties.map(prop => (
            <div key={prop.id} className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-gray-50 dark:hover:bg-gray-800 group">
              {prop.type === 'relation' && <Link2 size={11} className="text-blue-400 shrink-0" />}
              {prop.type === 'rollup' && <Sigma size={11} className="text-purple-400 shrink-0" />}
              <span className="flex-1 text-sm text-gray-700 dark:text-gray-300 truncate">{prop.name}</span>
              <span className="text-xs text-gray-400 capitalize whitespace-nowrap">{describe(prop)}</span>
              {prop.name !== 'Name' && (
                <button onClick={() => deleteProperty(prop.id)}
                  className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-400 shrink-0">
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          ))}
        </div>

        {adding ? (
          <div className="px-4 pb-4 space-y-2">
            <input value={newName} onChange={e => setNewName(e.target.value)} autoFocus
              placeholder="Property name"
              className="w-full text-sm border border-gray-200 dark:border-gray-700 rounded px-2 py-1.5 bg-transparent outline-none focus:border-blue-400 text-gray-700 dark:text-gray-300"
            />
            <select value={newType} onChange={e => setNewType(e.target.value)}
              className="w-full text-sm border border-gray-200 dark:border-gray-700 rounded px-2 py-1.5 bg-white dark:bg-gray-800 outline-none text-gray-700 dark:text-gray-300">
              {PROP_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>

            {newType === 'relation' && (
              <div className="space-y-1">
                <label className="text-xs text-gray-500">Related database</label>
                {databases.length === 0 ? (
                  <p className="text-xs text-amber-500">No other databases exist yet — create one first.</p>
                ) : (
                  <select value={targetDatabaseId} onChange={e => setTargetDatabaseId(e.target.value)}
                    className="w-full text-sm border border-gray-200 dark:border-gray-700 rounded px-2 py-1.5 bg-white dark:bg-gray-800 outline-none text-gray-700 dark:text-gray-300">
                    {databases.map(d => <option key={d.id} value={d.id}>{d.title || 'Untitled'}</option>)}
                  </select>
                )}
              </div>
            )}

            {newType === 'rollup' && (
              <div className="space-y-2">
                {relationProps.length === 0 ? (
                  <p className="text-xs text-amber-500">Add a Relation property first — rollups read through a relation.</p>
                ) : (
                  <>
                    <div className="space-y-1">
                      <label className="text-xs text-gray-500">Through relation</label>
                      <select value={relationPropertyId} onChange={e => setRelationPropertyId(e.target.value)}
                        className="w-full text-sm border border-gray-200 dark:border-gray-700 rounded px-2 py-1.5 bg-white dark:bg-gray-800 outline-none text-gray-700 dark:text-gray-300">
                        {relationProps.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-gray-500">Aggregation</label>
                      <select value={aggregation} onChange={e => setAggregation(e.target.value)}
                        className="w-full text-sm border border-gray-200 dark:border-gray-700 rounded px-2 py-1.5 bg-white dark:bg-gray-800 outline-none text-gray-700 dark:text-gray-300">
                        {AGGREGATIONS.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                      </select>
                    </div>
                    {aggregation !== 'count' && (
                      <div className="space-y-1">
                        <label className="text-xs text-gray-500">Property to {aggregation === 'values' ? 'show' : aggregation}</label>
                        <select value={targetPropertyId} onChange={e => setTargetPropertyId(e.target.value)}
                          className="w-full text-sm border border-gray-200 dark:border-gray-700 rounded px-2 py-1.5 bg-white dark:bg-gray-800 outline-none text-gray-700 dark:text-gray-300">
                          <option value="">Choose a property...</option>
                          {targetDbProps.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {error && <p className="text-xs text-red-500">{error}</p>}

            <div className="flex gap-2">
              <button onClick={addProperty} disabled={saving || !canSubmit()}
                className="flex-1 py-1.5 text-sm rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50">
                {saving ? 'Adding...' : 'Add'}
              </button>
              <button onClick={() => setAdding(false)}
                className="px-3 py-1.5 text-sm rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="px-4 pb-4">
            <button onClick={() => setAdding(true)}
              className="w-full flex items-center gap-2 py-2 text-sm text-blue-500 hover:text-blue-600">
              <Plus size={14} /> Add property
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default PropertyManager;
