const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');

const router = express.Router();
const db = new Database(path.join(__dirname, '..', 'data', 'notion.db'));

// GET /api/public/pages/:id — no auth, only public pages
router.get('/pages/:id', (req, res) => {
  const { id } = req.params;
  const page = db.prepare(`
    SELECT id, title, type, icon, cover_url, parent_id, sharing
    FROM pages WHERE id = ? AND sharing = 'public'
  `).get(id);
  if (!page) return res.status(404).json({ error: 'Page not found or not public' });
  res.json({ data: page });
});

// GET /api/public/pages/:id/blocks — no auth, only public pages
router.get('/pages/:id/blocks', (req, res) => {
  const { id } = req.params;
  const page = db.prepare(`SELECT id FROM pages WHERE id = ? AND sharing = 'public'`).get(id);
  if (!page) return res.status(404).json({ error: 'Page not found or not public' });

  const blocks = db.prepare(`
    SELECT id, page_id, type, content, position, parent_block_id
    FROM blocks WHERE page_id = ? ORDER BY position ASC
  `).all(id);

  const parsed = blocks.map(b => ({
    ...b,
    content: (() => { try { return JSON.parse(b.content); } catch { return b.content; } })()
  }));

  res.json({ data: parsed });
});

module.exports = router;
