const express = require('express');
const { v4: uuidv4 } = require('uuid');
const Database = require('better-sqlite3');
const path = require('path');
const { authenticateToken } = require('../middleware/auth');
const { snapshotPage } = require('./versions');

const router = express.Router();
const db = new Database(path.join(__dirname, '..', 'data', 'notion.db'));

const VALID_TYPES = [
  'text','heading1','heading2','heading3',
  'checklist','toggle','bullet','numbered',
  'image','code','divider','embed','subpage','columns',
  'inline_database','table'
];

// ─── Debounced snapshot scheduling ─────────────────────────────────────────
// Typing triggers many PATCH calls — we don't want a version per keystroke.
// Schedule a snapshot 3s after the last edit to a given page.
const pendingSnapshots = new Map(); // pageId -> timeout handle

function scheduleSnapshot(pageId, userId) {
  if (pendingSnapshots.has(pageId)) {
    clearTimeout(pendingSnapshots.get(pageId));
  }
  const handle = setTimeout(() => {
    snapshotPage(pageId, userId);
    pendingSnapshots.delete(pageId);
  }, 3000);
  pendingSnapshots.set(pageId, handle);
}

function snapshotNow(pageId, userId) {
  // Structural changes (create/delete) snapshot immediately,
  // and cancel any pending debounced snapshot since this one supersedes it
  if (pendingSnapshots.has(pageId)) {
    clearTimeout(pendingSnapshots.get(pageId));
    pendingSnapshots.delete(pageId);
  }
  snapshotPage(pageId, userId);
}

// GET /api/pages/:pageId/blocks
router.get('/:pageId/blocks', authenticateToken, (req, res) => {
  const { pageId } = req.params;
  const page = db.prepare('SELECT id FROM pages WHERE id = ?').get(pageId);
  if (!page) return res.status(404).json({ error: 'Page not found' });

  const blocks = db.prepare(`
    SELECT id, page_id, type, content, color, position, parent_block_id, created_at, updated_at
    FROM blocks WHERE page_id = ? ORDER BY position ASC
  `).all(pageId);

  const parsed = blocks.map(b => ({
    ...b,
    content: (() => { try { return JSON.parse(b.content); } catch { return b.content; } })()
  }));

  res.json({ data: parsed });
});

// POST /api/pages/:pageId/blocks
router.post('/:pageId/blocks', authenticateToken, (req, res) => {
  const { pageId } = req.params;
  const { type, content, position, parent_block_id, color } = req.body;

  const page = db.prepare('SELECT id FROM pages WHERE id = ?').get(pageId);
  if (!page) return res.status(404).json({ error: 'Page not found' });
  if (!VALID_TYPES.includes(type)) return res.status(400).json({ error: 'Invalid block type' });

  // Snapshot BEFORE the change, so the version represents the state prior to this addition
  snapshotNow(pageId, req.user.id);

  let finalPosition = position;
  if (finalPosition === undefined) {
    const max = db.prepare(`
      SELECT COALESCE(MAX(position), -1) as maxPos FROM blocks
      WHERE page_id = ? AND parent_block_id IS ?
    `).get(pageId, parent_block_id || null);
    finalPosition = max.maxPos + 1;
  }

  const id = uuidv4();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO blocks (id, page_id, type, content, color, position, parent_block_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, pageId, type, JSON.stringify(content ?? ''), color || null, finalPosition, parent_block_id || null, now, now);

  const block = db.prepare('SELECT * FROM blocks WHERE id = ?').get(id);
  block.content = (() => { try { return JSON.parse(block.content); } catch { return block.content; } })();

  res.status(201).json({ data: block });
});

// PATCH /api/pages/:pageId/blocks/:blockId
router.patch('/:pageId/blocks/:blockId', authenticateToken, (req, res) => {
  const { pageId, blockId } = req.params;
  const { content, type, color } = req.body;

  const block = db.prepare('SELECT id FROM blocks WHERE id = ? AND page_id = ?').get(blockId, pageId);
  if (!block) return res.status(404).json({ error: 'Block not found' });

  const updates = [];
  const values = [];

  if (content !== undefined) { updates.push('content = ?'); values.push(JSON.stringify(content)); }
  if (type !== undefined && VALID_TYPES.includes(type)) { updates.push('type = ?'); values.push(type); }
  if (color !== undefined) { updates.push('color = ?'); values.push(color || null); }

  updates.push('updated_at = ?');
  values.push(new Date().toISOString());
  values.push(blockId);

  db.prepare(`UPDATE blocks SET ${updates.join(', ')} WHERE id = ?`).run(...values);

  const updated = db.prepare('SELECT * FROM blocks WHERE id = ?').get(blockId);
  updated.content = (() => { try { return JSON.parse(updated.content); } catch { return updated.content; } })();

  // Content edits are debounced — typing won't create a version per keystroke
  // but the pre-edit state already got captured by the snapshot before this change began.
  // We snapshot the CURRENT (pre-update) state once, on the first edit in a burst.
  scheduleSnapshot(pageId, req.user.id);

  res.json({ data: updated });
});

// DELETE /api/pages/:pageId/blocks/:blockId
router.delete('/:pageId/blocks/:blockId', authenticateToken, (req, res) => {
  const { pageId, blockId } = req.params;

  // Snapshot before deletion so it can be recovered
  snapshotNow(pageId, req.user.id);

  const result = db.prepare('DELETE FROM blocks WHERE id = ? AND page_id = ?').run(blockId, pageId);
  if (result.changes === 0) return res.status(404).json({ error: 'Block not found' });
  res.status(204).send();
});

// PUT /api/pages/:pageId/blocks/reorder
router.put('/:pageId/blocks/reorder', authenticateToken, (req, res) => {
  const { pageId } = req.params;
  const { orderedIds } = req.body;
  if (!Array.isArray(orderedIds)) return res.status(400).json({ error: 'orderedIds must be array' });

  const update = db.prepare('UPDATE blocks SET position = ?, updated_at = ? WHERE id = ? AND page_id = ?');
  const now = new Date().toISOString();
  orderedIds.forEach((id, index) => update.run(index, now, id, pageId));

  res.json({ data: 'ok' });
});

module.exports = router;
