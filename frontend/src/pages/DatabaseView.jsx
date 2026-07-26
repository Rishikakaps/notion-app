import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { usePages } from '../context/PageContext';
import { useSidebarOrg } from '../context/SidebarOrgContext';
import Sidebar from '../components/layout/Sidebar';
import { Share2, Sparkles, Plus, Table2, Trello, Calendar, Settings2, Filter, ArrowUpDown, History, MessageSquare } from 'lucide-react';
import ShareModal from '../components/shared/ShareModal';
import AIPanel from '../components/shared/AIPanel';
import VersionHistoryPanel from '../components/shared/VersionHistoryPanel';
import CommentsPanel from '../components/shared/CommentsPanel';
import Breadcrumb from '../components/shared/Breadcrumb';
import PropertyManager from '../components/database/PropertyManager';
import SelectOptionsEditor from '../components/database/SelectOptionsEditor';
import { FilterBar, SortBar } from '../components/database/FilterSortBar';
import { toCheckboxBool } from '../utils/checkboxValue';
import TableView from '../components/database/TableView';
import BoardView from '../components/database/BoardView';
import CalendarView from '../components/database/CalendarView';

const VIEWS = [
  { id: 'table', label: 'Table', Icon: Table2 },
  { id: 'board', label: 'Board', Icon: Trello },
  { id: 'calendar', label: 'Calendar', Icon: Calendar },
];

// ─── Apply filters to rows ────────────────────────────────────────────────────
const applyFilters = (rows, filters, properties) => {
  if (!filters.length) return rows;
  return rows.filter(row => filters.every(fi => {
    const prop = properties.find(p => p.id === fi.propId);
    const val = String(row.cells?.[fi.propId] ?? '').toLowerCase();
    const fval = String(fi.value ?? '').toLowerCase();
    switch (fi.op) {
      case 'contains':        return val.includes(fval);
      case 'does not contain':return !val.includes(fval);
      case 'is':              return val === fval;
      case 'is not':          return val !== fval;
      case 'is empty':        return !val;
      case 'is not empty':    return !!val;
      case 'is checked':      return toCheckboxBool(row.cells?.[fi.propId]);
      case 'is not checked':  return !toCheckboxBool(row.cells?.[fi.propId]);
      case '>':  return parseFloat(val) > parseFloat(fval);
      case '<':  return parseFloat(val) < parseFloat(fval);
      case '≥':  return parseFloat(val) >= parseFloat(fval);
      case '≤':  return parseFloat(val) <= parseFloat(fval);
      case '=':  return parseFloat(val) === parseFloat(fval);
      case '≠':  return parseFloat(val) !== parseFloat(fval);
      case 'is before': return new Date(val) < new Date(fval);
      case 'is after':  return new Date(val) > new Date(fval);
      default: return true;
    }
  }));
};

// ─── Apply sorts to rows ──────────────────────────────────────────────────────
const applySorts = (rows, sorts, properties) => {
  if (!sorts.length) return rows;

  const getPropType = (propId) => properties.find(p => p.id === propId)?.type || 'text';

  const compareValues = (av, bv, type) => {
    // Empty values always sort to the bottom regardless of direction intent on type
    const aEmpty = av === undefined || av === null || av === '';
    const bEmpty = bv === undefined || bv === null || bv === '';
    if (aEmpty && bEmpty) return 0;
    if (aEmpty) return 1;
    if (bEmpty) return -1;

    switch (type) {
      case 'number':
        return (parseFloat(av) || 0) - (parseFloat(bv) || 0);
      case 'date': {
        const ad = new Date(av).getTime();
        const bd = new Date(bv).getTime();
        if (isNaN(ad) && isNaN(bd)) return 0;
        if (isNaN(ad)) return 1;
        if (isNaN(bd)) return -1;
        return ad - bd;
      }
      case 'checkbox': {
        // Unchecked (false) before checked (true) when ascending
        const an = toCheckboxBool(av) ? 1 : 0;
        const bn = toCheckboxBool(bv) ? 1 : 0;
        return an - bn;
      }
      default:
        return String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' });
    }
  };

  return [...rows].sort((a, b) => {
    for (const si of sorts) {
      const type = getPropType(si.propId);
      const av = a.cells?.[si.propId];
      const bv = b.cells?.[si.propId];
      const cmp = compareValues(av, bv, type);
      if (cmp !== 0) return si.dir === 'asc' ? cmp : -cmp;
    }
    return 0;
  });
};

