import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';

const PublicPageView = () => {
  const { id } = useParams();
  const [page, setPage] = useState(null);
  const [blocks, setBlocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const base = import.meta.env.VITE_API_URL || 'http://localhost:3001';

  useEffect(() => {
    Promise.all([
      fetch(`${base}/api/public/pages/${id}`).then(r => r.json()),
      fetch(`${base}/api/public/pages/${id}/blocks`).then(r => r.json()),
    ]).then(([pageRes, blocksRes]) => {
      if (pageRes.error) throw new Error(pageRes.error);
      setPage(pageRes.data);
      setBlocks(blocksRes.data || []);
    }).catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="flex items-center justify-center h-screen text-gray-400">Loading...</div>;
  if (error) return (
    <div className="flex flex-col items-center justify-center h-screen text-gray-400">
      <p className="text-5xl mb-4">🔒</p>
      <p className="text-lg font-medium text-gray-600">Page not found or not public</p>
    </div>
  );

  const renderBlock = (block) => {
    const text = typeof block.content === 'string' ? block.content : block.content?.text || '';
    const isHtml = text.includes('<') && text.includes('>');
    const renderText = (cls) => isHtml
      ? <span dangerouslySetInnerHTML={{ __html: text }} className={cls} />
      : <span className={cls}>{text}</span>;

    switch (block.type) {
      case 'heading1': return <h1 key={block.id} className="text-3xl font-bold text-gray-900 mt-6 mb-2">{renderText('')}</h1>;
      case 'heading2': return <h2 key={block.id} className="text-2xl font-bold text-gray-800 mt-5 mb-2">{renderText('')}</h2>;
      case 'heading3': return <h3 key={block.id} className="text-xl font-semibold text-gray-700 mt-4 mb-1">{renderText('')}</h3>;
      case 'bullet': return <div key={block.id} className="flex items-start gap-2"><span className="mt-2 w-1.5 h-1.5 rounded-full bg-gray-400 shrink-0" />{renderText('text-gray-700')}</div>;
      case 'numbered': return <div key={block.id} className="flex gap-2 text-gray-700"><span className="shrink-0 text-gray-400">{block.index + 1 || '1'}.</span>{renderText('')}</div>;
      case 'checklist': return (
        <div key={block.id} className="flex items-center gap-2 text-gray-700">
          <input type="checkbox" checked={!!block.content?.checked} readOnly className="rounded" />
          <span className={block.content?.checked ? 'line-through text-gray-400' : ''}
            dangerouslySetInnerHTML={isHtml ? { __html: text } : undefined}>
            {!isHtml ? text : undefined}
          </span>
        </div>
      );
      case 'code': return <pre key={block.id} className="bg-gray-900 text-green-300 rounded p-3 text-sm font-mono my-2 overflow-x-auto">{block.content?.code || text}</pre>;
      case 'divider': return <hr key={block.id} className="my-4 border-gray-200" />;
      case 'image': return block.content?.url ? (
        <img key={block.id} src={block.content.url} alt={block.content?.caption || ''} className="max-w-full rounded my-2" />
      ) : null;
      case 'toggle': return (
        <details key={block.id} className="my-1">
          <summary className="font-medium text-gray-700 cursor-pointer">{renderText('')}</summary>
        </details>
      );
      case 'table': {
        const t = block.content && typeof block.content === 'object' ? block.content : { rows: [], hasHeader: false };
        return (
          <div key={block.id} className="my-2 overflow-x-auto border border-gray-200 rounded-lg">
            <table className="w-full border-collapse">
              {t.hasHeader && t.headerRow && (
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    {t.headerRow.cells.map((cell, i) => (
                      <th key={i} className="border-r border-gray-200 last:border-r-0 px-2 py-1.5 text-sm font-medium text-gray-800 text-left">
                        {cell}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {(t.rows || []).map((row, ri) => (
                  <tr key={row.id || ri} className="border-b border-gray-100 last:border-b-0">
                    {row.cells.map((cell, ci) => (
                      <td key={ci} className="border-r border-gray-100 last:border-r-0 px-2 py-1.5 text-sm text-gray-700">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      default: return <p key={block.id} className="text-gray-700 leading-relaxed">{renderText('')}</p>;
    }
  };

  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-3xl mx-auto px-8 py-16">
        <div className="text-5xl mb-4">{page.icon || '📄'}</div>
        <h1 className="text-4xl font-bold text-gray-900 mb-10">{page.title || 'Untitled'}</h1>
        <div className="space-y-1">{blocks.map(renderBlock)}</div>
        <div className="mt-16 pt-6 border-t border-gray-100 text-center text-xs text-gray-300">
          Made with Notion Clone
        </div>
      </div>
    </div>
  );
};

export default PublicPageView;
