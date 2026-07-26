const express = require('express');
const { v4: uuidv4 } = require('uuid');
const Database = require('better-sqlite3');
const path = require('path');
const { authenticateToken } = require('../middleware/auth');
const { sanitizeHtml } = require('../utils/sanitize');

const router = express.Router();

// Connect to database
const db = new Database(path.join(__dirname, '..', 'data', 'notion.db'));

// ─── Rollup computation ─────────────────────────────────────────────────────
// A rollup reads through a relation property (an array of related row IDs
// stored on the row itself) and aggregates a property from those related
// rows. Rollup values are never stored — always computed fresh on read.
function computeRollupValue(relatedRowIds, targetPropertyId, aggregation) {
  const ids = Array.isArray(relatedRowIds) ? relatedRowIds : [];

  if (aggregation === 'count') return ids.length;
  if (ids.length === 0) return aggregation === 'values' ? [] : null;
  if (!targetPropertyId) return null;

  const placeholders = ids.map(() => '?').join(',');
  const relatedRows = db.prepare(`SELECT cells FROM db_rows WHERE id IN (${placeholders})`).all(...ids);
  const values = relatedRows
    .map(r => { try { return JSON.parse(r.cells || '{}')[targetPropertyId]; } catch { return undefined; } })
    .filter(v => v !== undefined && v !== null && v !== '');

  switch (aggregation) {
    case 'sum':     return values.reduce((s, v) => s + (parseFloat(v) || 0), 0);
    case 'average': return values.length ? values.reduce((s, v) => s + (parseFloat(v) || 0), 0) / values.length : 0;
    case 'values':  return values;
    default:        return null;
  }
}

// GET /api/databases/:id/schema
router.get('/:id/schema', authenticateToken, (req, res) => {
  const { id } = req.params;

  // Verify database exists
  const database = db.prepare(`
    SELECT id FROM pages WHERE id = ? AND type = 'database'
  `).get(id);

  if (!database) {
    return res.status(404).json({ error: 'Database not found' });
  }

  // Get all properties for this database, ordered by position
  const properties = db.prepare(`
    SELECT id, database_id, name, type, config, position
    FROM db_properties
    WHERE database_id = ?
    ORDER BY position ASC
  `).all(id);

  const parsed = properties.map(p => ({
    ...p,
    config: (() => { try { return JSON.parse(p.config); } catch { return {}; } })()
  }));

  res.json({ data: parsed });
});