// ─── Main DatabaseView ────────────────────────────────────────────────────────
const DatabaseView = () => {
  const { id: dbId } = useParams();
  const { user } = useAuth();
  const { updatePage, pages } = usePages();
  const { recordVisit } = useSidebarOrg();
  const navigate = useNavigate();

  const [database, setDatabase] = useState(null);
  const [properties, setProperties] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState('table');
  const [showAI, setShowAI] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [showProperties, setShowProperties] = useState(false);
  const [showFilter, setShowFilter] = useState(false);
  const [showSort, setShowSort] = useState(false);
  const [filters, setFilters] = useState([]);
  const [sorts, setSorts] = useState([]);
  const [editingOptions, setEditingOptions] = useState(null);
  const viewStateLoaded = useRef(false);

  useEffect(() => {
    setLoading(true);
    viewStateLoaded.current = false;
    Promise.all([
      api.get(`/pages/${dbId}`),
      api.get(`/databases/${dbId}/schema`),
      api.get(`/databases/${dbId}/rows`),
      api.get(`/databases/${dbId}/view-state`),
    ]).then(([dbRes, schemaRes, rowsRes, viewStateRes]) => {
      setDatabase(dbRes.data.data);
      setProperties(schemaRes.data.data || []);
      setRows(rowsRes.data.data || []);
      recordVisit(dbId, dbRes.data.data);
      const vs = viewStateRes.data.data;
      if (vs) {
        setActiveView(vs.active_view || 'table');
        setSorts(vs.sorts || []);
        setFilters(vs.filters || []);
      }
    }).catch(() => navigate('/home'))
      .finally(() => setLoading(false));
  }, [dbId]);

  // Persist sort/filter/view preference (debounced, skips the initial load)
  useEffect(() => {
    if (loading) return; // don't save while still loading initial state
    if (!viewStateLoaded.current) { viewStateLoaded.current = true; return; } // skip the load-triggered run

    const handle = setTimeout(() => {
      api.put(`/databases/${dbId}/view-state`, { active_view: activeView, sorts, filters })
        .catch(e => console.error(e));
    }, 600);
    return () => clearTimeout(handle);
  }, [activeView, sorts, filters, dbId, loading]);

  const handleNewRow = async () => {
    try {
      const res = await api.post(`/databases/${dbId}/rows`, { cells: {} });
      setRows(prev => [...prev, res.data.data]);
    } catch (e) { console.error(e); }
  };

  const handleCellChange = useCallback(async (rowId, propId, value) => {
    setRows(prev => prev.map(r => r.id === rowId ? { ...r, cells: { ...r.cells, [propId]: value } } : r));
    try {
      await api.patch(`/databases/${dbId}/rows/${rowId}/cells`, { [propId]: value });
    } catch (e) { console.error(e); }
  }, [dbId]);

  const handleRowClick = (rowId) => navigate(`/pages/${rowId}`);

  // Apply filters then sorts
  const visibleRows = useMemo(() => {
    const filtered = applyFilters(rows, filters, properties);
    return applySorts(filtered, sorts, properties);
  }, [rows, filters, sorts, properties]);

  if (loading) return (
    <div className="flex h-screen">
      <Sidebar />
      <div className="ml-60 flex-1 flex items-center justify-center">
        <div className="w-5 h-5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-white dark:bg-gray-950">
      <Sidebar />
      <div className="ml-60 flex-1 overflow-y-auto">
        {/* Top bar */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-3 bg-white/80 dark:bg-gray-950/80 backdrop-blur border-b border-gray-100 dark:border-gray-800">
          <div className="min-w-0">
            <Breadcrumb pages={pages} currentPage={database} />
          </div>
          <div className="flex items-center gap-1 flex-wrap">
            {/* Views */}
            {VIEWS.map(({ id, label, Icon }) => (
              <button key={id} onClick={() => setActiveView(id)}
                className={`flex items-center gap-1 px-2 py-1 text-xs rounded transition-colors
                  ${activeView === id ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'}`}>
                <Icon size={12} /> {label}
              </button>
            ))}
            <div className="w-px h-4 bg-gray-200 dark:bg-gray-700 mx-1" />
            {/* Filter */}
            <button onClick={() => { setShowFilter(v => !v); setShowSort(false); }}
              className={`flex items-center gap-1 px-2 py-1 text-xs rounded transition-colors
                ${showFilter || filters.length > 0 ? 'bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'}`}>
              <Filter size={12} /> Filter {filters.length > 0 && <span className="bg-orange-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px]">{filters.length}</span>}
            </button>
            {/* Sort */}
            <button onClick={() => { setShowSort(v => !v); setShowFilter(false); }}
              className={`flex items-center gap-1 px-2 py-1 text-xs rounded transition-colors
                ${showSort || sorts.length > 0 ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'}`}>
              <ArrowUpDown size={12} /> Sort {sorts.length > 0 && <span className="bg-blue-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px]">{sorts.length}</span>}
            </button>
            {/* Properties */}
            <button onClick={() => setShowProperties(true)}
              className="flex items-center gap-1 px-2 py-1 text-xs rounded text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">
              <Settings2 size={12} /> Properties
            </button>
            <div className="w-px h-4 bg-gray-200 dark:bg-gray-700 mx-1" />
            <button onClick={() => setShowHistory(true)}
              className="flex items-center gap-1 px-2 py-1 text-xs rounded text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">
              <History size={12} /> History
            </button>
            <button onClick={() => setShowComments(true)}
              className="flex items-center gap-1 px-2 py-1 text-xs rounded text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">
              <MessageSquare size={12} /> Comments
            </button>
            <button onClick={() => setShowAI(true)}
              className="flex items-center gap-1 px-2 py-1 text-xs rounded bg-purple-50 text-purple-600 hover:bg-purple-100 dark:bg-purple-900/30 dark:text-purple-300">
              <Sparkles size={12} /> AI
            </button>
            <button onClick={() => setShowShare(true)}
              className="flex items-center gap-1 px-2 py-1 text-xs rounded bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300">
              <Share2 size={12} /> Share
            </button>
            <button onClick={handleNewRow}
              className="flex items-center gap-1 px-3 py-1 text-xs rounded bg-blue-500 text-white hover:bg-blue-600 transition-colors">
              <Plus size={12} /> New
            </button>
          </div>
        </div>

        {/* Filter bar */}
        {(showFilter || filters.length > 0) && (
          <FilterBar properties={properties} filters={filters} setFilters={setFilters} />
        )}

        {/* Sort bar */}
        {(showSort || sorts.length > 0) && (
          <SortBar properties={properties} sorts={sorts} setSorts={setSorts} />
        )}

        {/* Views */}
        <div className="px-6 py-4">
          {activeView === 'table' && (
            <TableView rows={visibleRows} properties={properties} onCellChange={handleCellChange}
              onRowClick={handleRowClick} onNewRow={handleNewRow} onEditOptions={setEditingOptions}
              setProperties={setProperties} dbId={dbId} />
          )}
          {activeView === 'board' && (
            <BoardView rows={visibleRows} properties={properties} onCellChange={handleCellChange}
              onRowClick={handleRowClick} onNewRow={handleNewRow} />
          )}
          {activeView === 'calendar' && (
            <CalendarView rows={visibleRows} properties={properties} />
          )}
          {visibleRows.length === 0 && rows.length > 0 && (
            <p className="text-sm text-gray-400 text-center mt-8">No rows match the current filters.</p>
          )}
          {rows.length === 0 && (
            <div className="text-center mt-12 text-gray-400">
              <p className="text-sm">No rows yet.</p>
              <button onClick={handleNewRow} className="mt-2 text-xs text-blue-500 hover:underline">+ Add a row</button>
            </div>
          )}
        </div>
      </div>

      {showAI && <AIPanel pageId={dbId} blocks={[]} onClose={() => setShowAI(false)} />}
      {showShare && <ShareModal pageId={dbId} page={database} setPage={setDatabase} onClose={() => setShowShare(false)} />}
      {showComments && <CommentsPanel pageId={dbId} onClose={() => setShowComments(false)} />}
      {showHistory && (
        <VersionHistoryPanel
          pageId={dbId}
          currentBlocks={[]}
          onRestore={() => { window.location.reload(); }}
          onClose={() => setShowHistory(false)}
        />
      )}
      {showProperties && <PropertyManager dbId={dbId} properties={properties} setProperties={setProperties} onClose={() => setShowProperties(false)} />}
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

export default DatabaseView;
