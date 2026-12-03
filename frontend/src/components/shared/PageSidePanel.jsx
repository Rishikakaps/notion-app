import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ExternalLink, X } from "lucide-react";
import api from "../../utils/api";
import { usePages } from "../../context/PageContext";
import BlockEditor from "../blocks/BlockEditor";
import { DocumentProvider } from "../blocks/DocumentContext";
import RowProperties from "../database/RowProperties";
import { apiError, changedDatabase } from "../../utils/databaseValues";
import "../database/database.css";
export default function PageSidePanel({ pageId, onClose, mode = "side" }) {
  const navigate = useNavigate();
  const { updatePage } = usePages();
  const [page, setPage] = useState(null);
  const [blocks, setBlocks] = useState([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try {
      const [p, b] = await Promise.all([
        api.get(`/pages/${pageId}`),
        api.get(`/pages/${pageId}/blocks`),
      ]);
      setPage(p.data.data);
      setTitle(p.data.data.title);
      setBlocks(b.data.data || []);
      setError("");
    } catch (e) {
      setError(apiError(e));
    } finally {
      setLoading(false);
    }
  }, [pageId]);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);
  useEffect(() => {
    const close = (e) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, []);
  const saveTitle = async () => {
    if (!page?.access?.canEdit || title === page.title) return;
    try {
      const r = await api.patch(`/pages/${pageId}`, {
        title,
        revision: page.revision,
      });
      setPage(r.data.data);
      setTitle(r.data.data.title);
      updatePage(pageId, { title: r.data.data.title });
      changedDatabase(page.parent_id);
    } catch (e) {
      setError(apiError(e));
      setTitle(page.title);
    }
  };
  const refreshTitle = async () => {
    try {
      const p = await api.get(`/pages/${pageId}`);
      setPage(p.data.data);
      setTitle(p.data.data.title);
      updatePage(pageId, { title: p.data.data.title });
    } catch (e) {
      setError(apiError(e));
    }
  };
  return (
    <div
      className="fixed inset-0 z-50 bg-black/20"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Database item"
        className={`db-surface db-peek ${mode === "center" ? "center" : ""}`}
      >
        <header className="flex items-center justify-between pb-5">
          <button
            className="db-button"
            onClick={() => {
              navigate(`/pages/${pageId}`);
              onClose();
            }}
          >
            <ExternalLink size={13} /> Open full page
          </button>
          <button aria-label="Close item" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        {loading ? (
          <p className="db-loader">Loading page…</p>
        ) : (
          <>
            {error && (
              <p role="alert" className="db-error">
                {error}
              </p>
            )}
            {page && (
              <>
                <div className="text-3xl mb-3">{page.icon || "📄"}</div>
                {page.access?.canEdit ? (
                  <input
                    className="text-2xl font-semibold w-full border-0"
                    aria-label="Page title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onBlur={saveTitle}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                  />
                ) : (
                  <h2 className="text-2xl font-semibold">{title}</h2>
                )}
                <RowProperties
                  pageId={pageId}
                  canEdit={page.access?.canEdit}
                  onChange={refreshTitle}
                />
                <DocumentProvider
                  value={{ publicContext: false, pageId, blocks }}
                >
                  <BlockEditor
                    key={pageId}
                    blocks={blocks}
                    setBlocks={setBlocks}
                    pageId={pageId}
                    canEdit={!!page.access?.canEdit}
                  />
                </DocumentProvider>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
