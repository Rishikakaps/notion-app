import React, { useState } from 'react';

const FilterBar = ({ properties, rows, onFilterChange }) => {
  const [filters, setFilters] = useState([]);

  const addFilter = () => {
    setFilters(prev => [...prev, {
      id: Date.now() + Math.random(),
      propertyId: properties[0]?.id || '',
      operator: 'is',
      value: ''
    }]);
  };

  const removeFilter = (id) => {
    setFilters(prev => prev.filter(f => f.id !== id));
  };

  const handleFilterChange = (filterId, field, value) => {
    setFilters(prev => prev.map(filter => {
      if (filter.id === filterId) {
        return { ...filter, [field]: value };
      }
      return filter;
    }));
  };

  const handleApplyFilters = () => {
    onFilterChange(filters);
  };

  if (properties.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-text-sm font-medium text-text-secondary">Filter</h3>
        <button onClick={addFilter} className="px-3 py-1 text-text-sm font-medium text-accent hover:text-accent/80">
          + Add filter
        </button>
      </div>

      {filters.map(filter => {
        const property = properties.find(p => p.id === filter.propertyId);
        if (!property) return null;

        return (
          <div key={filter.id} className="border border-border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-3">
                <select
                  value={filter.propertyId}
                  onChange={(e) => handleFilterChange(filter.id, 'propertyId', e.target.value)}
                  className="border border-border rounded px-2 py-1 text-sm"
                >
                  {properties.map(prop => (
                    <option key={prop.id} value={prop.id}>
                      {prop.name}
                    </option>
                  ))}
                </select>

                <select
                  value={filter.operator}
                  onChange={(e) => handleFilterChange(filter.id, 'operator', e.target.value)}
                  className="border border-border rounded px-2 py-1 text-sm ml-2"
                >
                  {/* Operators based on property type */}
                  {[getOperatorsForType(property.type)].map(op => (
                    <option key={op.value} value={op.value}>
                      {op.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                onClick={() => removeFilter(filter.id)}
                className="p-1 rounded-hover text-text-secondary hover:bg-accent/10 hover:text-text-primary"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="h-4 w-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Value input */}
            <div className="mt-2">
              {renderValueInput(property, filter.value, (value) =>
                handleFilterChange(filter.id, 'value', value)
              )}
            </div>
          </div>
        );
      })}

      <div className="flex justify-end">
        <button
          onClick={handleApplyFilters}
          className="px-4 py-2 bg-accent/10 text-accent rounded hover:bg-accent/20"
        >
          Apply filters
        </button>
      </div>
    </div>
  );
};

// Helper function to get operators for property type
function getOperatorsForType(type) {
  switch (type) {
    case 'text':
      return [
        { label: 'contains', value: 'contains' },
        { label: 'does not contain', value: 'does not contain' },
        { label: 'is', value: 'is' },
        { label: 'is not', value: 'is not' },
        { label: 'is empty', value: 'is empty' },
        { label: 'is not empty', value: 'is not empty' }
      ];
    case 'number':
      return [
        { label: '=', value: '=' },
        { label: '≠', value: '≠' },
        { label: '>', value: '>' },
        { label: '<', value: '<' },
        { label: '≥', value: '≥' },
        { label: '≤', value: '≤' },
        { label: 'is empty', value: 'is empty' },
        { label: 'is not empty', value: 'is not empty' }
      ];
    case 'checkbox':
      return [
        { label: 'is checked', value: 'is checked' },
        { label: 'is not checked', value: 'is not checked' }
      ];
    case 'select':
    case 'multiselect':
      return [
        { label: 'is', value: 'is' },
        { label: 'is not', value: 'is not' },
        { label: 'is empty', value: 'is empty' },
        { label: 'is not empty', value: 'is not empty' }
      ];
    case 'date':
      return [
        { label: 'is', value: 'is' },
        { label: 'is before', value: 'is before' },
        { label: 'is after', value: 'is after' },
        { label: 'is empty', value: 'is empty' },
        { label: 'is not empty', value: 'is not empty' }
      ];
    default:
      return [
        { label: 'is', value: 'is' },
        { label: 'is not', value: 'is not' }
      ];
  }
}

// Helper function to render value input based on property type
function renderValueInput(property, value, onChange) {
  switch (property.type) {
    case 'text':
      return (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="block w-full border-0 bg-transparent text-text-sm font-normal text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-0"
          placeholder="Enter value"
        />
      );

    case 'number':
      return (
        <input
          type="number"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="block w-full border-0 bg-transparent text-text-sm font-normal text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-0"
          placeholder="Enter number"
        />
      );

    case 'checkbox':
      return (
        <input
          type="checkbox"
          checked={value === 'true' || value === true}
          onChange={(e) => onChange(e.target.checked)}
          className="h-4 w-4 text-accent focus:ring-accent"
        />
      );

    case 'select':
    case 'multiselect':
      return (
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="block w-full border border-border rounded px-2 py-1 text-sm"
        >
          <option value="">Select an option</option>
          {(property.config?.options || []).map(option => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      );

    case 'date':
      return (
        <input
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="block w-full border-0 bg-transparent text-text-sm font-normal text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-0"
        />
      );

    default:
      return (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="block w-full border-0 bg-transparent text-text-sm font-normal text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-0"
          placeholder="Enter value"
        />
      );
  }
}

export default FilterBar;