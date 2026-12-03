const express = require("express");
const { v4: uuidv4 } = require("uuid");
const Database = require("better-sqlite3");
const path = require("path");
const { authenticateToken } = require("../middleware/auth");

const router = express.Router();
const db = require("../db/connection").getDb();
const { getAccess } = require("../middleware/access");

// ─── GET /api/sidebar/state — full sidebar org data for current user ─────────
// Returns: folders (with nesting info), folder_items (page assignments), pinned pages, recents
router.get("/state", authenticateToken, (req, res) => {
  const userId = req.user.id;

  const folders = db
    .prepare(
      `
    SELECT id, name, icon, kind, parent_folder_id, position, created_at
    FROM sidebar_folders
    WHERE owner_id = ?
    ORDER BY position ASC, created_at ASC
  `,
    )
    .all(userId);

  const folderItems = db
    .prepare(
      `
    SELECT fi.id, fi.folder_id, fi.page_id, fi.position, fi.pinned,
           p.title, p.icon as page_icon, p.type, p.parent_id
    FROM folder_items fi
    JOIN pages p ON fi.page_id = p.id
    JOIN sidebar_folders sf ON fi.folder_id = sf.id
    WHERE sf.owner_id = ?
    ORDER BY fi.position ASC
  `,
    )
    .all(userId);

  const pinned = db
    .prepare(
      `
    SELECT ups.page_id, ups.pinned_position, p.title, p.icon, p.type, p.parent_id
    FROM user_page_state ups
    JOIN pages p ON ups.page_id = p.id
    WHERE ups.user_id = ? AND ups.pinned = 1
    ORDER BY ups.pinned_position ASC
  `,
    )
    .all(userId);

  const recents = db
    .prepare(
      `
    SELECT ups.page_id, ups.last_visited_at, p.title, p.icon, p.type, p.parent_id
    FROM user_page_state ups
    JOIN pages p ON ups.page_id = p.id
    WHERE ups.user_id = ? AND ups.last_visited_at IS NOT NULL
    ORDER BY ups.last_visited_at DESC
  `,
    )
    .all(userId);

  res.json({
    data: {
      folders,
      folderItems: folderItems.filter(
        (p) => getAccess(db, userId, p.page_id).canRead,
      ),
      pinned: pinned.filter((p) => getAccess(db, userId, p.page_id).canRead),
      recents: recents
        .filter((p) => getAccess(db, userId, p.page_id).canRead)
        .slice(0, 15),
    },
  });
});

// ─── Folder CRUD ────────────────────────────────────────────────────────────

