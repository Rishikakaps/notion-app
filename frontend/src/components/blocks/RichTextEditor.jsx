import React, { useEffect, useRef, useState, useCallback } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import Highlight from "@tiptap/extension-highlight";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Code,
  Link as LinkIcon,
  Highlighter,
  X,
} from "lucide-react";
import PageLink from "./PageLinkExtension.jsx";
import PageMention from "./PageMention";
import BlockTypePicker from "./BlockTypePicker";
import {
  safeUrl,
  sanitizeRichHtml,
  splitRichDocument,
  isEmptyBlockStart,
} from "./editorUtils";

// ─── Floating toolbar ─────────────────────────────────────────────────────────
const FloatingToolbar = ({ editor }) => {
  const [show, setShow] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (!editor) return;
    const update = () => {
      const { from, to } = editor.state.selection;
      if (from === to) {
        setShow(false);
        return;
      }
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) {
        setShow(false);
        return;
      }
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      setPos({
        top: rect.top - 44,
        left: Math.max(8, rect.left + rect.width / 2 - 120),
      });
      setShow(true);
    };
    editor.on("selectionUpdate", update);
    editor.on("blur", () => setTimeout(() => setShow(false), 150));
    return () => editor.off("selectionUpdate", update);
  }, [editor]);

  if (!show || !editor) return null;

  const btn = (active, onClick, Icon, title) => (
    <button
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      title={title}
      className={`p-1.5 rounded transition-colors ${active ? "bg-white/20 text-white" : "text-gray-200 hover:bg-white/10"}`}
    >
      <Icon size={13} />
    </button>
  );

  const setLink = () => {
    const url = prompt("Enter URL:");
    if (safeUrl(url))
      editor
        .chain()
        .focus()
        .setLink({ href: safeUrl(url) })
        .run();
  };

  return (
    <div
      style={{ position: "fixed", top: pos.top, left: pos.left, zIndex: 1000 }}
      className="flex items-center gap-0.5 bg-gray-900 rounded-lg shadow-xl px-1.5 py-1 border border-gray-700"
    >
      {btn(
        editor.isActive("bold"),
        () => editor.chain().focus().toggleBold().run(),
        Bold,
        "Bold (Ctrl+B)",
      )}
      {btn(
        editor.isActive("italic"),
        () => editor.chain().focus().toggleItalic().run(),
        Italic,
        "Italic (Ctrl+I)",
      )}
      {btn(
        editor.isActive("underline"),
        () => editor.chain().focus().toggleUnderline().run(),
        UnderlineIcon,
        "Underline (Ctrl+U)",
      )}
      {btn(
        editor.isActive("code"),
        () => editor.chain().focus().toggleCode().run(),
        Code,
        "Inline code",
      )}
      {btn(
        editor.isActive("highlight"),
        () => editor.chain().focus().toggleHighlight().run(),
        Highlighter,
        "Highlight",
      )}
      <div className="w-px h-4 bg-gray-600 mx-0.5" />
      {btn(editor.isActive("link"), setLink, LinkIcon, "Link")}
      {editor.isActive("link") &&
        btn(
          false,
          () => editor.chain().focus().unsetLink().run(),
          X,
          "Remove link",
        )}
    </div>
  );
};

// ─── Main editor ──────────────────────────────────────────────────────────────
// Matches a markdown table separator row, e.g. "| --- | --- | --- |" or "|---|---|"
// Requires at least 2 columns (2+ pipe-delimited dash groups) to avoid false positives
// on things like "| text" or simple horizontal rules.
const TABLE_TRIGGER_RE = /^\|(?:\s*:?-{2,}:?\s*\|){2,}$/;

