import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost",
});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, "navigator", {
  value: dom.window.navigator,
  configurable: true,
});
globalThis.DOMParser = dom.window.DOMParser;
globalThis.Node = dom.window.Node;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.getComputedStyle = dom.window.getComputedStyle;
const { Editor } = await import("@tiptap/core");
const { default: StarterKit } = await import("@tiptap/starter-kit");
const { default: Link } = await import("@tiptap/extension-link");
const {
  safeUrl,
  sanitizeRichHtml,
  cloneBlockContent,
  splitRichDocument,
  isEmptyBlockStart,
  plainText,
} = await import("../src/components/blocks/editorUtils.js");

const makeEditor = (html) =>
  new Editor({
    element: document.createElement("div"),
    extensions: [StarterKit.configure({ link: false }), Link],
    content: html,
  });
test("rich-text sanitizer keeps page references while rejecting executable markup", () => {
  const result = sanitizeRichHtml(
    '<p>Notes <page-link pageid="page-a" title="A" type="page"></page-link><img src=x onerror="alert(1)"><a href="javascript:alert(1)">link</a></p><script>alert(1)</script><iframe src="https://example.com"></iframe>',
  );
  assert.match(result, /page-link/);
  assert.match(result, /pageid="page-a"/);
  assert.doesNotMatch(result, /onerror|javascript:|<script|<iframe/);
});
test("media URL policy rejects executable and protocol-relative inputs", () => {
  for (const value of [
    "javascript:alert(1)",
    "data:text/html,test",
    "//evil.example/file",
    "https:\n//example.com",
    "file:///etc/passwd",
  ])
    assert.equal(safeUrl(value), "");
  assert.equal(safeUrl("/api/images/a.pdf"), "/api/images/a.pdf");
  assert.equal(
    safeUrl("https://example.com/video.mp4"),
    "https://example.com/video.mp4",
  );
  assert.equal(safeUrl("http://example.com", { embed: true }), "");
  assert.equal(safeUrl("/api/images/a.pdf", { embed: true }), "");
});
test("duplicate regenerates nested structural IDs without rewriting reference targets", () => {
  const original = {
    columns: [
      {
        id: "column",
        blocks: [
          {
            id: "nested",
            type: "synced",
            content: {
              sourcePageId: "page",
              sourceBlockId: "source",
              databaseId: "db",
            },
          },
        ],
      },
    ],
    rows: [{ id: "row", cells: ["text"] }],
  };
  const copy = cloneBlockContent(original);
  assert.notEqual(copy.columns[0].id, "column");
  assert.notEqual(copy.columns[0].blocks[0].id, "nested");
  assert.notEqual(copy.rows[0].id, "row");
  assert.deepEqual(
    copy.columns[0].blocks[0].content,
    original.columns[0].blocks[0].content,
  );
  copy.rows[0].cells[0] = "changed";
  assert.equal(original.rows[0].cells[0], "text");
});
test("Enter splits at the cursor and preserves formatted tail content", () => {
  const editor = makeEditor(
    '<p><strong>abc</strong><a href="https://example.com">def</a></p>',
  );
  editor.commands.setTextSelection(4);
  const result = splitRichDocument(editor.state);
  assert.equal(plainText(result.before), "abc");
  assert.equal(plainText(result.after), "def");
  assert.match(result.before, /strong/);
  assert.match(result.after, /href="https:\/\/example.com"/);
  editor.destroy();
});
test("splitting a selected range removes only that range", () => {
  const editor = makeEditor("<p>abcdef</p>");
  editor.commands.setTextSelection({ from: 3, to: 5 });
  const result = splitRichDocument(editor.state);
  assert.equal(plainText(result.before), "ab");
  assert.equal(plainText(result.after), "ef");
  editor.destroy();
});
test("Backspace at the start never deletes a nonempty block", () => {
  const editor = makeEditor("<p>Keep this content</p>");
  editor.commands.setTextSelection(1);
  assert.equal(isEmptyBlockStart(editor.state), false);
  editor.commands.setContent("<p></p>");
  editor.commands.setTextSelection(1);
  assert.equal(isEmptyBlockStart(editor.state), true);
  editor.destroy();
});