// POST /api/sidebar/folders — create a folder (optionally nested inside another)
router.post("/folders", authenticateToken, (req, res) => {
  const { name, icon, parent_folder_id, kind } = req.body;
  if (!name || !name.trim())
    return res.status(400).json({ error: "Folder name is required" });

  const userId = req.user.id;
  if (
    parent_folder_id &&
    !db
      .prepare("SELECT id FROM sidebar_folders WHERE id=? AND owner_id=?")
      .get(parent_folder_id, userId)
  )
    return res.status(400).json({ error: "Invalid parent folder" });
  const id = uuidv4();
  const now = new Date().toISOString();

  const maxPos = db
    .prepare(
      `
    SELECT COALESCE(MAX(position), -1) as maxPos FROM sidebar_folders
    WHERE owner_id = ? AND parent_folder_id IS ?
  `,
    )
    .get(userId, parent_folder_id || null);

  db.prepare(
    `
    INSERT INTO sidebar_folders (id, name, icon, kind, parent_folder_id, owner_id, position, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
  ).run(
    id,
    name.trim(),
    icon || "📁",
    kind || "custom",
    parent_folder_id || null,
    userId,
    maxPos.maxPos + 1,
    now,
    now,
  );

  const folder = db
    .prepare("SELECT * FROM sidebar_folders WHERE id = ?")
    .get(id);
  res.status(201).json({ data: folder });
});

// PATCH /api/sidebar/folders/:id — rename, re-icon, or re-parent a folder
router.patch("/folders/:id", authenticateToken, (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;
  const { name, icon, parent_folder_id } = req.body;

  const folder = db
    .prepare("SELECT id FROM sidebar_folders WHERE id = ? AND owner_id = ?")
    .get(id, userId);
  if (!folder) return res.status(404).json({ error: "Folder not found" });

  if (
    parent_folder_id &&
    !db
      .prepare("SELECT id FROM sidebar_folders WHERE id=? AND owner_id=?")
      .get(parent_folder_id, userId)
  )
    return res.status(400).json({ error: "Invalid parent folder" });
  // Guard against making a folder its own descendant (cycle)
  if (parent_folder_id) {
    let current = db
      .prepare("SELECT id, parent_folder_id FROM sidebar_folders WHERE id = ?")
      .get(parent_folder_id);
    const visited = new Set();
    while (current) {
      if (current.id === id)
        return res
          .status(400)
          .json({ error: "Cannot move a folder into its own descendant" });
      if (visited.has(current.id)) break;
      visited.add(current.id);
      if (!current.parent_folder_id) break;
      current = db
        .prepare(
          "SELECT id, parent_folder_id FROM sidebar_folders WHERE id = ?",
        )
        .get(current.parent_folder_id);
    }
  }

  const updates = [];
  const values = [];
  if (name !== undefined) {
    updates.push("name = ?");
    values.push(name.trim() || "Untitled folder");
  }
  if (icon !== undefined) {
    updates.push("icon = ?");
    values.push(icon);
  }
  if (parent_folder_id !== undefined) {
    updates.push("parent_folder_id = ?");
    values.push(parent_folder_id || null);
  }
  updates.push("updated_at = ?");
  values.push(new Date().toISOString());
  values.push(id);

  db.prepare(
    `UPDATE sidebar_folders SET ${updates.join(", ")} WHERE id = ?`,
  ).run(...values);
  const updated = db
    .prepare("SELECT * FROM sidebar_folders WHERE id = ?")
    .get(id);
  res.json({ data: updated });
});

// DELETE /api/sidebar/folders/:id — delete a folder (cascades to nested folders + item assignments)
router.delete("/folders/:id", authenticateToken, (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;
  const result = db
    .prepare("DELETE FROM sidebar_folders WHERE id = ? AND owner_id = ?")
    .run(id, userId);
  if (result.changes === 0)
    return res.status(404).json({ error: "Folder not found" });
  res.status(204).send();
});

// PUT /api/sidebar/folders/reorder — reorder sibling folders (same parent level)
router.put("/folders/reorder", authenticateToken, (req, res) => {
  const userId = req.user.id;
  const { orderedIds } = req.body;
  if (!Array.isArray(orderedIds))
    return res.status(400).json({ error: "orderedIds must be array" });

  const update = db.prepare(
    "UPDATE sidebar_folders SET position = ? WHERE id = ? AND owner_id = ?",
  );
  orderedIds.forEach((id, index) => update.run(index, id, userId));
  res.json({ data: "ok" });
});

// ─── Folder item assignment ─────────────────────────────────────────────────

// POST /api/sidebar/folders/:folderId/items — add a page (or inline database page) to a folder
router.post("/folders/:folderId/items", authenticateToken, (req, res) => {
  const { folderId } = req.params;
  const { page_id } = req.body;
  const userId = req.user.id;

  const folder = db
    .prepare("SELECT id FROM sidebar_folders WHERE id = ? AND owner_id = ?")
    .get(folderId, userId);
  if (!folder) return res.status(404).json({ error: "Folder not found" });

  if (!getAccess(db, userId, page_id).canRead)
    return res.status(404).json({ error: "Page not found" });
  const page = db.prepare("SELECT id FROM pages WHERE id = ?").get(page_id);
  if (!page) return res.status(404).json({ error: "Page not found" });

  const maxPos = db
    .prepare(
      "SELECT COALESCE(MAX(position), -1) as maxPos FROM folder_items WHERE folder_id = ?",
    )
    .get(folderId);
  const id = uuidv4();

  try {
    db.prepare(
      `
      INSERT INTO folder_items (id, folder_id, page_id, position, added_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
    ).run(
      id,
      folderId,
      page_id,
      maxPos.maxPos + 1,
      userId,
      new Date().toISOString(),
    );
  } catch (e) {
    // UNIQUE constraint — already in this folder, treat as success (idempotent)
    if (!e.message.includes("UNIQUE")) throw e;
  }

  res.status(201).json({ data: "ok" });
});

