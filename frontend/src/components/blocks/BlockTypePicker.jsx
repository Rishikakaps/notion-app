import React, { useState, useEffect, useRef } from "react";

export const BLOCK_TYPES = [
  { type: "text", label: "Text", icon: "T", desc: "Plain paragraph" },
  { type: "heading1", label: "Heading 1", icon: "H1", desc: "Large heading" },
  { type: "heading2", label: "Heading 2", icon: "H2", desc: "Medium heading" },
  { type: "heading3", label: "Heading 3", icon: "H3", desc: "Small heading" },
  { type: "bullet", label: "Bullet list", icon: "•", desc: "Unordered list" },
  {
    type: "numbered",
    label: "Numbered list",
    icon: "1.",
    desc: "Ordered list",
  },
  { type: "checklist", label: "Checklist", icon: "☑", desc: "To-do items" },
  { type: "toggle", label: "Toggle", icon: "▶", desc: "Collapsible block" },
  { type: "subpage", label: "Page", icon: "📄", desc: "Create a sub-page" },
  { type: "code", label: "Code", icon: "<>", desc: "Code block" },
  { type: "image", label: "Image", icon: "🖼", desc: "Image from URL" },
  { type: "embed", label: "Embed", icon: "🔗", desc: "Embed a URL" },
  { type: "divider", label: "Divider", icon: "—", desc: "Horizontal rule" },
  {
    type: "columns",
    label: "Columns",
    icon: "⋮⋮",
    desc: "2-5 side by side columns",
  },
  {
    type: "inline_database",
    label: "Database",
    icon: "🗄️",
    desc: "Embed a database view",
  },
  { type: "quote", label: "Quote", icon: "❞", desc: "Quoted rich text" },
  { type: "callout", label: "Callout", icon: "💡", desc: "Highlighted note" },
  {
    type: "equation",
    label: "Equation",
    icon: "∑",
    desc: "LaTeX math equation",
  },
  {
    type: "toc",
    label: "Table of contents",
    icon: "☷",
    desc: "Links to page headings",
  },
  {
    type: "breadcrumb",
    label: "Breadcrumb",
    icon: "⌁",
    desc: "Parent page navigation",
  },
  {
    type: "file",
    label: "File",
    icon: "📎",
    desc: "Upload or link a file / PDF",
  },
  { type: "audio", label: "Audio", icon: "♪", desc: "Uploaded audio or URL" },
  { type: "video", label: "Video", icon: "▶", desc: "Uploaded video or URL" },
  {
    type: "bookmark",
    label: "Bookmark",
    icon: "🔖",
    desc: "URL with title and description",
  },
  {
    type: "synced",
    label: "Synced block",
    icon: "↔",
    desc: "Reference an existing block",
  },
  {
    type: "table",
    label: "Table",
    icon: "▦",
    desc: "Simple table with rows and columns",
  },
];

const BlockTypePicker = ({ onCreate, onClose, searchOverride }) => {
  const [search, setSearch] = useState(searchOverride ?? "");
  const ref = useRef(null);
  const inputRef = useRef(null);
  const isInline = searchOverride !== undefined; // triggered by / in editor

  useEffect(() => {
    if (searchOverride !== undefined) setSearch(searchOverride);
  }, [searchOverride]);

  useEffect(() => {
    if (!isInline) inputRef.current?.focus();
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [onClose, isInline]);

  const filtered = BLOCK_TYPES.filter(
    (b) =>
      b.label.toLowerCase().includes(search.toLowerCase()) ||
      b.type.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div
      ref={ref}
      className="w-56 bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 shadow-xl overflow-hidden"
    >
      {!isInline && (
        <div className="p-2 border-b border-gray-100 dark:border-gray-800">
          <input
            ref={inputRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search block types..."
            className="w-full text-sm bg-transparent outline-none text-gray-700 dark:text-gray-300 placeholder-gray-400"
          />
        </div>
      )}
      <div className="max-h-60 overflow-y-auto py-1">
        {filtered.length === 0 ? (
          <p className="text-xs text-gray-400 text-center py-3">No results</p>
        ) : (
          filtered.map((b) => (
            <button
              key={b.type}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onCreate(b.type);
                onClose();
              }}
              className="w-full flex items-center gap-3 px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-800 text-left transition-colors"
            >
              <span className="w-7 h-7 flex items-center justify-center rounded bg-gray-100 dark:bg-gray-800 text-xs font-mono shrink-0">
                {b.icon}
              </span>
              <div>
                <div className="text-sm text-gray-700 dark:text-gray-300 font-medium">
                  {b.label}
                </div>
                <div className="text-xs text-gray-400">{b.desc}</div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
};

export default BlockTypePicker;
