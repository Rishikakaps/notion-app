const express = require("express");
const { v4: uuidv4 } = require("uuid");
const Database = require("better-sqlite3");
const path = require("path");
const { authenticateToken } = require("../middleware/auth");

const router = express.Router();
const db = require("../db/connection").getDb();
const { getAccess, requirePageAccess } = require("../middleware/access");
router.use("/:pageId", authenticateToken, (req, res, next) =>
  requirePageAccess(req.method === "POST" ? "edit" : "read", "pageId")(
    req,
    res,
    next,
  ),
);

const MAX_VERSIONS_PER_PAGE = 100; // cap storage growth

// ─── Page tree helpers ──────────────────────────────────────────────────────
// Walk up parent_id chain to find the topmost ancestor (the "root" of this tree)
function findRootPageId(pageId) {
  let current = db
    .prepare("SELECT id, parent_id FROM pages WHERE id = ?")
    .get(pageId);
  if (!current) return pageId;
  const visited = new Set([current.id]);
  while (current.parent_id) {
    const parent = db
      .prepare("SELECT id, parent_id FROM pages WHERE id = ?")
      .get(current.parent_id);
    if (!parent || visited.has(parent.id)) break; // guard against cycles
    visited.add(parent.id);
    current = parent;
  }
  return current.id;
}

// Get every page in the tree rooted at rootId (root + all nested descendants, any depth)
function getAllDescendantIds(rootId) {
  const ids = [rootId];
  const queue = [rootId];
  while (queue.length > 0) {
    const parentId = queue.shift();
    const children = db
      .prepare("SELECT id FROM pages WHERE parent_id = ?")
      .all(parentId);
    for (const child of children) {
      if (!ids.includes(child.id)) {
        ids.push(child.id);
        queue.push(child.id);
      }
    }
  }
  return ids;
}