// DELETE /api/sidebar/folders/:folderId/items/:pageId — remove a page from a folder
router.delete(
  "/folders/:folderId/items/:pageId",
  authenticateToken,
  (req, res) => {
    const { folderId, pageId } = req.params;
    const userId = req.user.id;

    const folder = db
      .prepare("SELECT id FROM sidebar_folders WHERE id = ? AND owner_id = ?")
      .get(folderId, userId);
    if (!folder) return res.status(404).json({ error: "Folder not found" });

    db.prepare(
      "DELETE FROM folder_items WHERE folder_id = ? AND page_id = ?",
    ).run(folderId, pageId);
    res.status(204).send();
  },
);

// PUT /api/sidebar/folders/:folderId/items/reorder — reorder items within a folder
router.put(
  "/folders/:folderId/items/reorder",
  authenticateToken,
  (req, res) => {
    const { folderId } = req.params;
    const userId = req.user.id;
    const { orderedPageIds } = req.body;

    const folder = db
      .prepare("SELECT id FROM sidebar_folders WHERE id = ? AND owner_id = ?")
      .get(folderId, userId);
    if (!folder) return res.status(404).json({ error: "Folder not found" });

    const update = db.prepare(
      "UPDATE folder_items SET position = ? WHERE folder_id = ? AND page_id = ?",
    );
    (orderedPageIds || []).forEach((pid, index) =>
      update.run(index, folderId, pid),
    );
    res.json({ data: "ok" });
  },
);

// ─── Pinning ─────────────────────────────────────────────────────────────────

// PUT /api/sidebar/pinned/reorder — reorder pinned pages
router.put("/pinned/reorder", authenticateToken, (req, res) => {
  const userId = req.user.id;
  const { orderedPageIds } = req.body;
  const update = db.prepare(
    "UPDATE user_page_state SET pinned_position = ? WHERE user_id = ? AND page_id = ?",
  );
  (orderedPageIds || []).forEach((pid, index) =>
    update.run(index, userId, pid),
  );
  res.json({ data: "ok" });
});

// PUT /api/sidebar/pinned/:pageId — pin or unpin a page
router.put("/pinned/:pageId", authenticateToken, (req, res) => {
  const { pageId } = req.params;
  const { pinned } = req.body;
  if (!getAccess(db, req.user.id, pageId).canRead)
    return res.status(404).json({ error: "Page not found" });
  const userId = req.user.id;
  const now = new Date().toISOString();

  const existing = db
    .prepare("SELECT id FROM user_page_state WHERE user_id = ? AND page_id = ?")
    .get(userId, pageId);

  if (pinned) {
    const maxPos = db
      .prepare(
        `
      SELECT COALESCE(MAX(pinned_position), -1) as maxPos FROM user_page_state WHERE user_id = ? AND pinned = 1
    `,
      )
      .get(userId);
    if (existing) {
      db.prepare(
        "UPDATE user_page_state SET pinned = 1, pinned_position = ? WHERE id = ?",
      ).run(maxPos.maxPos + 1, existing.id);
    } else {
      db.prepare(
        `
        INSERT INTO user_page_state (id, user_id, page_id, pinned, pinned_position)
        VALUES (?, ?, ?, 1, ?)
      `,
      ).run(uuidv4(), userId, pageId, maxPos.maxPos + 1);
    }
  } else {
    if (existing)
      db.prepare("UPDATE user_page_state SET pinned = 0 WHERE id = ?").run(
        existing.id,
      );
  }

  res.json({ data: "ok" });
});

// ─── Recents tracking ───────────────────────────────────────────────────────

// POST /api/sidebar/visit/:pageId — record a page visit (for Recents section)
router.post("/visit/:pageId", authenticateToken, (req, res) => {
  const { pageId } = req.params;
  if (!getAccess(db, req.user.id, pageId).canRead)
    return res.status(404).json({ error: "Page not found" });
  const userId = req.user.id;
  const now = new Date().toISOString();

  const existing = db
    .prepare("SELECT id FROM user_page_state WHERE user_id = ? AND page_id = ?")
    .get(userId, pageId);
  if (existing) {
    db.prepare(
      "UPDATE user_page_state SET last_visited_at = ? WHERE id = ?",
    ).run(now, existing.id);
  } else {
    db.prepare(
      `
      INSERT INTO user_page_state (id, user_id, page_id, last_visited_at)
      VALUES (?, ?, ?, ?)
    `,
    ).run(uuidv4(), userId, pageId, now);
  }

  res.status(204).send();
});

module.exports = router;
