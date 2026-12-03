import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import BlockEditor from "../components/blocks/BlockEditor";
import InlineDatabaseBlock from "../components/blocks/InlineDatabaseBlock";
import { DocumentProvider } from "../components/blocks/DocumentContext";
import { safeUrl } from "../components/blocks/editorUtils";

export default function PublicPageView() {
  const { id } = useParams();
  const [page, setPage] = useState(null);
  const [blocks, setBlocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setPage(null);
    setBlocks([]);
    const get = async (path) => {
      const r = await fetch(
        `${import.meta.env.VITE_API_URL || ""}/api/public${path}`,
      );
      if (!r.ok) throw new Error("Page not found or not public");
      return r.json();
    };
    Promise.all([get(`/pages/${id}`), get(`/pages/${id}/blocks`)])
      .then(([p, b]) => {
        if (active) {
          setPage(p.data);
          setBlocks(b.data || []);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);
  if (loading)
    return (
      <div className="flex min-h-screen items-center justify-center text-gray-400">
        Loading page…
      </div>
    );
  if (error || !page)
    return (
      <div className="flex min-h-screen items-center justify-center text-gray-500">
        Page not found or not public
      </div>
    );
  return (
    <DocumentProvider value={{ publicContext: true, pageId: id, blocks }}>
      <main className="min-h-screen bg-white text-gray-800 dark:bg-gray-950 dark:text-gray-200">
        {safeUrl(page.cover_url) && (
          <img
            src={safeUrl(page.cover_url)}
            alt=""
            className="max-h-72 w-full object-cover"
            style={{ objectPosition: `${page.cover_position || 50}%` }}
          />
        )}
        <article
          className={`${page.full_width ? "max-w-none" : "max-w-4xl"} mx-auto px-6 py-12`}
          style={{
            fontFamily:
              page.font === "serif"
                ? "Georgia, serif"
                : page.font === "mono"
                  ? "monospace"
                  : undefined,
            fontSize: page.small_text ? "0.875rem" : undefined,
          }}
        >
          <div className="mb-4 text-5xl">{page.icon || "📄"}</div>
          <h1 className="mb-10 text-4xl font-bold">
            {page.title || "Untitled"}
          </h1>
          {page.type === "database" ? (
            <InlineDatabaseBlock
              block={{
                id: `public-${id}`,
                content: { databaseId: id, view: "table" },
              }}
              canEdit={false}
              publicContext
              pageId={id}
            />
          ) : (
            <BlockEditor
              blocks={blocks}
              pageId={id}
              canEdit={false}
              publicContext
            />
          )}
          <footer className="mt-12 border-t border-gray-100 pt-4 text-xs text-gray-400">
            Published workspace page
          </footer>
        </article>
      </main>
    </DocumentProvider>
  );
}