const RichTextEditor = ({
  content = "",
  placeholder = "Type / for commands, @ to link a page",
  onUpdate,
  onEnter,
  onDelete,
  onSlashCommand, // called with block type when / command selected
  onTableTrigger, // called when markdown table separator pattern is detected
  canEdit = true,
  className = "",
  editorClass = "text-gray-700 dark:text-gray-300 outline-none min-h-[1.5rem]",
  autoFocus = false,
}) => {
  const [mention, setMention] = useState(null);
  const [slashMenu, setSlashMenu] = useState(null); // { pos }
  const mentionStartPos = useRef(null);
  const slashStartPos = useRef(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: false,
        underline: false,
        heading: false,
        bulletList: false,
        orderedList: false,
        listItem: false,
        blockquote: false,
        horizontalRule: false,
        codeBlock: false,
      }),
      Underline,
      Highlight,
      Link.configure({
        openOnClick: !canEdit,
        autolink: true,
        protocols: ["http", "https", "mailto", "tel"],
        validate: (href) => !!safeUrl(href),
      }),
      Placeholder.configure({ placeholder }),
      PageLink,
    ],
    content: sanitizeRichHtml(content),
    editable: canEdit,
    autofocus: autoFocus ? "end" : false,
    onUpdate: ({ editor }) => {
      onUpdate?.(editor.getHTML());
      checkTriggers(editor);
    },
    editorProps: {
      handleKeyDown: (view, event) => {
        // Let PageMention and SlashMenu handle their keys
        if (mention || slashMenu) {
          if (["ArrowDown", "ArrowUp", "Enter"].includes(event.key))
            return true;
          if (event.key === "Escape") {
            setMention(null);
            mentionStartPos.current = null;
            setSlashMenu(null);
            slashStartPos.current = null;
            return true;
          }
        }
        if (
          event.key === "Enter" &&
          !event.shiftKey &&
          !mention &&
          !slashMenu
        ) {
          const { $from } = view.state.selection;
          if ($from.parent.isTextblock) {
            // Check if the current line's plain text matches a markdown table separator
            const plainText = view.state.doc.textContent.trim();
            if (TABLE_TRIGGER_RE.test(plainText) && onTableTrigger) {
              const colCount = plainText
                .split("|")
                .filter((s) => s.trim() !== "").length;
              onTableTrigger(colCount);
              return true;
            }
            if (!onEnter) return false;
            onEnter(splitRichDocument(view.state));
            return true;
          }
        }
        if (event.key === "Backspace") {
          if (isEmptyBlockStart(view.state) && onDelete) {
            onDelete();
            return true;
          }
        }
        return false;
      },
      attributes: { class: editorClass },
    },
  });

  const getCaretPos = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return { top: 100, left: 100 };
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    return { top: rect.bottom + 4, left: rect.left };
  };

  const checkTriggers = useCallback((ed) => {
    const { state } = ed;
    const { from } = state.selection;
    const text = state.doc.textBetween(Math.max(0, from - 50), from, "");

    // Start triggers only at a text boundary, never inside email/URL text.
    const reference = text.match(/(?:^|[\s(])(@|\[\[|\+)([^\n@\[\]]{0,60})$/);
    const slash = text.match(/(?:^|\s)\/([^\s/]*)$/);
    if (reference) {
      const query = reference[2];
      slashStartPos.current = null;
      setSlashMenu(null);
      mentionStartPos.current = from - query.length - reference[1].length;
      setMention({ query, pos: getCaretPos() });
      return;
    }
    if (slash) {
      mentionStartPos.current = null;
      setMention(null);
      slashStartPos.current = from - slash[1].length - 1;
      setSlashMenu({ query: slash[1], pos: getCaretPos() });
      return;
    }

    // No trigger active
    setMention(null);
    mentionStartPos.current = null;
    setSlashMenu(null);
    slashStartPos.current = null;
  }, []);

  const insertPageLink = useCallback(
    (page) => {
      if (!editor || mentionStartPos.current === null) return;
      const { from } = editor.state.selection;
      editor
        .chain()
        .focus()
        .deleteRange({ from: mentionStartPos.current, to: from })
        .insertContent({
          type: "pageLink",
          attrs: {
            pageId: page.id,
            title: page.title || "Untitled",
            type: page.type,
          },
        })
        .run();
      setMention(null);
      mentionStartPos.current = null;
    },
    [editor],
  );

  const handleSlashSelect = useCallback(
    (type) => {
      if (!editor || slashStartPos.current === null) return;
      const { from } = editor.state.selection;
      // Delete the /query text
      editor
        .chain()
        .focus()
        .deleteRange({ from: slashStartPos.current, to: from })
        .run();
      setSlashMenu(null);
      slashStartPos.current = null;
      // Tell parent to create a new block of this type
      onSlashCommand?.(type);
    },
    [editor, onSlashCommand],
  );

  useEffect(() => {
    if (!editor) return;
    const current = editor.getHTML();
    const incoming = sanitizeRichHtml(content);
    if (current !== incoming && !(current === "<p></p>" && !incoming)) {
      editor.commands.setContent(incoming, { emitUpdate: false });
    }
  }, [content, editor]);

  useEffect(() => {
    editor?.setEditable(canEdit);
  }, [editor, canEdit]);
  useEffect(() => {
    if (autoFocus) editor?.commands.focus("end");
  }, [editor, autoFocus]);

  return (
    <div className={`relative ${className}`}>
      {canEdit && <FloatingToolbar editor={editor} />}
      <EditorContent editor={editor} />
      {mention && (
        <PageMention
          query={mention.query}
          position={mention.pos}
          onSelect={insertPageLink}
          onClose={() => {
            setMention(null);
            mentionStartPos.current = null;
          }}
        />
      )}
      {slashMenu && (
        <div
          style={{
            position: "fixed",
            top: slashMenu.pos.top,
            left: slashMenu.pos.left,
            zIndex: 1000,
          }}
        >
          <BlockTypePicker
            searchOverride={slashMenu.query}
            onCreate={handleSlashSelect}
            onClose={() => {
              setSlashMenu(null);
              slashStartPos.current = null;
            }}
          />
        </div>
      )}
    </div>
  );
};

export default RichTextEditor;