// Internal helper — called from pages.js / blocks.js after meaningful edits
function snapshotPage(pageId, userId) {
  try {
    const page = db
      .prepare("SELECT id, title, icon FROM pages WHERE id = ?")
      .get(pageId);
    if (!page) return;

    const blocks = db
      .prepare(
        `
      SELECT id, type, content, color, position, parent_block_id
      FROM blocks WHERE page_id = ? ORDER BY position ASC
    `,
      )
      .all(pageId);

    const snapshot = JSON.stringify({ blocks });

    // Avoid duplicate snapshots — skip if identical to most recent
    const last = db
      .prepare(
        `
      SELECT snapshot, title, icon FROM page_versions
      WHERE page_id = ? ORDER BY created_at DESC LIMIT 1
    `,
      )
      .get(pageId);

    if (
      last &&
      last.snapshot === snapshot &&
      last.title === page.title &&
      last.icon === page.icon
    ) {
      return; // no real change, don't spam history
    }

    db.prepare(
      `
      INSERT INTO page_versions (id, page_id, title, icon, snapshot, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    ).run(
      uuidv4(),
      pageId,
      page.title,
      page.icon,
      snapshot,
      userId || null,
      new Date().toISOString(),
    );

    // Trim old versions beyond cap
    const count = db
      .prepare("SELECT COUNT(*) as c FROM page_versions WHERE page_id = ?")
      .get(pageId).c;
    if (count > MAX_VERSIONS_PER_PAGE) {
      const toDelete = db
        .prepare(
          `
        SELECT id FROM page_versions WHERE page_id = ?
        ORDER BY created_at ASC LIMIT ?
      `,
        )
        .all(pageId, count - MAX_VERSIONS_PER_PAGE);
      const delStmt = db.prepare("DELETE FROM page_versions WHERE id = ?");
      toDelete.forEach((v) => delStmt.run(v.id));
    }
  } catch (e) {
    console.error("Snapshot failed:", e.message);
  }
}

// GET /api/versions/:pageId — list version history (metadata only, no full snapshot)
router.get("/:pageId", authenticateToken, (req, res) => {
  const { pageId } = req.params;
  const versions = db
    .prepare(
      `
    SELECT v.id, v.title, v.icon, v.created_at, v.created_by, u.username as created_by_name
    FROM page_versions v
    LEFT JOIN users u ON v.created_by = u.id
    WHERE v.page_id = ?
    ORDER BY v.created_at DESC
  `,
    )
    .all(pageId);
  res.json({ data: versions });
});

// GET /api/versions/:pageId/tree — unified timeline across the WHOLE page tree
// (root ancestor + every nested sub-page, any depth). This is what powers the
// "see all changes to Life OS and its sub-pages" view, callable from any page in the tree.
router.get("/:pageId/tree", authenticateToken, (req, res) => {
  const { pageId } = req.params;
  const page = db.prepare("SELECT id FROM pages WHERE id = ?").get(pageId);
  if (!page) return res.status(404).json({ error: "Page not found" });

  const candidateRoot = findRootPageId(pageId);
  const rootId = getAccess(db, req.user.id, candidateRoot).canRead
    ? candidateRoot
    : pageId;
  const treeIds = getAllDescendantIds(rootId).filter(
    (id) => getAccess(db, req.user.id, id).canRead,
  );
  const placeholders = treeIds.map(() => "?").join(",");

  const versions = db
    .prepare(
      `
    SELECT v.id, v.page_id, v.title, v.icon, v.created_at, v.created_by,
           u.username as created_by_name, p.title as page_title, p.icon as page_icon
    FROM page_versions v
    LEFT JOIN users u ON v.created_by = u.id
    LEFT JOIN pages p ON v.page_id = p.id
    WHERE v.page_id IN (${placeholders})
    ORDER BY v.created_at DESC
    LIMIT 300
  `,
    )
    .all(...treeIds);

  const rootPage = db
    .prepare("SELECT id, title, icon FROM pages WHERE id = ?")
    .get(rootId);

  res.json({ data: { versions, rootPage, treeSize: treeIds.length } });
});

// GET /api/versions/:pageId/:versionId — get full snapshot for preview/diff
router.get("/:pageId/:versionId", authenticateToken, (req, res) => {
  const { pageId, versionId } = req.params;
  const version = db
    .prepare(
      `
    SELECT id, page_id, title, icon, snapshot, created_at, created_by
    FROM page_versions WHERE id = ? AND page_id = ?
  `,
    )
    .get(versionId, pageId);
  if (!version) return res.status(404).json({ error: "Version not found" });

  let parsed;
  try {
    parsed = JSON.parse(version.snapshot);
  } catch {
    parsed = { blocks: [] };
  }

  res.json({ data: { ...version, blocks: parsed.blocks } });
});

// POST /api/versions/:pageId/:versionId/restore — restore page to this version
router.post("/:pageId/:versionId/restore", authenticateToken, (req, res) => {
  const { pageId, versionId } = req.params;
  const userId = req.user.id;

  const version = db
    .prepare(
      `
    SELECT id, title, icon, snapshot FROM page_versions WHERE id = ? AND page_id = ?
  `,
    )
    .get(versionId, pageId);
  if (!version) return res.status(404).json({ error: "Version not found" });

  let parsed;
  try {
    parsed = JSON.parse(version.snapshot);
  } catch {
    return res.status(500).json({ error: "Corrupt snapshot" });
  }

  const now = new Date().toISOString();
  const restore = db.transaction(() => {
    // Snapshot CURRENT state first, so restoring is itself undoable
    snapshotPage(pageId, userId);

    // Wipe current blocks, restore from snapshot
    db.prepare("DELETE FROM blocks WHERE page_id = ?").run(pageId);
    const insertBlock = db.prepare(`
      INSERT INTO blocks (id, page_id, type, content, color, position, parent_block_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    (parsed.blocks || []).forEach((b, i) => {
      insertBlock.run(
        b.id || uuidv4(), // Preserve stable block anchors across restores
        pageId,
        b.type,
        typeof b.content === "string" ? b.content : JSON.stringify(b.content),
        b.color || null,
        b.position ?? i,
        b.parent_block_id || null,
        now,
        now,
      );
    });

    require("../services/references").indexReferences(
      db,
      pageId,
      db.prepare("SELECT * FROM blocks WHERE page_id=?").all(pageId),
    );
    db.prepare("UPDATE pages SET revision=revision+1 WHERE id=?").run(pageId);
    // Restore title/icon
    db.prepare(
      "UPDATE pages SET title = ?, icon = ?, updated_at = ? WHERE id = ?",
    ).run(version.title, version.icon, now, pageId);

    const record = db
      .prepare("SELECT id,database_id,cells FROM db_rows WHERE page_id=?")
      .get(pageId);
    if (record) {
      const titleProperty = db
        .prepare(
          "SELECT id FROM db_properties WHERE database_id=? AND is_title=1",
        )
        .get(record.database_id);
      if (titleProperty) {
        const cells = JSON.parse(record.cells || "{}");
        cells[titleProperty.id] = version.title;
        db.prepare("UPDATE db_rows SET cells=?,updated_at=? WHERE id=?").run(
          JSON.stringify(cells),
          now,
          record.id,
        );
      }
    }

    // Snapshot the restored state as a new version too
    snapshotPage(pageId, userId);
  });

  try {
    restore();
    const updatedPage = db
      .prepare(
        "SELECT id, title, icon, type, sharing, owner_id, parent_id FROM pages WHERE id = ?",
      )
      .get(pageId);
    const blocks = db
      .prepare(
        `
      SELECT id, page_id, type, content, color, position, parent_block_id
      FROM blocks WHERE page_id = ? ORDER BY position ASC
    `,
      )
      .all(pageId)
      .map((b) => ({
        ...b,
        content: (() => {
          try {
            return JSON.parse(b.content);
          } catch {
            return b.content;
          }
        })(),
      }));
    res.json({ data: { page: updatedPage, blocks } });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = { router, snapshotPage };
