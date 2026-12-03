import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer, NodeViewWrapper } from "@tiptap/react";
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDocument } from "./DocumentContext";
import api from "../../utils/api";

export const PageLinkView = ({ node }) => {
  const navigate = useNavigate();
  const { publicContext } = useDocument();
  const pageId = node.attrs.pageId;
  const [target, setTarget] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setTarget(null);
    if (!pageId) {
      setLoading(false);
      return;
    }
    const request = publicContext
      ? fetch(
          `${import.meta.env.VITE_API_URL || ""}/api/public/pages/${encodeURIComponent(pageId)}`,
        ).then(async (r) => {
          if (!r.ok) throw new Error();
          return r.json();
        })
      : api.get(`/pages/${encodeURIComponent(pageId)}`).then((r) => r.data);
    request
      .then((r) => {
        if (active) setTarget(r.data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [pageId, publicContext]);
  const route = publicContext
    ? `/public/${pageId}`
    : target?.type === "database"
      ? `/databases/${pageId}`
      : `/pages/${pageId}`;
  return (
    <NodeViewWrapper as="span" className="inline-block">
      <button
        type="button"
        onClick={() => target && navigate(route)}
        disabled={!target}
        contentEditable={false}
        className="inline-flex items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 text-sm text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 disabled:text-gray-400"
        title={target ? "Open linked page" : "This page is unavailable"}
      >
        {target?.icon || "↗"}{" "}
        {loading ? "Loading page…" : target?.title || "Unavailable page"}
      </button>
    </NodeViewWrapper>
  );
};

const PageLink = Node.create({
  name: "pageLink",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return {
      pageId: {
        default: null,
        parseHTML: (element) =>
          element.getAttribute("pageid") ||
          element.getAttribute("data-page-id"),
      },
      title: { default: "" },
      type: { default: "page" },
    };
  },
  parseHTML() {
    return [{ tag: "page-link" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["page-link", mergeAttributes(HTMLAttributes)];
  },
  addNodeView() {
    return ReactNodeViewRenderer(PageLinkView);
  },
});
export default PageLink;
