const express = require("express");
const { v4: uuid } = require("uuid");
const { getDb } = require("../db/connection");
const { authenticateToken } = require("../middleware/auth");
const { requirePageAccess } = require("../middleware/access");
const router = express.Router(),
  db = getDb();
router.use(authenticateToken);
router.get("/:id/permissions", requirePageAccess("manage"), (req, res) =>
  res.json({
    data: db
      .prepare(
        "SELECT pp.id,pp.user_id,pp.level,u.username FROM page_permissions pp JOIN users u ON u.id=pp.user_id WHERE pp.page_id=?",
      )
      .all(req.params.id),
  }),
);
router.post("/:id/permissions", requirePageAccess("manage"), (req, res) => {
  const { user_id, level } = req.body;
  if (
    !["view", "comment", "edit", "full"].includes(level) ||
    !db.prepare("SELECT id FROM users WHERE id=?").get(user_id)
  )
    return res.status(400).json({ error: "Invalid user or permission" });
  if (user_id === req.page.owner_id)
    return res.status(400).json({ error: "Owner already has full access" });
  db.transaction(() => {
    db.prepare(
      "DELETE FROM page_permissions WHERE page_id=? AND user_id=?",
    ).run(req.params.id, user_id);
    db.prepare(
      "INSERT INTO page_permissions(id,page_id,user_id,level)VALUES(?,?,?,?)",
    ).run(uuid(), req.params.id, user_id, level);
  })();
  res.json({ data: { user_id, level } });
});
router.delete(
  "/:id/permissions/:userId",
  requirePageAccess("manage"),
  (req, res) => {
    db.prepare(
      "DELETE FROM page_permissions WHERE page_id=? AND user_id=?",
    ).run(req.params.id, req.params.userId);
    res.status(204).send();
  },
);
module.exports = router;
