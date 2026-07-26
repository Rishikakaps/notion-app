import React, { useState } from 'react';

const SortBar = ({ properties, rows, onSortChange }) => {
  const [sorts, setSorts] = useState([]);

  const addSort = () => {
    setSorts(prev => [...prev, {
      id: Date.now() + Math.random(),
      propertyId: properties[0]?.id || '',
      direction: 'asc'
    }]);
  };

  const removeSort = (id) => {
    setSorts(prev => prev.filter(s => s.id !== id));
  };

  const handleSortChange = (sortId, field, value) => {
    setSorts(prev => prev.map(sort => {
      if (sort.id === sortId) {
        return { ...sort, [field]: value };
      }
      return sort;
    }));
  };

  const handleApplySorts = () => {
    onSortChange(sorts);
  };

  if (properties.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-text-sm font-medium text-text-secondary">Sort</h3>
        <button onClick={addSort} className="px-3 py-1 text-text-sm font-medium text-accent hover:text-accent/80">
          + Add sort
        </button>
      </div>

      {sorts.map(sort => {
        const property = properties.find(p => p.id === sort.propertyId);
        if (!property) return null;

        return (
          <div key={sort.id} className="border border-border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-3">
                <select
                  value={sort.propertyId}
                  onChange={(e) => handleSortChange(sort.id, 'propertyId', e.target.value)}
                  className="border border-border rounded px-2 py-1 text-sm"
                >
                  {properties.map(prop => (
                    <option key={prop.id} value={prop.id}>
                      {prop.name}
                    </option>
                  ))}
                </select>

                <select
                  value={sort.direction}
                  onChange={(e) => handleSortChange(sort.id, 'direction', e.target.value)}
                  className="border border-border rounded px-2 py-1 text-sm ml-2"
                >
                  <option value="asc">Ascending</option>
                  <option value="desc">Descending</option>
                </select>
              </div>
              <button
                onClick={() => removeSort(sort.id)}
                className="p-1 rounded-hover text-text-secondary hover:bg-accent/10 hover:text-text-primary"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="h-4 w-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        );
      })}

      <div className="flex justify-end">
        <button
          onClick={handleApplySorts}
          className="px-4 py-2 bg-accent/10 text-accent rounded hover:bg-accent/20"
        >
          Apply sorts
        </button>
      </div>
    </div>
  );
};

export default SortBar;