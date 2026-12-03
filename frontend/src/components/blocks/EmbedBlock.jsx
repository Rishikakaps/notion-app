import React, { useState, useEffect } from "react";
import { Link } from "lucide-react";
import { safeUrl } from "./editorUtils";

const EmbedBlock = ({ block, onUpdate, onDelete, canEdit }) => {
  const init =
    typeof block.content === "object" && block.content !== null
      ? block.content
      : { url: block.content ?? "" };
  const [val, setVal] = useState(init);
  const [editingUrl, setEditingUrl] = useState(!init.url);

  useEffect(() => {
    const c =
      typeof block.content === "object" && block.content !== null
        ? block.content
        : { url: block.content ?? "" };
    setVal(c);
    setEditingUrl(!c.url);
  }, [block.content]);

  const save = (next) => {
    if (!next.url || safeUrl(next.url, { embed: true })) onUpdate(next);
  };
  const embedUrl = safeUrl(val.url, { embed: true });

  return (
    <div className="my-2">
      {embedUrl && !editingUrl ? (
        <div className="group relative rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700">
          <iframe
            src={embedUrl}
            title="embed"
            className="w-full h-64 border-0"
            sandbox="allow-scripts allow-forms allow-popups"
            referrerPolicy="no-referrer"
          />
          {canEdit && (
            <button
              onClick={() => setEditingUrl(true)}
              className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 bg-black/50 text-white text-xs px-2 py-1 rounded"
            >
              Change URL
            </button>
          )}
        </div>
      ) : canEdit ? (
        <div className="border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-2">
          <div className="flex items-center gap-2 text-gray-400">
            <Link size={16} />
            <span className="text-sm">Embed URL</span>
          </div>
          <input
            value={val.url}
            onChange={(e) => setVal({ url: e.target.value })}
            onBlur={() => {
              if (val.url) setEditingUrl(false);
              save(val);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                setEditingUrl(false);
                save(val);
              }
            }}
            placeholder="https://..."
            autoFocus
            className="w-full text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded px-2 py-1 outline-none focus:border-blue-400 text-gray-700 dark:text-gray-300"
          />
        </div>
      ) : (
        <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 text-gray-400 text-sm text-center">
          No embed
        </div>
      )}
    </div>
  );
};
export default EmbedBlock;
