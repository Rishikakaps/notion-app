import React, { useState, useEffect, useRef } from "react";
import { Image, Upload, Link, X, RefreshCw, GripVertical } from "lucide-react";
import api from "../../utils/api";
import { safeUrl } from "./editorUtils";

const DEFAULT_WIDTH = 50; // percent of container
const MIN_WIDTH = 15;
const MAX_WIDTH = 100;

const ImageBlock = ({ block, onUpdate, onDelete, canEdit, pageId }) => {
  const init =
    typeof block.content === "object" && block.content !== null
      ? block.content
      : { url: block.content ?? "", caption: "", width: DEFAULT_WIDTH };
  const [val, setVal] = useState({ width: DEFAULT_WIDTH, ...init });
  const [mode, setMode] = useState("upload");
  const [editingUrl, setEditingUrl] = useState(!init.url);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [resizing, setResizing] = useState(false);
  const fileRef = useRef(null);
  const containerRef = useRef(null);
  const startRef = useRef(null);

  useEffect(() => {
    const c =
      typeof block.content === "object" && block.content !== null
        ? block.content
        : { url: block.content ?? "", caption: "", width: DEFAULT_WIDTH };
    setVal({ width: DEFAULT_WIDTH, ...c });
    setEditingUrl(!c.url);
  }, [block.content]);

  const save = (next) => onUpdate(next);

  const handleFile = async (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    setUploading(true);
    try {
      const data = new FormData();
      data.append("file", file);
      data.append("pageId", pageId);
      data.append("page_id", pageId);
      const response = await api.post("/upload/image", data);
      const url = response.data.data.url;
      const next = { ...val, url, width: DEFAULT_WIDTH };
      setVal(next);
      save(next);
      setEditingUrl(false);
    } catch (e) {
      alert("Upload failed: " + e.message);
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  // Resize drag
  const startResize = (e) => {
    e.preventDefault();
    if (!containerRef.current) return;
    const containerWidth =
      containerRef.current.parentElement?.offsetWidth || 800;
    startRef.current = { x: e.clientX, width: val.width, containerWidth };
    setResizing(true);
    const onMove = (e) => {
      const dx = e.clientX - startRef.current.x;
      const dPercent = (dx / startRef.current.containerWidth) * 100;
      const newWidth = Math.min(
        MAX_WIDTH,
        Math.max(MIN_WIDTH, startRef.current.width + dPercent),
      );
      setVal((v) => ({ ...v, width: newWidth }));
    };
    const onUp = () => {
      setResizing(false);
      setVal((v) => {
        save(v);
        return v;
      });
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  };

  if (safeUrl(val.url) && !editingUrl) {
    return (
      <div
        ref={containerRef}
        className="my-2 group/img relative"
        style={{ width: `${val.width}%` }}
      >
        <div className="relative">
          <img
            src={safeUrl(val.url)}
            alt={val.caption || ""}
            className="w-full rounded-lg block"
          />
          {canEdit && (
            <div className="absolute top-2 right-2 opacity-0 group-hover/img:opacity-100 transition-opacity flex gap-1">
              <button
                onClick={() => setEditingUrl(true)}
                className="flex items-center gap-1 px-2 py-1 text-xs bg-black/50 hover:bg-black/70 text-white rounded"
              >
                <RefreshCw size={10} /> Change
              </button>
              <button
                onClick={onDelete}
                className="p-1 bg-black/50 hover:bg-red-500/80 text-white rounded"
              >
                <X size={11} />
              </button>
            </div>
          )}
          {/* Resize handle */}
          {canEdit && (
            <div
              onMouseDown={startResize}
              className={`absolute right-0 top-0 bottom-0 w-3 cursor-ew-resize flex items-center justify-center opacity-0 group-hover/img:opacity-100 transition-opacity ${resizing ? "opacity-100" : ""}`}
            >
              <div className="w-1 h-8 bg-blue-400 rounded-full" />
            </div>
          )}
        </div>
        {canEdit ? (
          <input
            value={val.caption || ""}
            onChange={(e) => setVal((v) => ({ ...v, caption: e.target.value }))}
            onBlur={() => save(val)}
            placeholder="Add a caption..."
            className="w-full text-sm text-center text-gray-400 mt-1 bg-transparent outline-none placeholder-gray-300"
          />
        ) : val.caption ? (
          <p className="text-sm text-center text-gray-400 mt-1">
            {val.caption}
          </p>
        ) : null}
        {/* Width indicator while resizing */}
        {resizing && (
          <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-gray-800 text-white text-xs px-2 py-0.5 rounded">
            {Math.round(val.width)}%
          </div>
        )}
      </div>
    );
  }

  if (!canEdit) return null;

  return (
    <div className="my-2 rounded-lg border-2 border-dashed border-gray-200 dark:border-gray-700 overflow-hidden">
      <div className="flex border-b border-gray-100 dark:border-gray-800">
        {["upload", "url"].map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium transition-colors capitalize
              ${mode === m ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400" : "text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800"}`}
          >
            {m === "upload" ? <Upload size={12} /> : <Link size={12} />} {m}
          </button>
        ))}
      </div>
      {mode === "upload" ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileRef.current?.click()}
          className={`p-8 text-center cursor-pointer transition-colors ${dragOver ? "bg-blue-50 dark:bg-blue-900/20" : "hover:bg-gray-50 dark:hover:bg-gray-800/50"}`}
        >
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFile(e.target.files[0])}
          />
          {uploading ? (
            <div className="flex flex-col items-center gap-2 text-blue-500">
              <div className="w-5 h-5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
              <span className="text-sm">Uploading...</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 text-gray-400">
              <Image size={24} />
              <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
                Click or drop image here
              </p>
              <p className="text-xs">PNG, JPG, GIF, WebP up to 20MB</p>
            </div>
          )}
        </div>
      ) : (
        <div className="p-4 space-y-2">
          <input
            autoFocus
            value={val.url || ""}
            onChange={(e) => setVal((v) => ({ ...v, url: e.target.value }))}
            onBlur={() => {
              if (safeUrl(val.url)) {
                setEditingUrl(false);
                save(val);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && safeUrl(val.url)) {
                setEditingUrl(false);
                save(val);
              }
            }}
            placeholder="https://..."
            className="w-full text-sm border border-gray-200 dark:border-gray-700 rounded px-3 py-2 bg-transparent outline-none focus:border-blue-400 text-gray-700 dark:text-gray-300"
          />
          <input
            value={val.caption || ""}
            onChange={(e) => setVal((v) => ({ ...v, caption: e.target.value }))}
            placeholder="Caption (optional)"
            className="w-full text-sm bg-transparent outline-none text-gray-400 placeholder-gray-300"
          />
        </div>
      )}
    </div>
  );
};

export default ImageBlock;
