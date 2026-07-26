const express = require('express');
const { v4: uuidv4 } = require('uuid');
const Database = require('better-sqlite3');
const path = require('path');
const { authenticateToken } = require('../middleware/auth');
const { snapshotPage } = require('./versions');

const router = express.Router();
const db = new Database(path.join(__dirname, '..', 'data', 'notion.db'));

// GET /api/pages — return pages visible to this user
router.get('/', authenticateToken, (req, res) => {
  const userId = req.user.id;
  const pages = db.prepare(`
    SELECT p.id, p.title, p.type, p.icon, p.cover_url, p.full_width, p.parent_id, p.sharing, p.owner_id
    FROM pages p
    WHERE p.owner_id = ?
       OR p.sharing = 'shared'
       OR p.sharing = 'public'
       OR EXISTS (
         SELECT 1 FROM page_permissions pp WHERE pp.page_id = p.id AND pp.user_id = ?
       )
    ORDER BY p.created_at ASC
  `).all(userId, userId);
  res.json({ data: pages });
});

// POST /api/pages
router.post('/', authenticateToken, (req, res) => {
  const { title, type, parent_id, icon } = req.body;
  const owner_id = req.user.id;

  if (!title) return res.status(400).json({ error: 'Title is required' });
  if (!type) return res.status(400).json({ error: 'Type is required' });

  const id = uuidv4();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO pages (id, title, type, icon, parent_id, owner_id, sharing, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'private', ?, ?)
  `).run(id, title.trim() || 'Untitled', type, icon || null, parent_id || null, owner_id, now, now);

  if (type === 'database') {
    db.prepare(`
      INSERT INTO db_properties (id, database_id, name, type, config, position)
      VALUES (?, ?, 'Name', 'text', '{}', 0)
    `).run(uuidv4(), id);
  }

  const createdPage = db.prepare(`
    SELECT id, title, type, icon, cover_url, full_width, parent_id, owner_id, sharing, created_at, updated_at
    FROM pages WHERE id = ?
  `).get(id);

  res.status(201).json({ data: createdPage });
});

// GET /api/pages/:id
router.get('/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const page = db.prepare(`
    SELECT id, title, type, icon, cover_url, full_width, parent_id, sharing, owner_id, created_at, updated_at
    FROM pages WHERE id = ?
  `).get(id);
  if (!page) return res.status(404).json({ error: 'Page not found' });
  res.json({ data: page });
});

// PATCH /api/pages/:id
router.patch('/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const { title, icon, cover_url, sharing, parent_id, full_width } = req.body;

  // Snapshot the page state before applying title/icon changes (content-affecting edits)
  if (title !== undefined || icon !== undefined) {
    snapshotPage(id, req.user.id);
  }

  const updates = [];
  const values = [];

  if (title !== undefined) { updates.push('title = ?'); values.push(title.trim() || 'Untitled'); }
  if (icon !== undefined) { updates.push('icon = ?'); values.push(icon); }
  if (cover_url !== undefined) { updates.push('cover_url = ?'); values.push(cover_url); }
  if (sharing !== undefined) {
    if (!['private', 'shared', 'public'].includes(sharing))
      return res.status(400).json({ error: 'Invalid sharing value' });
    updates.push('sharing = ?'); values.push(sharing);
  }
  if (parent_id !== undefined) { updates.push('parent_id = ?'); values.push(parent_id); }
  if (full_width !== undefined) { updates.push('full_width = ?'); values.push(full_width ? 1 : 0); }
  if (updates.length === 0) return res.status(400).json({ error: 'No fields to update' });

  updates.push('updated_at = ?');
  values.push(new Date().toISOString());
  values.push(id);

  db.prepare(`UPDATE pages SET ${updates.join(', ')} WHERE id = ?`).run(...values);

  const updatedPage = db.prepare(`
    SELECT id, title, type, icon, cover_url, full_width, parent_id, owner_id, sharing, created_at, updated_at
    FROM pages WHERE id = ?
  `).get(id);

  if (!updatedPage) return res.status(404).json({ error: 'Page not found' });
  res.json({ data: updatedPage });
});

// DELETE /api/pages/all — MUST be before /:id route
router.delete('/all', authenticateToken, (req, res) => {
  const userId = req.user.id;
  const deleteAll = db.transaction(() => {
    const pages = db.prepare('SELECT id FROM pages WHERE owner_id = ?').all(userId);
    const pageIds = pages.map(p => p.id);
    if (pageIds.length === 0) return 0;
    const placeholders = pageIds.map(() => '?').join(',');
    db.prepare(`DELETE FROM blocks WHERE page_id IN (${placeholders})`).run(...pageIds);
    db.prepare(`DELETE FROM db_rows WHERE database_id IN (${placeholders})`).run(...pageIds);
    db.prepare(`DELETE FROM db_properties WHERE database_id IN (${placeholders})`).run(...pageIds);
    const result = db.prepare('DELETE FROM pages WHERE owner_id = ?').run(userId);
    return result.changes;
  });
  const count = deleteAll();
  res.json({ data: { deleted: count } });
});

// DELETE /api/pages/:id
router.delete('/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const result = db.prepare('DELETE FROM pages WHERE id = ?').run(id);
  if (result.changes === 0) return res.status(404).json({ error: 'Page not found' });
  res.status(204).send();
});

module.exports = router;
