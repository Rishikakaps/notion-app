import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Database, Plus, ExternalLink, Search, MoreHorizontal, Table2, Trello, Calendar, Settings2 } from 'lucide-react';
import api from '../../utils/api';
import { usePages } from '../../context/PageContext';
import AddToFolderMenu from '../layout/AddToFolderMenu';
import TableView from '../database/TableView';
import BoardView from '../database/BoardView';
import CalendarView from '../database/CalendarView';
import SelectOptionsEditor from '../database/SelectOptionsEditor';

const VIEWS = [
  { id: 'table', label: 'Table', Icon: Table2 },
  { id: 'board', label: 'Board', Icon: Trello },
  { id: 'calendar', label: 'Calendar', Icon: Calendar },
];

// ─── Picker shown when block has no database linked yet ──────────────────────
const DatabasePicker = ({ onSelect, onCreate }) => {
  const { pages } = usePages();
  const [search, setSearch] = useState('');
  const databases = pages.filter(p => p.type === 'database' &&
    (p.title || 'Untitled').toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-lg p-4">
      <div className="flex items-center gap-2 text-gray-400 mb-3">
        <Database size={16} />
        <span className="text-sm font-medium text-gray-600 dark:text-gray-300">Link a database</span>
      </div>
      <div className="flex items-center gap-2 mb-3 bg-gray-50 dark:bg-gray-800 rounded px-2 py-1.5">
        <Search size={13} className="text-gray-400 shrink-0" />
        <input
          autoFocus
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search databases..."
          className="flex-1 text-sm bg-transparent outline-none text-gray-700 dark:text-gray-300 placeholder-gray-400"
        />
      </div>
      <div className="max-h-48 overflow-y-auto space-y-1 mb-3">
        {databases.length === 0 ? (
          <p className="text-xs text-gray-400 text-center py-3">No matching databases</p>
        ) : databases.map(db => (
          <button key={db.id} onClick={() => onSelect(db.id)}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-gray-50 dark:hover:bg-gray-800 text-left transition-colors">
            <span>{db.icon || '🗄️'}</span>
            <span className="text-sm text-gray-700 dark:text-gray-300 flex-1 truncate">{db.title || 'Untitled'}</span>
          </button>
        ))}
      </div>
      <button onClick={onCreate}
        className="w-full flex items-center justify-center gap-1.5 text-sm text-blue-500 hover:text-blue-600 py-1.5 border-t border-gray-100 dark:border-gray-800 pt-3">
        <Plus size={13} /> Create new database
      </button>
    </div>
  );
};

