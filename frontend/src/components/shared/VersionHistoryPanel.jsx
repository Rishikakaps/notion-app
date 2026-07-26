import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, History, RotateCcw, Clock, FileText, Check, ArrowUpRight } from 'lucide-react';
import api from '../../utils/api';

// Format relative time like "5 minutes ago", "Yesterday at 3:42 PM"
const formatTime = (iso) => {
  const date = new Date(iso);
  const now = new Date();
  const diffMs = now - date;
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24 && date.toDateString() === now.toDateString()) return `Today at ${timeStr}`;
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday at ${timeStr}`;
  if (diffDay < 7) return `${date.toLocaleDateString([], { weekday: 'long' })} at ${timeStr}`;
  return `${date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} at ${timeStr}`;
};

const blockPreviewText = (block) => {
  const c = block.content;
  if (typeof c === 'string') return c;
  if (c && typeof c === 'object') {
    if (c.text) return c.text.replace(/<[^>]+>/g, '');
    if (c.code) return c.code;
    if (c.url) return c.url;
  }
  return '';
};

const VersionPreview = ({ blocks }) => {
  if (!blocks || blocks.length === 0) {
    return <p className="text-sm text-gray-400 italic p-4">This version has no content.</p>;
  }
  return (
    <div className="space-y-1.5 p-4 text-sm">
      {blocks.slice(0, 30).map(b => {
        const text = blockPreviewText(b);
        const isHeading = b.type.startsWith('heading');
        return (
          <div key={b.id}
            className={`text-gray-700 dark:text-gray-300 truncate ${isHeading ? 'font-semibold' : ''} ${b.type === 'divider' ? 'border-t border-gray-200 dark:border-gray-700 my-2' : ''}`}>
            {b.type === 'checklist' && '☑ '}
            {b.type === 'bullet' && '• '}
            {b.type === 'numbered' && '1. '}
            {text || <span className="text-gray-300 italic">empty</span>}
          </div>
        );
      })}
      {blocks.length > 30 && (
        <p className="text-xs text-gray-400 pt-2">+ {blocks.length - 30} more blocks</p>
      )}
    </div>
  );
};

const VersionHistoryPanel = ({ pageId, currentBlocks, onRestore, onClose }) => {
  const navigate = useNavigate();
  const [versions, setVersions] = useState([]);
  const [rootPage, setRootPage] = useState(null);
  const [treeSize, setTreeSize] = useState(1);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null); // { id, page_id }
  const [previewBlocks, setPreviewBlocks] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);

  useEffect(() => {
    api.get(`/versions/${pageId}/tree`)
      .then(res => {
        setVersions(res.data.data.versions || []);
        setRootPage(res.data.data.rootPage);
        setTreeSize(res.data.data.treeSize || 1);
      })
      .catch(e => console.error(e))
      .finally(() => setLoading(false));
  }, [pageId]);

  const selectVersion = useCallback(async (version) => {
    setSelected(version);
    setConfirmRestore(false);
    setPreviewLoading(true);
    try {
      const res = await api.get(`/versions/${version.page_id}/${version.id}`);
      setPreviewBlocks(res.data.data.blocks);
    } catch (e) { console.error(e); }
    finally { setPreviewLoading(false); }
  }, []);

  const handleRestore = async () => {
    if (!selected) return;
    setRestoring(true);
    try {
      const res = await api.post(`/versions/${selected.page_id}/${selected.id}/restore`);
      // If restoring a version that belongs to the CURRENT page, update live state
      if (selected.page_id === pageId) {
        onRestore(res.data.data);
      }
      onClose();
      // If restoring a different page in the tree, navigate there so they see the result
      if (selected.page_id !== pageId) {
        navigate(`/pages/${selected.page_id}`);
      }
    } catch (e) { console.error(e); }
    finally { setRestoring(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-full max-w-3xl mx-4 h-[80vh] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2 text-gray-700 dark:text-gray-200">
            <History size={16} />
            <span className="font-semibold text-sm">Version history</span>
            {rootPage && (
              <span className="text-xs text-gray-400 ml-1">
                · {rootPage.icon || '📄'} {rootPage.title || 'Untitled'}
                {treeSize > 1 && <span> + {treeSize - 1} sub-page{treeSize > 2 ? 's' : ''}</span>}
              </span>
            )}
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 flex overflow-hidden">
          {/* Version list */}
          <div className="w-72 border-r border-gray-100 dark:border-gray-800 overflow-y-auto shrink-0">
            {loading ? (
              <div className="flex justify-center py-8">
                <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : versions.length === 0 ? (
              <p className="text-xs text-gray-400 text-center p-6">
                No history yet. Edits to this page or any of its sub-pages will appear here over time.
              </p>
            ) : (
              <div className="py-1">
                {versions.map((v, i) => {
                  const isCurrentPage = v.page_id === pageId;
                  const isSelected = selected?.id === v.id;
                  return (
                    <button key={v.id} onClick={() => selectVersion(v)}
                      className={`w-full text-left px-4 py-2.5 border-l-2 transition-colors
                        ${isSelected
                          ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                          : 'border-transparent hover:bg-gray-50 dark:hover:bg-gray-800'}`}>
                      <div className="flex items-center gap-1.5 text-xs text-gray-700 dark:text-gray-300 font-medium">
                        <Clock size={10} className="text-gray-400 shrink-0" />
                        {formatTime(v.created_at)}
                        {i === 0 && <span className="text-green-500 font-normal">• Latest</span>}
                      </div>
                      <div className="text-xs text-gray-400 mt-0.5 truncate">
                        {v.created_by_name ? `Edited by ${v.created_by_name}` : 'Edited'}
                      </div>
                      <div className="flex items-center gap-1 text-xs mt-1">
                        <span className="shrink-0">{v.page_icon || '📄'}</span>
                        <span className={`truncate ${isCurrentPage ? 'text-gray-600 dark:text-gray-300 font-medium' : 'text-gray-400'}`}>
                          {v.page_title || 'Untitled'}
                        </span>
                        {!isCurrentPage && <ArrowUpRight size={9} className="text-gray-300 shrink-0" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Preview pane */}
          <div className="flex-1 overflow-y-auto flex flex-col">
            {!selected ? (
              <div className="flex-1 flex items-center justify-center text-gray-300">
                <div className="text-center">
                  <FileText size={32} className="mx-auto mb-2 opacity-50" />
                  <p className="text-sm">Select a version to preview</p>
                  <p className="text-xs mt-1">Shows changes from this page and all its sub-pages</p>
                </div>
              </div>
            ) : previewLoading ? (
              <div className="flex-1 flex items-center justify-center">
                <div className="w-5 h-5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : (
              <>
                {selected.page_id !== pageId && (
                  <div className="px-4 py-2 bg-amber-50 dark:bg-amber-900/20 border-b border-amber-100 dark:border-amber-900/30 text-xs text-amber-700 dark:text-amber-400">
                    This version belongs to a different page in this tree: <strong>{selected.page_title || 'Untitled'}</strong>
                  </div>
                )}
                <div className="flex-1 overflow-y-auto">
                  <VersionPreview blocks={previewBlocks} />
                </div>
                <div className="border-t border-gray-100 dark:border-gray-800 p-3">
                  {!confirmRestore ? (
                    <button onClick={() => setConfirmRestore(true)}
                      className="flex items-center gap-1.5 text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 font-medium">
                      <RotateCcw size={13} /> Restore this version
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        {selected.page_id === pageId
                          ? 'Replace current content with this version?'
                          : `Restore "${selected.page_title || 'Untitled'}" to this version?`}
                      </span>
                      <button onClick={handleRestore} disabled={restoring}
                        className="flex items-center gap-1 px-3 py-1 text-xs rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50 transition-colors">
                        {restoring ? (
                          <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        ) : <Check size={12} />}
                        Confirm restore
                      </button>
                      <button onClick={() => setConfirmRestore(false)}
                        className="px-3 py-1 text-xs rounded text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default VersionHistoryPanel;
