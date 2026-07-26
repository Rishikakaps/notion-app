const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();
const db = new Database(path.join(__dirname, '..', 'data', 'notion.db'));

// Pages visible to a user: owned, shared, public, or explicitly permissioned.
// Mirrors the visibility rule in routes/pages.js GET /.
const VISIBILITY_SQL = `
  (p.owner_id = @userId
    OR p.sharing = 'shared'
    OR p.sharing = 'public'
    OR EXISTS (SELECT 1 FROM page_permissions pp WHERE pp.page_id = p.id AND pp.user_id = @userId))
`;

const stripHtml = (s) => (typeof s === 'string' ? s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '');

// Pull the most relevant snippet of text out of a block's content, whatever shape it is.
const blockText = (content) => {
  if (!content) return '';
  if (typeof content === 'string') return stripHtml(content);
  if (typeof content === 'object') {
    if (content.text) return stripHtml(content.text);
    if (content.code) return content.code;
    if (content.url) return content.url;
    if (content.caption) return stripHtml(content.caption);
    if (Array.isArray(content.rows)) {
      // table block — join cell text
      return content.rows.map(r => (Array.isArray(r) ? r.join(' ') : '')).join(' ');
    }
  }
  return '';
};

const snippetAround = (text, term, radius = 50) => {
  const lower = text.toLowerCase();
  const idx = lower.indexOf(term.toLowerCase());
  if (idx === -1) return text.slice(0, radius * 2);
  const start = Math.max(0, idx - radius);
  const end = Math.min(text.length, idx + term.length + radius);
  return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
};

// GET /api/search?q=term
router.get('/', authenticateToken, (req, res) => {
  const userId = req.user.id;
  const q = (req.query.q || '').trim();
  if (q.length < 1) return res.json({ data: { pages: [], blocks: [], rows: [] } });

  const like = `%${q}%`;

  // ── Pages & databases matching by title ──────────────────────────────────
  const pages = db.prepare(`
    SELECT p.id, p.title, p.icon, p.type
    FROM pages p
    WHERE ${VISIBILITY_SQL} AND p.title LIKE @like
    ORDER BY p.updated_at DESC
    LIMIT 20
  `).all({ userId, like });

  // ── Block content matches ─────────────────────────────────────────────────
  const blockCandidates = db.prepare(`
    SELECT b.id, b.page_id, b.content, p.title as page_title, p.icon as page_icon, p.type as page_type
    FROM blocks b
    JOIN pages p ON b.page_id = p.id
    WHERE ${VISIBILITY_SQL} AND b.content LIKE @like
    ORDER BY b.updated_at DESC
    LIMIT 200
  `).all({ userId, like });

  const blocks = [];
  for (const b of blockCandidates) {
    if (blocks.length >= 20) break;
    let parsed;
    try { parsed = JSON.parse(b.content); } catch { parsed = b.content; }
    const text = blockText(parsed);
    if (!text || !text.toLowerCase().includes(q.toLowerCase())) continue;
    blocks.push({
      id: b.id,
      pageId: b.page_id,
      pageTitle: b.page_title || 'Untitled',
      pageIcon: b.page_icon,
      pageType: b.page_type,
      snippet: snippetAround(text, q),
    });
  }

  // ── Database row / property value matches ─────────────────────────────────
  // Rows are themselves pages (r.page_id), but visibility for row data follows
  // the parent database's page — matching how row cells are already readable
  // by any authenticated user via the database routes.
  const rowCandidates = db.prepare(`
    SELECT r.id as row_id, r.page_id as row_page_id, r.database_id, r.cells,
           dbp.title as database_title, dbp.icon as database_icon,
           rp.title as row_title, rp.icon as row_icon
    FROM db_rows r
    JOIN pages dbp ON r.database_id = dbp.id
    JOIN pages rp ON r.page_id = rp.id
    WHERE dbp.id IN (SELECT p.id FROM pages p WHERE ${VISIBILITY_SQL})
      AND r.cells LIKE @like
    ORDER BY r.position ASC
    LIMIT 200
  `).all({ userId, like });

  const rows = [];
  if (rowCandidates.length > 0) {
    // Build a property-id -> name lookup across the involved databases
    const dbIds = [...new Set(rowCandidates.map(r => r.database_id))];
    const placeholders = dbIds.map(() => '?').join(',');
    const propRows = db.prepare(`SELECT id, database_id, name FROM db_properties WHERE database_id IN (${placeholders})`).all(...dbIds);
    const propNameById = Object.fromEntries(propRows.map(p => [p.id, p.name]));

    for (const r of rowCandidates) {
      if (rows.length >= 20) break;
      let cells;
      try { cells = JSON.parse(r.cells || '{}'); } catch { cells = {}; }
      let matchPropName = null, matchText = null;
      for (const [propId, val] of Object.entries(cells)) {
        const s = Array.isArray(val) ? val.join(' ') : String(val ?? '');
        if (s.toLowerCase().includes(q.toLowerCase())) {
          matchPropName = propNameById[propId] || 'Property';
          matchText = s;
          break;
        }
      }
      if (!matchText) continue;
      rows.push({
        rowId: r.row_id,
        pageId: r.row_page_id,
        rowTitle: r.row_title || 'Untitled',
        rowIcon: r.row_icon,
        databaseId: r.database_id,
        databaseTitle: r.database_title || 'Untitled',
        databaseIcon: r.database_icon,
        propertyName: matchPropName,
        snippet: snippetAround(matchText, q),
      });
    }
  }

  res.json({ data: { pages, blocks, rows } });
});

module.exports = router;
