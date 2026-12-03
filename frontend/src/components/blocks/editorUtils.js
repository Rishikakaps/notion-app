import DOMPurify from "dompurify";
import { getHTMLFromFragment } from "@tiptap/core";

export const safeUrl = (value, { embed = false } = {}) => {
  if (typeof value !== "string") return "";
  const url = value.trim();
  if (!url || /[\u0000-\u001f]/.test(url)) return "";
  if (url.startsWith("/") && !url.startsWith("//")) return embed ? "" : url;
  try {
    const parsed = new URL(url);
    const protocols = embed
      ? ["https:"]
      : ["https:", "http:", "mailto:", "tel:"];
    return protocols.includes(parsed.protocol) ? url : "";
  } catch {
    return "";
  }
};

export const sanitizeRichHtml = (html) =>
  DOMPurify.sanitize(typeof html === "string" ? html : "", {
    ADD_TAGS: ["page-link"],
    ADD_ATTR: ["pageid", "title", "type"],
    FORBID_TAGS: ["style", "form", "input", "iframe", "object", "embed"],
    ALLOW_DATA_ATTR: false,
  });

export const escapeHtml = (text) =>
  String(text ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
export const textOf = (content) => {
  if (typeof content === "string") return content;
  if (!content || typeof content !== "object") return "";
  return typeof content.text === "string"
    ? content.text
    : typeof content.code === "string"
      ? content.code
      : "";
};
export const plainText = (content) =>
  typeof document === "undefined"
    ? textOf(content).replace(/<[^>]*>/g, "")
    : new DOMParser().parseFromString(
        sanitizeRichHtml(textOf(content)),
        "text/html",
      ).body.textContent || "";

// IDs within copied content represent new nested blocks, table rows and columns.
// Reference targets are deliberately retained (pageId, sourceBlockId, databaseId).
export function cloneBlockContent(content) {
  if (Array.isArray(content)) return content.map(cloneBlockContent);
  if (!content || typeof content !== "object") return content;
  return Object.fromEntries(
    Object.entries(content).map(([key, value]) => [
      key,
      key === "id" ? crypto.randomUUID() : cloneBlockContent(value),
    ]),
  );
}

export function splitRichDocument(state) {
  const { from, to } = state.selection;
  return {
    before: getHTMLFromFragment(state.doc.slice(0, from).content, state.schema),
    after: getHTMLFromFragment(state.doc.slice(to).content, state.schema),
  };
}
export const isEmptyBlockStart = (state) =>
  !!state.selection.$cursor &&
  state.selection.$cursor.pos === 1 &&
  state.doc.textContent.length === 0;