// ─── Main InlineDatabaseBlock ───────────────────────────────────────────────────
const InlineDatabaseBlock = ({ block, onUpdate, onDelete, canEdit }) => {
  const navigate = useNavigate();
  const { createPage } = usePages();
  const dbId = block.content?.databaseId;
  // Persist the chosen view (table/board/calendar) inside the block's own content,
  // so each inline embed can show a different view than the source database's main page.
  const inlineView = block.content?.view || 'table';

  const [database, setDatabase] = useState(null);
  const [properties, setProperties] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showOrganize, setShowOrganize] = useState(false);
  const [editingOptions, setEditingOptions] = useState(null);

  const loadDatabase = useCallback(async (id) => {
    setLoading(true);
    try {
      const [dbRes, schemaRes, rowsRes] = await Promise.all([
        api.get(`/pages/${id}`),
        api.get(`/databases/${id}/schema`),
        api.get(`/databases/${id}/rows`),
      ]);
      setDatabase(dbRes.data.data);
      setProperties(schemaRes.data.data || []);
      setRows(rowsRes.data.data || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (dbId) loadDatabase(dbId);
  }, [dbId, loadDatabase]);

  const handleSelectDatabase = (id) => onUpdate({ ...block.content, databaseId: id });

  const handleCreateDatabase = async () => {
    try {
      const newDb = await createPage(null, 'database');
      onUpdate({ ...block.content, databaseId: newDb.id });
    } catch (e) { console.error(e); }
  };

  const handleSetView = (view) => onUpdate({ ...block.content, view });

  const handleNewRow = async () => {
    try {
      const res = await api.post(`/databases/${dbId}/rows`, { cells: {} });
      setRows(prev => [...prev, res.data.data]);
    } catch (e) { console.error(e); }
  };

  const handleCellChange = async (rowId, propId, value) => {
    setRows(prev => prev.map(r => r.id === rowId ? { ...r, cells: { ...r.cells, [propId]: value } } : r));
    try {
      await api.patch(`/databases/${dbId}/rows/${rowId}/cells`, { [propId]: value });
    } catch (e) { console.error(e); }
  };

  const handleRowClick = (rowId, viewAll = false) => {
    if (viewAll || !rowId) { navigate(`/databases/${dbId}`); return; }
    navigate(`/pages/${rowId}`);
  };

  const visibleRows = useMemo(() => rows, [rows]);

  // No database linked yet — show picker
  if (!dbId) {
    if (!canEdit) return null;
    return <DatabasePicker onSelect={handleSelectDatabase} onCreate={handleCreateDatabase} />;
  }

  if (loading) {
    return (
      <div className="my-2 border border-gray-100 dark:border-gray-800 rounded-lg p-6 flex justify-center">
        <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="my-2 border border-gray-100 dark:border-gray-800 rounded-lg overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 bg-gray-50 dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800">
        <button onClick={() => navigate(`/databases/${dbId}`)}
          className="flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:text-blue-500 transition-colors shrink-0">
          <span>{database?.icon || '🗄️'}</span>
          {database?.title || 'Untitled'}
          <ExternalLink size={11} className="text-gray-400" />
        </button>

        <div className="flex items-center gap-1 flex-wrap justify-end">
          {/* View switcher — every inline database can use Table, Board, or Calendar */}
          {VIEWS.map(({ id, label, Icon }) => (
            <button key={id} onClick={() => handleSetView(id)}
              className={`flex items-center gap-1 px-1.5 py-1 text-xs rounded transition-colors
                ${inlineView === id ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'}`}>
              <Icon size={11} /> {label}
            </button>
          ))}

          <div className="w-px h-4 bg-gray-200 dark:bg-gray-700 mx-0.5" />

          {canEdit && (
            <div className="relative">
              <button onClick={() => setShowOrganize(v => !v)}
                className="flex items-center gap-1 px-1.5 py-1 text-xs rounded text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
                <MoreHorizontal size={13} />
              </button>
              {showOrganize && database && (
                <div className="absolute right-0 top-full mt-1 z-50">
                  <AddToFolderMenu page={database} onClose={() => setShowOrganize(false)} />
                </div>
              )}
            </div>
          )}
          {canEdit && (
            <button onClick={handleNewRow}
              className="flex items-center gap-1 px-2 py-1 text-xs rounded bg-blue-500 text-white hover:bg-blue-600 transition-colors shrink-0">
              <Plus size={11} /> New
            </button>
          )}
        </div>
      </div>

      {/* Active view, compact for inline embedding */}
      <div className="p-2">
        {inlineView === 'table' && (
          <TableView
            rows={visibleRows} properties={properties}
            onCellChange={handleCellChange} onRowClick={handleRowClick}
            onEditOptions={setEditingOptions} setProperties={setProperties} dbId={dbId}
            compact
          />
        )}
        {inlineView === 'board' && (
          <BoardView rows={visibleRows} properties={properties} onRowClick={handleRowClick} compact />
        )}
        {inlineView === 'calendar' && (
          <CalendarView rows={visibleRows} properties={properties} onRowClick={handleRowClick} compact />
        )}
      </div>

      {editingOptions && (
        <SelectOptionsEditor
          property={editingOptions}
          dbId={dbId}
          onClose={() => setEditingOptions(null)}
          onSave={(updated) => setProperties(prev => prev.map(p => p.id === updated.id ? updated : p))}
        />
      )}
    </div>
  );
};

export default InlineDatabaseBlock;
