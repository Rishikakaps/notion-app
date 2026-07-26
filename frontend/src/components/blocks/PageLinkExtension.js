import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import React from 'react';
import { NodeViewWrapper } from '@tiptap/react';
import { useNavigate } from 'react-router-dom';
import { FileText, Database } from 'lucide-react';

// The rendered page link chip
export const PageLinkView = ({ node }) => {
  const navigate = useNavigate();
  const { pageId, title, type } = node.attrs;
  const Icon = type === 'database' ? Database : FileText;
  const route = type === 'database' ? `/databases/${pageId}` : `/pages/${pageId}`;

  return (
    <NodeViewWrapper as="span" className="inline-block">
      <button
        onClick={() => navigate(route)}
        contentEditable={false}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 text-sm hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors border border-blue-200 dark:border-blue-800 mx-0.5"
      >
        <Icon size={11} />
        <span>{title || 'Untitled'}</span>
      </button>
    </NodeViewWrapper>
  );
};

// Tiptap node extension
const PageLink = Node.create({
  name: 'pageLink',
  group: 'inline',
  inline: true,
  atom: true,

  addAttributes() {
    return {
      pageId: { default: null },
      title: { default: '' },
      type: { default: 'page' },
    };
  },

  parseHTML() {
    return [{ tag: 'page-link' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['page-link', mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(PageLinkView);
  },
});

export default PageLink;