// POST /api/databases/:id/properties
router.post('/:id/properties', authenticateToken, (req, res) => {
  const { id } = req.params;
  const { name, type, config } = req.body;

  // Verify database exists
  const database = db.prepare(`
    SELECT id FROM pages WHERE id = ? AND type = 'database'
  `).get(id);

  if (!database) {
    return res.status(404).json({ error: 'Database not found' });
  }

  // Validate property type
  const validTypes = [
    'text', 'number', 'checkbox', 'select', 'multi_select', 'multiselect',
    'date', 'person', 'url', 'formula', 'relation', 'rollup'
  ];

  if (!validTypes.includes(type)) {
    return res.status(400).json({ error: 'Invalid property type' });
  }

  // Sanitize name
  const sanitizedName = sanitizeHtml(name);

  // Validate config based on type
  let validatedConfig = config || {};
  if (type === 'select' || type === 'multiselect') {
    if (!validatedConfig.options || !Array.isArray(validatedConfig.options)) {
      validatedConfig.options = [];
    }
  } else if (type === 'relation') {
    if (!validatedConfig.targetDatabaseId) {
      return res.status(400).json({ error: 'Relation property requires targetDatabaseId in config' });
    }
  } else if (type === 'rollup') {
    if (!validatedConfig.relationPropertyId || !validatedConfig.targetPropertyId || !validatedConfig.aggregation) {
      return res.status(400).json({ error: 'Rollup property requires relationPropertyId, targetPropertyId, and aggregation in config' });
    }
    if (!['count', 'sum', 'average', 'values'].includes(validatedConfig.aggregation)) {
      return res.status(400).json({ error: 'Invalid aggregation type for rollup' });
    }
  }

  const propId = uuidv4();
  const position = 0;

  let createdProperty;
  try {
    const stmt = db.prepare(`
      INSERT INTO db_properties (id, database_id, name, type, config, position)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      propId,
      id, // database_id (the page id param)
      sanitizedName,
      type,
      JSON.stringify(validatedConfig),
      position
    );

    createdProperty = db.prepare(`
      SELECT id, database_id, name, type, config, position
      FROM db_properties
      WHERE id = ?
    `).get(propId);

    createdProperty.config = JSON.parse(createdProperty.config);
  } catch (err) {
    console.error('Failed to create property:', err.message, { id, name, type, config: validatedConfig });
    return res.status(500).json({ error: `Database error: ${err.message}` });
  }

  res.status(201).json({ data: createdProperty });
});

// PATCH /api/databases/:id/properties/:propId
router.patch('/:id/properties/:propId', authenticateToken, (req, res) => {
  const { id, propId } = req.params;
  const { name, config, position } = req.body;

  // Verify database exists
  const database = db.prepare(`
    SELECT id FROM pages WHERE id = ? AND type = 'database'
  `).get(id);

  if (!database) {
    return res.status(404).json({ error: 'Database not found' });
  }

  // Verify property exists and belongs to database
  const property = db.prepare(`
    SELECT id FROM db_properties WHERE id = ? AND database_id = ?
  `).get(propId, id);

  if (!property) {
    return res.status(404).json({ error: 'Property not found' });
  }

  // Build update query dynamically
  const updates = [];
  const values = [];

  if (name !== undefined) {
    // Sanitize name
    const sanitizedName = sanitizeHtml(name);
    updates.push('name = ?');
    values.push(sanitizedName);
  }

  if (config !== undefined) {
    // Validate config based on property type (we'd need to fetch the property type)
    // For simplicity, we'll just parse and re-stringify
    let validatedConfig = config;
    if (typeof validatedConfig === 'object') {
      validatedConfig = JSON.stringify(validatedConfig);
    }
    updates.push('config = ?');
    values.push(validatedConfig);
  }

  if (position !== undefined) {
    updates.push('position = ?');
    values.push(position);
  }

  if (updates.length === 0) {
    return res.status(400).json({ error: 'No valid fields to update' });
  }

  // Add blockId for WHERE clause
  values.push(propId);

  const query = `UPDATE db_properties SET ${updates.join(', ')} WHERE id = ?`;
  const result = db.prepare(query).run(...values);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'Property not found' });
  }

  const updatedProperty = db.prepare(`
    SELECT id, database_id, name, type, config, position
    FROM db_properties
    WHERE id = ?
  `).get(propId);

  // Parse config back from JSON string for response
  updatedProperty.config = JSON.parse(updatedProperty.config);

  res.json({ data: updatedProperty });
});

// DELETE /api/databases/:id/properties/:propId
router.delete('/:id/properties/:propId', authenticateToken, (req, res) => {
  const { id, propId } = req.params;

  // Verify database exists
  const database = db.prepare(`
    SELECT id FROM pages WHERE id = ? AND type = 'database'
  `).get(id);

  if (!database) {
    return res.status(404).json({ error: 'Database not found' });
  }

  // Verify property exists and belongs to database
  const property = db.prepare(`
    SELECT id FROM db_properties WHERE id = ? AND database_id = ?
  `).get(propId, id);

  if (!property) {
    return res.status(404).json({ error: 'Property not found' });
  }

  // Delete property and all its db_cells rows (FK cascade will handle this)
  const result = db.prepare('DELETE FROM db_properties WHERE id = ?').run(propId);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'Property not found' });
  }

  res.status(204).send();
});

// GET /api/databases/:id/rows
router.get('/:id/rows', authenticateToken, (req, res) => {
  const { id } = req.params;
  const database = db.prepare(`SELECT id FROM pages WHERE id = ? AND type = 'database'`).get(id);
  if (!database) return res.status(404).json({ error: 'Database not found' });

  const rows = db.prepare(`
    SELECT r.id, r.database_id, r.page_id, r.cells, r.position, r.created_at, p.title as page_title
    FROM db_rows r
    JOIN pages p ON r.page_id = p.id
    WHERE r.database_id = ?
    ORDER BY r.position ASC
  `).all(id);

  const parsed = rows.map(row => ({
    ...row,
    cells: (() => { try { return JSON.parse(row.cells || '{}'); } catch { return {}; } })()
  }));

  // Compute rollup properties fresh on every read — read-through relations,
  // never stored raw, so they can never go stale.
  const properties = db.prepare(`SELECT id, type, config FROM db_properties WHERE database_id = ?`).all(id)
    .map(p => ({ ...p, config: (() => { try { return JSON.parse(p.config); } catch { return {}; } })() }));
  const rollupProps = properties.filter(p => p.type === 'rollup');

  for (const rp of rollupProps) {
    const relationProp = properties.find(p => p.id === rp.config?.relationPropertyId && p.type === 'relation');
    for (const row of parsed) {
      if (!relationProp) { row.cells[rp.id] = null; continue; }
      const relatedIds = Array.isArray(row.cells[relationProp.id]) ? row.cells[relationProp.id] : [];
      row.cells[rp.id] = computeRollupValue(relatedIds, rp.config?.targetPropertyId, rp.config?.aggregation);
    }
  }

  res.json({ data: parsed });
});

// POST /api/databases/:id/rows
router.post('/:id/rows', authenticateToken, (req, res) => {
  const { id } = req.params;

  // Verify database exists
  const database = db.prepare(`
    SELECT id FROM pages WHERE id = ? AND type = 'database'
  `).get(id);

  if (!database) {
    return res.status(404).json({ error: 'Database not found' });
  }

  const owner_id = req.user.id;

  // Create a new page (type='page', parent_id = database id, owner_id = req.user.id, title='Untitled')
  const pageId = uuidv4();
  const now = new Date().toISOString();

  const pageStmt = db.prepare(`
    INSERT INTO pages (id, title, type, icon, cover_url, parent_id, owner_id, sharing, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  pageStmt.run(
    pageId,
    'Untitled',
    'page',
    null, // icon
    null, // cover_url
    id, // parent_id (database id)
    owner_id,
    'private', // sharing
    now,
    now
  );

  // Create db_rows entry linking database to new page
  const rowId = uuidv4();
  const position = 0; // We'll add to the end - could calculate max position

  db.prepare(`
    INSERT INTO db_rows (id, database_id, page_id, cells, position, created_at, updated_at)
    VALUES (?, ?, ?, '{}', ?, ?, ?)
  `).run(rowId, id, pageId, position, now, now);

  res.status(201).json({ data: {
    id: rowId, database_id: id, page_id: pageId,
    page_title: 'Untitled', position, created_at: now, cells: {}
  }});
});

// PATCH /api/databases/:id/rows/:rowId/cells
router.patch('/:id/rows/:rowId/cells', authenticateToken, (req, res) => {
  const { id, rowId } = req.params;
  const cellUpdates = { ...req.body };

  const row = db.prepare(`SELECT id, cells FROM db_rows WHERE id = ? AND database_id = ?`).get(rowId, id);
  if (!row) return res.status(404).json({ error: 'Row not found' });

  // Rollup values are computed read-through relations — never accept a direct write
  const rollupPropIds = db.prepare(`SELECT id FROM db_properties WHERE database_id = ? AND type = 'rollup'`).all(id).map(p => p.id);
  rollupPropIds.forEach(pid => delete cellUpdates[pid]);

  const existing = (() => { try { return JSON.parse(row.cells || '{}'); } catch { return {}; } })();
  const merged = { ...existing, ...cellUpdates };
  const now = new Date().toISOString();

  db.prepare(`UPDATE db_rows SET cells = ?, updated_at = ? WHERE id = ?`)
    .run(JSON.stringify(merged), now, rowId);

  // Also update the page title if Name property changed
  const firstPropId = Object.keys(cellUpdates)[0];
  if (firstPropId && cellUpdates[firstPropId] && typeof cellUpdates[firstPropId] === 'string') {
    const prop = db.prepare(`SELECT position FROM db_properties WHERE id = ? AND database_id = ?`).get(firstPropId, id);
    if (prop && prop.position === 0) {
      db.prepare(`UPDATE pages SET title = ?, updated_at = ? WHERE id = ?`)
        .run(cellUpdates[firstPropId], now, row.page_id || rowId);
    }
  }

  res.json({ data: 'ok' });
});

// DELETE /api/databases/:id/rows/:rowId
router.delete('/:id/rows/:rowId', authenticateToken, (req, res) => {
  const { id, rowId } = req.params;

  // Verify database exists
  const database = db.prepare(`
    SELECT id FROM pages WHERE id = ? AND type = 'database'
  `).get(id);

  if (!database) {
    return res.status(404).json({ error: 'Database not found' });
  }

  // Verify row exists and belongs to database
  const row = db.prepare(`
    SELECT id FROM db_rows WHERE id = ? AND database_id = ?
  `).get(rowId, id);

  if (!row) {
    return res.status(404).json({ error: 'Row not found' });
  }

  // Get the page_id associated with this row
  const rowWithPage = db.prepare(`
    SELECT page_id FROM db_rows WHERE id = ?
  `).get(rowId);

  if (!rowWithPage) {
    return res.status(404).json({ error: 'Row not found' });
  }

  // Delete the db_rows entry (FK cascade will delete the linked page and its blocks)
  const result = db.prepare('DELETE FROM db_rows WHERE id = ?').run(rowId);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'Row not found' });
  }

  res.status(204).send();
});

