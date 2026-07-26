const express = require('express');
const { v4: uuidv4 } = require('uuid');
const Database = require('better-sqlite3');
const path = require('path');
const { authenticateToken } = require('../middleware/auth');
const { sanitizeHtml } = require('../utils/sanitize');

const router = express.Router();

// Connect to database
const db = new Database(path.join(__dirname, '..', 'data', 'notion.db'));

// GET /api/pages/:id/comments
router.get('/:id/comments', authenticateToken, (req, res) => {
  const { id } = req.params;

  // Verify page exists
  const page = db.prepare('SELECT id FROM pages WHERE id = ?').get(id);
  if (!page) {
    return res.status(404).json({ error: 'Page not found' });
  }

  // Get all comments for this page, ordered by created_at ASC
  const comments = db.prepare(`
    SELECT c.id, c.page_id, c.user_id, c.content, c.created_at, u.username
    FROM comments c
    JOIN users u ON c.user_id = u.id
    WHERE c.page_id = ?
    ORDER BY c.created_at ASC
  `).all(id);

  res.json({ data: comments });
});

// POST /api/pages/:id/comments
router.post('/:id/comments', authenticateToken, (req, res) => {
  const { id } = req.params;
  const { content } = req.body;

  // Verify page exists
  const page = db.prepare('SELECT id FROM pages WHERE id = ?').get(id);
  if (!page) {
    return res.status(404).json({ error: 'Page not found' });
  }

  // Validate content
  if (!content || typeof content !== 'string' || content.trim() === '') {
    return res.status(400).json({ error: 'Content is required and cannot be empty' });
  }

  if (content.length > 5000) {
    return res.status(400).json({ error: 'Content must be less than 5000 characters' });
  }

  // Sanitize content — comments are plain text, no HTML allowed
  const sanitizedContent = sanitizeHtml(content);

  // Use the actual logged-in user, not a hardcoded placeholder
  const user_id = req.user.id;

  const commentId = uuidv4();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO comments (id, page_id, user_id, content, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(commentId, id, user_id, sanitizedContent, now);

  const createdComment = db.prepare(`
    SELECT c.id, c.page_id, c.user_id, c.content, c.created_at, u.username
    FROM comments c
    JOIN users u ON c.user_id = u.id
    WHERE c.id = ?
  `).get(commentId);

  res.status(201).json({ data: createdComment });
});

// DELETE /api/pages/:id/comments/:commentId — only the author can delete their own comment
router.delete('/:id/comments/:commentId', authenticateToken, (req, res) => {
  const { id, commentId } = req.params;

  const comment = db.prepare('SELECT id, user_id FROM comments WHERE id = ? AND page_id = ?').get(commentId, id);
  if (!comment) {
    return res.status(404).json({ error: 'Comment not found' });
  }

  if (comment.user_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only delete your own comments' });
  }

  db.prepare('DELETE FROM comments WHERE id = ?').run(commentId);
  res.status(204).send();
});

module.exports = router;
