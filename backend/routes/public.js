const express = require("express");
const { getDb } = require("../db/connection");
const { getAccess } = require("../middleware/access");
const router = express.Router(),
  db = getDb();
const visible = (id) => getAccess(db, null, id).canRead;
router.get("/pages/:id", (req, res) => {
  if (!visible(req.params.id))
    return res.status(404).json({ error: "Page not published" });
  const p = db
    .prepare(
      "SELECT id,title,type,icon,cover_url,full_width,parent_id,font,small_text,cover_position FROM pages WHERE id=?",
    )
    .get(req.params.id);
  res.json({ data: p });
});
router.get("/pages/:id/blocks", (req, res) => {
  if (!visible(req.params.id))
    return res.status(404).json({ error: "Page not published" });
  res.json({
    data: db
      .prepare(
        "SELECT id,page_id,type,content,color,position,parent_block_id FROM blocks WHERE page_id=? ORDER BY position,id",
      )
      .all(req.params.id)
      .map((b) => ({ ...b, content: parse(b.content) })),
  });
});
router.get("/databases/:id/schema", (req, res) => {
  if (!visible(req.params.id))
    return res.status(404).json({ error: "Database not published" });
  res.json({
    data: require("../services/databaseService").properties(db, req.params.id),
  });
});
router.get("/databases/:id/rows", (req, res) => {
  if (!visible(req.params.id))
    return res.status(404).json({ error: "Database not published" });
  res.json({
    data: require("../services/databaseService").readRows(
      db,
      null,
      req.params.id,
    ),
  });
});
function parse(s) {
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
}
module.exports = router;
