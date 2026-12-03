const express = require("express");
const { getDb } = require("../db/connection");
const { authenticateToken } = require("../middleware/auth");
const { getAccess } = require("../middleware/access");
const { blockText } = require("../utils/sanitize");
const router = express.Router(),
  db = getDb();
router.get("/", authenticateToken, (req, res) => {
  const q = String(req.query.q || "")
    .toLowerCase()
    .trim()
    .slice(0, 300);
  if (!q) return res.json({ data: { pages: [], blocks: [], rows: [] } });
  const all = db
    .prepare(
      "SELECT * FROM pages WHERE trashed_at IS NULL ORDER BY updated_at DESC",
    )
    .all()
    .filter((p) => getAccess(db, req.user.id, p.id).canRead);
  const byId = new Map(all.map((p) => [p.id, p]));
  const matches = (s) =>
    String(s || "")
      .toLowerCase()
      .includes(q);
  const snippet = (s) => {
    const i = s.toLowerCase().indexOf(q);
    return s.slice(Math.max(0, i - 50), i + q.length + 80);
  };
  let ps = all;
  if (req.query.creator)
    ps = ps.filter((p) => p.owner_id === req.query.creator);
  if (req.query.after) ps = ps.filter((p) => p.updated_at >= req.query.after);
  if (req.query.before) ps = ps.filter((p) => p.updated_at <= req.query.before);
  const allowed = new Set(ps.map((p) => p.id));
  const pages = ps.filter((p) => matches(p.title)).slice(0, 50);
  const blocks =
    req.query.titleOnly === "true"
      ? []
      : db
          .prepare("SELECT * FROM blocks ORDER BY updated_at DESC")
          .all()
          .filter((b) => allowed.has(b.page_id))
          .map((b) => {
            let c;
            try {
              c = JSON.parse(b.content);
            } catch {
              c = b.content;
            }
            return { ...b, plain: blockText(c) };
          })
          .filter((b) => matches(b.plain))
          .slice(0, 50)
          .map((b) => ({
            id: b.id,
            pageId: b.page_id,
            pageTitle: byId.get(b.page_id).title,
            pageIcon: byId.get(b.page_id).icon,
            pageType: byId.get(b.page_id).type,
            snippet: snippet(b.plain),
          }));
  const rows =
    req.query.titleOnly === "true"
      ? []
      : db
          .prepare("SELECT * FROM db_rows")
          .all()
          .filter((r) => allowed.has(r.page_id) && byId.has(r.database_id))
          .map((r) => {
            let cells;
            try {
              cells = JSON.parse(r.cells);
            } catch {
              cells = {};
            }
            return { ...r, cells };
          })
          .filter((r) =>
            Object.values(r.cells).some((v) =>
              matches(typeof v === "object" ? JSON.stringify(v) : v),
            ),
          )
          .slice(0, 50)
          .map((r) => ({
            rowId: r.id,
            pageId: r.page_id,
            rowTitle: byId.get(r.page_id).title,
            rowIcon: byId.get(r.page_id).icon,
            databaseId: r.database_id,
            databaseTitle: byId.get(r.database_id).title,
            databaseIcon: byId.get(r.database_id).icon,
            propertyName: "Property",
            snippet: snippet(Object.values(r.cells).join(" ")),
          }));
  res.json({ data: { pages, blocks, rows } });
});
module.exports = router;
