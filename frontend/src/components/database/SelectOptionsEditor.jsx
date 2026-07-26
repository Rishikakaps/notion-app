import React, { useState } from 'react';
import { X, Plus, Check } from 'lucide-react';
import api from '../../utils/api';

const COLORS = [
  'bg-red-100 text-red-700', 'bg-orange-100 text-orange-700', 'bg-yellow-100 text-yellow-700',
  'bg-green-100 text-green-700', 'bg-blue-100 text-blue-700', 'bg-purple-100 text-purple-700',
  'bg-pink-100 text-pink-700', 'bg-gray-100 text-gray-700',
];

const SelectOptionsEditor = ({ property, dbId, onClose, onSave }) => {
  const [options, setOptions] = useState(property.config?.options || []);
  const [newOption, setNewOption] = useState('');
  const [saving, setSaving] = useState(false);

  const addOption = () => {
    const trimmed = newOption.trim();
    if (!trimmed || options.includes(trimmed)) return;
    setOptions(o => [...o, trimmed]);
    setNewOption('');
  };

  const removeOption = (opt) => setOptions(o => o.filter(x => x !== opt));

  const save = async () => {
    setSaving(true);
    try {
      await api.patch(`/databases/${dbId}/properties/${property.id}`, {
        config: { ...property.config, options }
      });
      onSave({ ...property, config: { ...property.config, options } });
      onClose();
    } catch (e) { console.error(e); }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm"
      onClick={onClose}>
      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-72 mx-4"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-800">
          <span className="font-medium text-sm text-gray-800 dark:text-gray-200">
            Options for "{property.name}"
          </span>
          <button onClick={onClose}><X size={14} className="text-gray-400" /></button>
        </div>

        <div className="p-4 space-y-2 max-h-64 overflow-y-auto">
          {options.length === 0 && (
            <p className="text-xs text-gray-400 text-center py-2">No options yet</p>
          )}
          {options.map((opt, i) => (
            <div key={opt} className="flex items-center gap-2 group">
              <span className={`flex-1 text-xs px-2 py-1 rounded-full font-medium ${COLORS[i % COLORS.length]}`}>
                {opt}
              </span>
              <button onClick={() => removeOption(opt)}
                className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-400 transition-opacity">
                <X size={11} />
              </button>
            </div>
          ))}
        </div>

        {/* Add new option */}
        <div className="px-4 pb-2">
          <div className="flex gap-2">
            <input value={newOption} onChange={e => setNewOption(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && addOption()}
              placeholder="New option..."
              className="flex-1 text-sm border border-gray-200 dark:border-gray-700 rounded px-2 py-1.5 bg-transparent outline-none focus:border-blue-400 text-gray-700 dark:text-gray-300" />
            <button onClick={addOption}
              className="p-1.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-500 hover:bg-blue-100 hover:text-blue-600 transition-colors">
              <Plus size={13} />
            </button>
          </div>
        </div>

        <div className="px-4 pb-4">
          <button onClick={save} disabled={saving}
            className="w-full py-2 text-sm rounded-lg bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 transition-colors flex items-center justify-center gap-1">
            <Check size={13} /> {saving ? 'Saving...' : 'Save options'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SelectOptionsEditor;
