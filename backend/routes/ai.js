const express = require("express");
const Database = require("better-sqlite3");
const path = require("path");
const Anthropic = require("@anthropic-ai/sdk");
const { authenticateToken } = require("../middleware/auth");
const { getAccess } = require("../middleware/access");
const { blockText } = require("../utils/sanitize");

const router = express.Router();
const db = require("../db/connection").getDb();

const SYSTEM_PROMPTS = {
  summarize: "Summarize the following content concisely in 2-4 sentences.",
  rewrite:
    "Rewrite the following content to be clearer and more polished. Return only the rewritten text.",
  expand:
    "Expand the following content with more detail and examples. Return only the expanded text.",
  translate:
    "Translate the following content to English (or Spanish if already English). Return only the translation.",
  ask: "You are a helpful assistant. Answer the user's question based on the provided page context.",
};

router.post("/assist", authenticateToken, async (req, res) => {
  const { command, content, question, pageId } = req.body;

  if (!SYSTEM_PROMPTS[command]) {
    return res.status(400).json({ error: "Invalid command" });
  }

  if (!content && !question) {
    return res.status(400).json({ error: "Content or question is required" });
  }

  // For ask command, optionally load page blocks as context
  let pageContext = "";
  if (pageId && !getAccess(db, req.user.id, pageId).canRead)
    return res.status(404).json({ error: "Page not found" });
  if (!process.env.ANTHROPIC_API_KEY)
    return res
      .status(503)
      .json({
        error: "AI is optional. Configure ANTHROPIC_API_KEY to enable it.",
      });
  if (command === "ask" && pageId) {
    const blocks = db
      .prepare(
        "SELECT content FROM blocks WHERE page_id = ? ORDER BY position ASC",
      )
      .all(pageId);
    pageContext = blocks
      .map((b) => {
        try {
          return blockText(JSON.parse(b.content));
        } catch {
          return blockText(b.content);
        }
      })
      .filter(Boolean)
      .join("\n");
  }

  const userMessage =
    command === "ask"
      ? `Page context:\n${pageContext}\n\nQuestion: ${question || content}`
      : content;

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  // Set up SSE
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  try {
    const stream = client.messages.stream({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      system: SYSTEM_PROMPTS[command],
      messages: [{ role: "user", content: userMessage }],
    });

    stream.on("text", (text) => {
      res.write(`data: ${JSON.stringify({ text })}\n\n`);
    });

    stream.on("finalMessage", () => {
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    });

    stream.on("error", (err) => {
      res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
      res.end();
    });
  } catch (err) {
    res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
    res.end();
  }
});

module.exports = router;
