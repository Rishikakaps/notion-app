import React, { useState } from 'react';

const PropertyEditor = ({ property, value, onChange, rowId }) => {
  const [localValue, setLocalValue] = useState(value || '');
  const [isEditing, setIsEditing] = useState(false);

  // Initialize local value when prop changes
  React.useEffect(() => {
    setLocalValue(value || '');
  }, [value]);

  const handleChange = (e) => {
    const newValue = e.target.value;
    setLocalValue(newValue);
    onChange(newValue);
  };

  const handleCheckboxChange = (e) => {
    const newValue = e.target.checked;
    setLocalValue(newValue);
    onChange(newValue);
  };

  const handleDateChange = (e) => {
    const newValue = e.target.value;
    setLocalValue(newValue);
    onChange(newValue);
  };

  const handleSelectChange = (e) => {
    const newValue = e.target.value;
    setLocalValue(newValue);
    onChange(newValue);
  };

  const handleMultiSelectChange = (selectedOptions) => {
    // For multiselect, we'll store as comma-separated string for simplicity
    // In a real implementation, we might store as array
    const newValue = selectedOptions.join(',');
    setLocalValue(newValue);
    onChange(newValue);
  };

  // Render appropriate editor based on property type
  switch (property.type) {
    case 'text':
      return (
        <div className="flex items-start space-x-3">
          <div className="flex-shrink-0 w-20">
            <label className="text-text-sm font-medium text-text-secondary">
              {property.name}
            </label>
          </div>
          <div className="flex-1 min-w-0">
            {isEditing ? (
              <input
                type="text"
                value={localValue}
                onChange={handleChange}
                className="block w-full border-0 bg-transparent text-text-sm font-normal text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-0"
                placeholder="Enter text"
              />
            ) : (
              <div className="text-text-sm text-text-primary">
                {localValue || '—'}
              </div>
            )}
          </div>
        </div>
      );

    case 'number':
      return (
        <div className="flex items-start space-x-3">
          <div className="flex-shrink-0 w-20">
            <label className="text-text-sm font-medium text-text-secondary">
              {property.name}
            </label>
          </div>
          <div className="flex-1 min-w-0">
            {isEditing ? (
              <input
                type="number"
                value={localValue}
                onChange={handleChange}
                className="block w-full border-0 bg-transparent text-text-sm font-normal text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-0"
                placeholder="Enter number"
              />
            ) : (
              <div className="text-text-sm text-text-primary">
                {localValue || '—'}
              </div>
            )}
          </div>
        </div>
      );

    case 'checkbox':
      return (
        <div className="flex items-center space-x-3">
          <div className="flex-shrink-0">
            <input
              type="checkbox"
              checked={localValue}
              onChange={handleCheckboxChange}
              className="h-4 w-4 text-accent focus:ring-accent"
            />
          </div>
          <div>
            <label className="text-text-sm font-medium text-text-secondary">
              {property.name}
            </label>
          </div>
        </div>
      );

    case 'select':
      return (
        <div className="flex items-start space-x-3">
          <div className="flex-shrink-0 w-20">
            <label className="text-text-sm font-medium text-text-secondary">
              {property.name}
            </label>
          </div>
          <div className="flex-1 min-w-0">
            {isEditing ? (
              <select
                value={localValue}
                onChange={handleSelectChange}
                className="block w-full border border-border rounded px-2 py-1 text-sm bg-white"
              >
                <option value="">Select an option</option>
                {(property.config?.options || []).map(option => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            ) : (
              <div className="text-text-sm text-text-primary">
                {localValue || '—'}
              </div>
            )}
          </div>
        </div>
      );

    case 'multiselect':
      return (
        <div className="flex items-start space-x-3">
          <div className="flex-shrink-0 w-20">
            <label className="text-text-sm font-medium text-text-secondary">
              {property.name}
            </label>
          </div>
          <div className="flex-1 min-w-0">
            {isEditing ? (
              <div className="relative">
                <select
                  multiple
                  className="block w-full border border-border rounded px-2 py-1 text-sm bg-white"
                  // In a real implementation, we'd use a proper multiselect component
                  // For now, we'll just use a regular select and handle it differently
                >
                  {(property.config?.options || []).map(option => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
                {/* This is a simplified version - a real multiselect would be more complex */}
                <div className="mt-2 flex flex-wrap gap-1">
                  {(localValue || '').split(',').filter(Boolean).map(option => (
                    <span key={option} className="px-2 py-0.5 bg-accent/10 text-accent text-xs rounded">
                      {option}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-text-sm text-text-primary">
                {localValue || '—'}
              </div>
            )}
          </div>
        </div>
      );

    case 'date':
      return (
        <div className="flex items-start space-x-3">
          <div className="flex-shrink-0 w-20">
            <label className="text-text-sm font-medium text-text-secondary">
              {property.name}
            </label>
          </div>
          <div className="flex-1 min-w-0">
            {isEditing ? (
              <input
                type="date"
                value={localValue}
                onChange={handleDateChange}
                className="block w-full border-0 bg-transparent text-text-sm font-normal text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-0"
              />
            ) : (
              <div className="text-text-sm text-text-primary">
                {localValue || '—'}
              </div>
            )}
          </div>
        </div>
      );

    case 'person':
      return (
        <div className="flex items-start space-x-3">
          <div className="flex-shrink-0 w-20">
            <label className="text-text-sm font-medium text-text-secondary">
              {property.name}
            </label>
          </div>
          <div className="flex-1 min-w-0">
            {isEditing ? (
              <select
                value={localValue}
                onChange={handleSelectChange}
                className="block w-full border border-border rounded px-2 py-1 text-sm bg-white"
              >
                <option value="">Select a person</option>
                <option value="admin">admin</option>
                <option value="partner">partner</option>
              </select>
            ) : (
              <div className="text-text-sm text-text-primary">
                {localValue || '—'}
              </div>
            )}
          </div>
        </div>
      );

    case 'url':
      return (
        <div className="flex items-start space-x-3">
          <div className="flex-shrink-0 w-20">
            <label className="text-text-sm font-medium text-text-secondary">
              {property.name}
            </label>
          </div>
          <div className="flex-1 min-w-0">
            {isEditing ? (
              <input
                type="text"
                value={localValue}
                onChange={handleChange}
                className="block w-full border-0 bg-transparent text-text-sm font-normal text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-0"
                placeholder="Enter URL"
              />
            ) : (
              <div className="flex items-center space-x-2">
                {localValue ? (
                  <a
                    href={localValue}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent hover:underline"
                  >
                    {localValue}
                  </a>
                ) : (
                  <span className="text-text-sm text-text-secondary">
                    —
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      );

    case 'formula':
      return (
        <div className="flex items-start space-x-3">
          <div className="flex-shrink-0 w-20">
            <label className="text-text-sm font-medium text-text-secondary">
              {property.name}
            </label>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-text-sm text-text-primary">
              {localValue || '—'}
            </div>
          </div>
        </div>
      );

    // For relation and rollup, we'll show as text for now
    // In a real implementation, these would be more complex
    case 'relation':
    case 'rollup':
      return (
        <div className="flex items-start space-x-3">
          <div className="flex-shrink-0 w-20">
            <label className="text-text-sm font-medium text-text-secondary">
              {property.name}
            </label>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-text-sm text-text-primary">
              {localValue || '—'}
            </div>
          </div>
        </div>
      );

    default:
      return (
        <div className="flex items-start space-x-3">
          <div className="flex-shrink-0 w-20">
            <label className="text-text-sm font-medium text-text-secondary">
              {property.name}
            </label>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-text-sm text-text-primary">
              {localValue || '—'}
            </div>
          </div>
        </div>
      );
  }
};

export default PropertyEditor;