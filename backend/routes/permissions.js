const express = require('express');
const { v4: uuidv4 } = require('uuid');
const Database = require('better-sqlite3');
const path = require('path');

const router = express.Router();

// Connect to database
const db = new Database(path.join(__dirname, '..', 'data', 'notion.db'));

// GET /api/pages/:id/permissions
router.get('/:id/permissions', (req, res) => {
  const { id } = req.params;

  // Verify page exists
  const page = db.prepare('SELECT id FROM pages WHERE id = ?').get(id);
  if (!page) {
    return res.status(404).json({ error: 'Page not found' });
  }

  // Get all permissions for this page
  const permissions = db.prepare(`
    SELECT pp.id, pp.page_id, pp.user_id, pp.level, u.username
    FROM page_permissions pp
    JOIN users u ON pp.user_id = u.id
    WHERE pp.page_id = ?
  `).get(id);

  res.json({ data: permissions });
});

// POST /api/pages/:id/permissions
router.post('/:id/permissions', (req, res) => {
  const { id } = req.params;
  const { user_id, level } = req.body;

  // Verify page exists
  const page = db.prepare('SELECT id FROM pages WHERE id = ?').get(id);
  if (!page) {
    return res.status(404).json({ error: 'Page not found' });
  }

  // Validate level
  const validLevels = ['view', 'comment', 'edit', 'full'];
  if (!validLevels.includes(level)) {
    return res.status(400).json({ error: 'Invalid permission level' });
  }

  // Verify user exists
  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(user_id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  // Check if permission already exists
  const existingPermission = db.prepare(`
    SELECT id FROM page_permissions WHERE page_id = ? AND user_id = ?
  `).get(id, user_id);

  let permissionId;
  if (existingPermission) {
    // Update existing permission
    permissionId = existingPermission.id;
    db.prepare(`
      UPDATE page_permissions SET level = ? WHERE id = ?
    `).run(level, permissionId);
  } else {
    // Create new permission
    permissionId = uuidv4();
    db.prepare(`
      INSERT INTO page_permissions (id, page_id, user_id, level)
      VALUES (?, ?, ?, ?)
    `).run(permissionId, id, user_id, level);
  }

  const permission = db.prepare(`
    SELECT pp.id, pp.page_id, pp.user_id, pp.level, u.username
    FROM page_permissions pp
    JOIN users u ON pp.user_id = u.id
    WHERE pp.id = ?
  `).get(permissionId);

  res.json({ data: permission });
});

module.exports = router;