import React, { useState, useEffect } from 'react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import PropertyEditor from '../../components/database/PropertyEditor';
import BlockEditor from '../../components/blocks/BlockEditor';

const PageSidePanel = ({ pageId, onClose, mode, onModeChange }) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [page, setPage] = useState(null);
  const [properties, setProperties] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [title, setTitle] = useState('');

  // Determine if we're in view or edit mode
  const isViewMode = mode === 'view';
  const isEditMode = mode === 'edit';

  useEffect(() => {
    const fetchPageAndData = async () => {
      if (!pageId) return;

      try {
        setLoading(true);

        // Fetch page
        const pageResponse = await api.get(`/pages/${pageId}`);
        const pageData = pageResponse.data.data;
        setPage(pageData);
        setTitle(pageData.title || '');

        // If this is a database row page, fetch its properties
        if (pageData.parent_id) {
          // Check if parent is a database
          const parentResponse = await api.get(`/pages/${pageData.parent_id}`);
          const parentData = parentResponse.data.data;
          if (parentData.type === 'database') {
            // Fetch properties of the database
            const propsResponse = await api.get(`/databases/${pageData.parent_id}/schema`);
            const propsData = propsResponse.data.data;
            setProperties(propsData);
          }
        }

        // Fetch blocks for this page
        const blocksResponse = await api.get(`/pages/${pageId}/blocks`);
        const blocksData = blocksResponse.data.data;
        setBlocks(blocksData);
      } catch (error) {
        console.error('Error fetching page data:', error);
        setError('Failed to load page data');
        showToast('Failed to load page data', 'error');
      } finally {
        setLoading(false);
      }
    };

    fetchPageAndData();
  }, [pageId, user?.id, showToast]);

  const handleTitleChange = async (e) => {
    setTitle(e.target.value);
    // Save on blur with debounce - simplified for now
    // In a real implementation, we'd use lodash.debounce
  };

  const handleSaveTitle = async () => {
    if (!title.trim()) return;

    try {
      const response = await api.patch(`/pages/${pageId}`, { title });
      setPage(response.data.data);
      showToast('Title saved', 'success');
    } catch (error) {
      console.error('Error saving title:', error);
      showToast('Failed to save title', 'error');
    }
  };

  const handlePropertyChange = (propertyId, newValue) => {
    // Update property value
    // In a real implementation, we'd call the API to update the cell
    // For now, we'll just show a toast
    showToast('Property updated', 'success');
  };

  const handleBlockUpdate = async (blockId, updatedContent) => {
    try {
      await api.patch(`/pages/${pageId}/blocks/${blockId}`, { content: updatedContent });
      // Update block in state
      setBlocks(prevBlocks =>
        prevBlocks.map(block =>
          block.id === blockId
            ? { ...block, content: updatedContent }
            : block
        )
      );
    } catch (error) {
      console.error('Error updating block:', error);
      showToast('Failed to update block', 'error');
    }
  };

  const handleBlockDelete = async (blockId) => {
    try {
      await api.delete(`/pages/${pageId}/blocks/${blockId}`);
      // Remove block from state
      setBlocks(prevBlocks => prevBlocks.filter(block => block.id !== blockId));
      showToast('Block deleted', 'success');
    } catch (error) {
      console.error('Error deleting block:', error);
      showToast('Failed to delete block', 'error');
    }
  };

  const handleBlockConvert = async (blockId, newType) => {
    try {
      // In a real implementation, we'd call an API to convert the block type
      // For now, we'll just show a toast
      showToast(`Block converted to ${newType}`, 'info');
    } catch (error) {
      console.error('Error converting block:', error);
      showToast('Failed to convert block', 'error');
    }
  };

  const handleBlocksReorder = async (orderedIds) => {
    try {
      await api.put(`/pages/${pageId}/blocks/reorder`, { orderedIds });
      showToast('Blocks reordered', 'success');
    } catch (error) {
      console.error('Error reordering blocks:', error);
      showToast('Failed to reorder blocks', 'error');
    }
  };

  if (loading || !page) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center">
        <div className="relative w-[480px] max-w-full mx-4 h-[500px] bg-white dark:bg-surface rounded-lg shadow-xl">
          <div className="flex items-center justify-center py-8">
            <div className="h-4 w-4 border-2 border-accent border-t-transparent rounded-full animate-spin"></div>
            <span className="ml-2 text-text-sm text-text-secondary">Loading...</span>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center">
        <div className="relative w-[480px] max-w-full mx-4 h-[500px] bg-white dark:bg-surface rounded-lg shadow-xl">
          <div className="flex items-center justify-center py-8">
            <span className="text-text-danger">{error}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="relative w-[480px] max-w-full mx-4 h-[500px] bg-white dark:bg-surface rounded-lg shadow-xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center space-x-3">
            {/* Icon */}
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-accent/10 text-accent">
              {page.icon || '📄'}
            </div>

            {/* Title */}
            {!isEditMode ? (
              <h2 className="text-text-xl font-medium text-text-primary">
                {title}
              </h2>
            ) : (
              <input
                value={title}
                onChange={handleTitleChange}
                onBlur={handleSaveTitle}
                className="block w-full border-0 bg-transparent text-2xl font-medium text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-0"
                autoFocus
              />
            )}
          </div>
          <button onClose onClick={onClose} className="p-1 rounded-hover text-text-secondary hover:bg-accent/10 hover:text-text-primary">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="h-4 w-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden flex flex-col">
          {/* Properties section (if this is a database row) */}
          {properties.length > 0 && (
            <div className="border-b border-border">
              <div className="px-4 py-3">
                <h3 className="text-text-sm font-medium text-text-secondary mb-2">Properties</h3>
                <div className="space-y-3">
                  {properties.map(property => (
                    <PropertyEditor
                      key={property.id}
                      property={property}
                      value={''} // In a real implementation, we'd get the actual value
                      onChange={handlePropertyChange}
                    />
                  ))}
                </div>
              </div>
            )
          )}

          {/* Blocks section */}
          <div className="flex-1 overflow-y-auto">
            <div className="px-4 py-3">
              <h3 className="text-text-sm font-medium text-text-secondary mb-2">Content</h3>
              <BlockEditor
                blocks={blocks}
                pageId={pageId}
                canEdit={isEditMode}
                onUpdate={handleBlockUpdate}
                onDelete={handleBlockDelete}
                onConvert={handleBlockConvert}
              />
              {/* Add block button at the bottom */}
              {isEditMode && (
                <div className="flex h-9 w-9 items-center justify-center rounded-full border border-dashed border-accent/50 text-accent hover:bg-accent/10 hover:border-accent transition-colors mt-4">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="h-4 w-4">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-border">
          <div className="flex items-center justify-between">
            <button
              onClick={() => onModeChange(isEditMode ? 'view' : 'edit')}
              className="px-3 py-1 text-text-sm font-medium text-accent hover:text-accent/80"
            >
              {isEditMode ? 'View' : 'Edit'}
            </button>
            <button
              onClick={onClose}
              className="px-3 py-1 text-text-sm font-medium text-text-secondary hover:bg-accent/10"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PageSidePanel;