// GET /api/databases/:id/view-state — get this user's saved sort/filter/view preference
router.get('/:id/view-state', authenticateToken, (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  const state = db.prepare(`
    SELECT active_view, sorts, filters FROM database_view_state
    WHERE database_id = ? AND user_id = ?
  `).get(id, userId);

  if (!state) {
    return res.json({ data: { active_view: 'table', sorts: [], filters: [] } });
  }

  res.json({
    data: {
      active_view: state.active_view,
      sorts: (() => { try { return JSON.parse(state.sorts); } catch { return []; } })(),
      filters: (() => { try { return JSON.parse(state.filters); } catch { return []; } })(),
    }
  });
});

// PUT /api/databases/:id/view-state — save this user's sort/filter/view preference
router.put('/:id/view-state', authenticateToken, (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;
  const { active_view, sorts, filters } = req.body;
  const now = new Date().toISOString();

  const existing = db.prepare(`
    SELECT id FROM database_view_state WHERE database_id = ? AND user_id = ?
  `).get(id, userId);

  if (existing) {
    db.prepare(`
      UPDATE database_view_state
      SET active_view = COALESCE(?, active_view),
          sorts = COALESCE(?, sorts),
          filters = COALESCE(?, filters),
          updated_at = ?
      WHERE id = ?
    `).run(
      active_view ?? null,
      sorts !== undefined ? JSON.stringify(sorts) : null,
      filters !== undefined ? JSON.stringify(filters) : null,
      now,
      existing.id
    );
  } else {
    db.prepare(`
      INSERT INTO database_view_state (id, database_id, user_id, active_view, sorts, filters, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuidv4(), id, userId,
      active_view || 'table',
      JSON.stringify(sorts || []),
      JSON.stringify(filters || []),
      now
    );
  }

  res.json({ data: 'ok' });
});

module.exports = router;