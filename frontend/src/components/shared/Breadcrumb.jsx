import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Home, ChevronRight } from 'lucide-react';

// Shows Home / … / parent / parent / CurrentPage, collapsing long ancestor
// chains so deeply nested pages don't overflow the top bar. Used by both
// PageView and DatabaseView so the two stay visually consistent.
const COLLAPSE_AT = 3;

const Breadcrumb = ({ pages, currentPage }) => {
  const navigate = useNavigate();

  const buildChain = () => {
    if (!currentPage) return [];
    const crumbs = [];
    let current = currentPage;
    let guard = 0; // safety net against any accidental cycle in parent_id
    while (current?.parent_id && guard < 50) {
      const parent = pages.find(p => p.id === current.parent_id);
      if (!parent) break;
      crumbs.unshift(parent);
      current = parent;
      guard++;
    }
    return crumbs;
  };

  const chain = buildChain();
  const visible = chain.length > COLLAPSE_AT ? chain.slice(-2) : chain;
  const hidden = chain.length > COLLAPSE_AT ? chain.slice(0, chain.length - 2) : [];

  const go = (crumb) => navigate(crumb.type === 'database' ? `/databases/${crumb.id}` : `/pages/${crumb.id}`);

  return (
    <div className="flex items-center gap-1 text-sm text-gray-400 min-w-0 truncate">
      <button onClick={() => navigate('/home')} title="Home"
        className="flex items-center shrink-0 hover:text-gray-600 dark:hover:text-gray-300 transition-colors">
        <Home size={13} />
      </button>
      <ChevronRight size={12} className="shrink-0 text-gray-300" />

      {hidden.length > 0 && (
        <>
          <span className="shrink-0 cursor-default" title={hidden.map(c => c.title || 'Untitled').join(' / ')}>…</span>
          <ChevronRight size={12} className="shrink-0 text-gray-300" />
        </>
      )}

      {visible.map(crumb => (
        <React.Fragment key={crumb.id}>
          <button onClick={() => go(crumb)} title={crumb.title || 'Untitled'}
            className="shrink-0 hover:text-gray-600 dark:hover:text-gray-300 transition-colors truncate max-w-[140px]">
            {crumb.icon && <span className="mr-1">{crumb.icon}</span>}
            {crumb.title || 'Untitled'}
          </button>
          <ChevronRight size={12} className="shrink-0 text-gray-300" />
        </React.Fragment>
      ))}

      <span className="text-gray-700 dark:text-gray-200 font-medium truncate max-w-[220px]"
        title={currentPage?.title || 'Untitled'}>
        {currentPage?.icon && <span className="mr-1">{currentPage.icon}</span>}
        {currentPage?.title || 'Untitled'}
      </span>
    </div>
  );
};

export default Breadcrumb;
