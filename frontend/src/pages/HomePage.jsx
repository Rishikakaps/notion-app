import React from 'react';
import { useNavigate } from 'react-router-dom';
import { usePages } from '../context/PageContext';
import { useAuth } from '../context/AuthContext';
import Sidebar from '../components/layout/Sidebar';
import { FileText, Database, Plus, Clock } from 'lucide-react';

const HomePage = () => {
  const { pages, createPage } = usePages();
  const { user } = useAuth();
  const navigate = useNavigate();

  const recent = [...pages].reverse().slice(0, 8);

  const handleNew = async (type) => {
    try {
      const page = await createPage(null, type);
      navigate(type === 'database' ? `/databases/${page.id}` : `/pages/${page.id}`);
    } catch (e) { console.error(e); }
  };

  return (
    <div className="flex h-screen bg-white dark:bg-gray-950">
      <Sidebar />
      <main className="ml-60 flex-1 overflow-y-auto px-12 py-12">
        <div className="max-w-2xl mx-auto">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-50 mb-1">
            Good day, {user?.username} 👋
          </h1>
          <p className="text-gray-400 text-sm mb-10">Your shared workspace</p>

          {/* Quick create */}
          <div className="grid grid-cols-2 gap-3 mb-12">
            <button onClick={() => handleNew('page')}
              className="flex items-center gap-3 p-4 rounded-xl border border-dashed border-gray-200 dark:border-gray-700 hover:border-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/10 transition-all group text-left">
              <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center group-hover:bg-blue-200 transition-colors">
                <FileText size={16} className="text-blue-500" />
              </div>
              <div>
                <div className="text-sm font-medium text-gray-700 dark:text-gray-300">New Page</div>
                <div className="text-xs text-gray-400">Blank document</div>
              </div>
              <Plus size={14} className="ml-auto text-gray-300 group-hover:text-blue-400" />
            </button>

            <button onClick={() => handleNew('database')}
              className="flex items-center gap-3 p-4 rounded-xl border border-dashed border-gray-200 dark:border-gray-700 hover:border-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900/10 transition-all group text-left">
              <div className="w-8 h-8 rounded-lg bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center group-hover:bg-purple-200 transition-colors">
                <Database size={16} className="text-purple-500" />
              </div>
              <div>
                <div className="text-sm font-medium text-gray-700 dark:text-gray-300">New Database</div>
                <div className="text-xs text-gray-400">Table, board, or calendar</div>
              </div>
              <Plus size={14} className="ml-auto text-gray-300 group-hover:text-purple-400" />
            </button>
          </div>

          {/* Recent */}
          {recent.length > 0 && (
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
                <Clock size={11} /> Recent
              </div>
              <div className="space-y-1">
                {recent.map(page => (
                  <button key={page.id}
                    onClick={() => navigate(page.type === 'database' ? `/databases/${page.id}` : `/pages/${page.id}`)}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-900 transition-colors text-left">
                    <span className="text-base">{page.icon || (page.type === 'database' ? '🗄️' : '📄')}</span>
                    <span className="text-sm text-gray-700 dark:text-gray-300">{page.title || 'Untitled'}</span>
                    <span className="ml-auto text-xs text-gray-300 capitalize">{page.type}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {pages.length === 0 && (
            <div className="text-center mt-20 text-gray-400">
              <p className="text-4xl mb-3">✨</p>
              <p className="text-sm">Create your first page or database above.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default HomePage;
