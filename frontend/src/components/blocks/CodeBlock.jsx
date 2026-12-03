import React, { useEffect, useMemo, useState } from "react";
import hljs from "highlight.js/lib/core";
import javascript from "highlight.js/lib/languages/javascript";
import typescript from "highlight.js/lib/languages/typescript";
import python from "highlight.js/lib/languages/python";
import json from "highlight.js/lib/languages/json";
import bash from "highlight.js/lib/languages/bash";
import sql from "highlight.js/lib/languages/sql";
import css from "highlight.js/lib/languages/css";
import xml from "highlight.js/lib/languages/xml";
import rust from "highlight.js/lib/languages/rust";
import go from "highlight.js/lib/languages/go";
import "highlight.js/styles/github-dark.css";
import { escapeHtml } from "./editorUtils";
for (const [name, grammar] of Object.entries({
  javascript,
  typescript,
  python,
  json,
  bash,
  sql,
  css,
  html: xml,
  rust,
  go,
}))
  hljs.registerLanguage(name, grammar);
const LANGS = [
  "plain",
  "javascript",
  "typescript",
  "python",
  "html",
  "css",
  "json",
  "bash",
  "sql",
  "rust",
  "go",
];
export default function CodeBlock({ block, onUpdate, canEdit, autoFocus }) {
  const content =
    block.content && typeof block.content === "object"
      ? block.content
      : { code: String(block.content || ""), language: "plain" };
  const [draft, setDraft] = useState(content);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  useEffect(() => setDraft(content), [block.content]);
  const code = String(content.code || "");
  const rendered = useMemo(
    () =>
      content.language !== "plain" &&
      hljs.getLanguage(content.language) &&
      code.length <= 100000
        ? hljs.highlight(code, {
            language: content.language,
            ignoreIllegals: true,
          }).value
        : escapeHtml(code),
    [code, content.language],
  );
  const save = (patch) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    return onUpdate(next);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(String(draft.code || ""));
      setCopied(true);
      setCopyError("");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopyError("Clipboard unavailable. Select and copy the code.");
    }
  };
  return (
    <figure className="my-2 overflow-hidden rounded-lg border border-gray-700 bg-gray-900 text-gray-200">
      <div className="flex items-center gap-3 bg-gray-800 px-3 py-2 text-xs">
        {canEdit ? (
          <select
            aria-label="Code language"
            value={draft.language || "plain"}
            onChange={(e) => save({ language: e.target.value })}
            className="bg-transparent"
          >
            {LANGS.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        ) : (
          <span>{content.language || "plain"}</span>
        )}
        {canEdit && (
          <label className="ml-auto flex items-center gap-1">
            <input
              type="checkbox"
              checked={draft.wrap !== false}
              onChange={(e) => save({ wrap: e.target.checked })}
            />
            Wrap
          </label>
        )}
        <button
          type="button"
          onClick={copy}
          className={canEdit ? "" : "ml-auto"}
        >
          {copied ? "Copied" : "Copy code"}
        </button>
      </div>
      {canEdit ? (
        <textarea
          aria-label="Code content"
          autoFocus={autoFocus}
          value={draft.code || ""}
          onChange={(e) => setDraft({ ...draft, code: e.target.value })}
          onBlur={() => onUpdate(draft)}
          spellCheck={false}
          rows={Math.max(
            4,
            Math.min(30, String(draft.code || "").split("\n").length),
          )}
          className="w-full resize-y bg-transparent p-3 font-mono text-sm outline-none"
          style={{ whiteSpace: draft.wrap === false ? "pre" : "pre-wrap" }}
        />
      ) : (
        <pre
          className="overflow-auto p-3 font-mono text-sm"
          style={{ whiteSpace: content.wrap === false ? "pre" : "pre-wrap" }}
        >
          <code dangerouslySetInnerHTML={{ __html: rendered }} />
        </pre>
      )}
      {canEdit ? (
        <input
          aria-label="Code caption"
          value={draft.caption || ""}
          onChange={(e) => setDraft({ ...draft, caption: e.target.value })}
          onBlur={() => onUpdate(draft)}
          placeholder="Caption…"
          className="w-full bg-transparent px-3 pb-2 text-xs text-gray-400"
        />
      ) : (
        content.caption && (
          <figcaption className="px-3 pb-2 text-xs text-gray-400">
            {content.caption}
          </figcaption>
        )
      )}
      {copyError && (
        <p role="alert" className="p-2 text-xs">
          {copyError}
        </p>
      )}
    </figure>
  );
}
