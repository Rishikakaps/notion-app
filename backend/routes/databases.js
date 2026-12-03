const express = require("express");
const { v4: uuid } = require("uuid");
const { getDb } = require("../db/connection");
const { authenticateToken } = require("../middleware/auth");
const service = require("../services/databaseService");
const { sanitizeContent } = require("../utils/sanitize");
const { json, fail, can, ensureDatabase, properties, object, LAYOUTS } =
  service;
const router = express.Router();
router.use(authenticateToken);
const run = (action, handler) => (req, res, next) => {
  try {
    const db = getDb();
    const access = can(db, req.user.id, req.params.id, action);
    const database = ensureDatabase(db, req.params.id);
    handler(req, res, db, access, database);
  } catch (e) {
    next(e);
  }
};
const read = (handler) => run("read", handler);
const edit = (handler) => run("edit", handler);
const manage = (handler) => run("manage", handler);
const instance = (req) => {
  const id =
    req.query.instance_id ??
    req.query.instanceId ??
    req.body?.instance_id ??
    req.body?.instanceId ??
    "main";
  if (typeof id !== "string" || !id || id.length > 200)
    fail("Invalid view instance");
  return id;
};
router.get("/records/:pageId", (req, res, next) => {
  try {
    const data = service.getRecordByPage(
      getDb(),
      req.user.id,
      req.params.pageId,
    );
    if (!data) fail("Record not found", 404);
    res.json({ data });
  } catch (e) {
    next(e);
  }
});
router.get("/record/:pageId", (req, res, next) => {
  try {
    const data = service.getRecordByPage(
      getDb(),
      req.user.id,
      req.params.pageId,
    );
    if (!data) fail("Record not found", 404);
    res.json({ data });
  } catch (e) {
    next(e);
  }
});
router.get(
  "/:id/schema",
  read((req, res, db, access) =>
    res.json({
      data: properties(db, req.params.id),
      access: { can_edit: access.canEdit, can_manage: access.canManage },
    }),
  ),
);
router.post(
  "/:id/properties",
  manage((req, res, db) =>
    res
      .status(201)
      .json({
        data: service.addProperty(db, req.user.id, req.params.id, req.body),
      }),
  ),
);
router.patch(
  "/:id/properties/:propId",
  manage((req, res, db) =>
    res.json({
      data: service.patchProperty(
        db,
        req.user.id,
        req.params.id,
        req.params.propId,
        req.body,
      ),
    }),
  ),
);
router.delete(
  "/:id/properties/:propId",
  manage((req, res, db) => {
    service.deleteProperty(db, req.params.id, req.params.propId);
    res.status(204).end();
  }),
);
router.get(
  "/:id/rows",
  read((req, res, db) =>
    res.json({ data: service.readRows(db, req.user.id, req.params.id) }),
  ),
);
router.get(
  "/:id/rows/:rowId",
  read((req, res, db) => {
    const row = service
      .readRows(db, req.user.id, req.params.id, { includeArchived: true })
      .find((r) => r.id === req.params.rowId);
    if (!row) fail("Item not found", 404);
    res.json({ data: row });
  }),
);
router.post(
  "/:id/rows",
  edit((req, res, db) =>
    res
      .status(201)
      .json({
        data: service.createRow(db, req.user.id, req.params.id, req.body),
      }),
  ),
);
router.patch(
  "/:id/rows/:rowId/cells",
  edit((req, res, db) => {
    service.writeCells(
      db,
      req.user.id,
      req.params.id,
      req.params.rowId,
      req.body,
    );
    res.json({
      data: service
        .readRows(db, req.user.id, req.params.id, { includeArchived: true })
        .find((r) => r.id === req.params.rowId),
    });
  }),
);
router.delete(
  "/:id/rows/:rowId",
  edit((req, res, db) => {
    const row = db
      .prepare("SELECT page_id FROM db_rows WHERE id=? AND database_id=?")
      .get(req.params.rowId, req.params.id);
    if (!row) fail("Item not found", 404);
    can(db, req.user.id, row.page_id, "edit");
    // Trash the item page and keep its stable row identity and relation edges for restore.
    db.prepare("UPDATE pages SET trashed_at=?,updated_at=? WHERE id=?").run(
      new Date().toISOString(),
      new Date().toISOString(),
      row.page_id,
    );
    res.status(204).end();
  }),
);
router.post(
  "/:id/query",
  read((req, res, db) =>
    res.json(service.query(db, req.user.id, req.params.id, req.body)),
  ),
);
router.get(
  "/:id/sources",
  read((req, res, db) => {
    const data = db
      .prepare(
        "SELECT s.*,cs.position,p.title FROM container_sources cs JOIN database_sources s ON s.id=cs.source_id JOIN pages p ON p.id=s.page_id WHERE cs.container_id=? ORDER BY cs.position",
      )
      .all(req.params.id)
      .filter((s) => {
        try {
          can(db, req.user.id, s.page_id);
          return true;
        } catch {
          return false;
        }
      });
    res.json({ data });
  }),
);
router.post(
  "/:id/sources",
  manage((req, res, db) => {
    const container = req.params.id;
    let sourceId = req.body.sourceId;
    db.transaction(() => {
      if (sourceId) {
        can(db, req.user.id, sourceId);
        ensureDatabase(db, sourceId);
      } else {
        if (typeof req.body.name !== "string" || !req.body.name.trim())
          fail("Source name required");
        sourceId = uuid();
        const now = new Date().toISOString();
        db.prepare(
          "INSERT INTO pages(id,title,type,parent_id,owner_id,sharing,created_at,updated_at) VALUES(?,?,'database',?,?,'private',?,?)",
        ).run(sourceId, req.body.name.trim(), container, req.user.id, now, now);
        ensureDatabase(db, sourceId);
      }
      const pos = db
        .prepare(
          "SELECT COALESCE(MAX(position),-1)+1 AS p FROM container_sources WHERE container_id=?",
        )
        .get(container).p;
      db.prepare(
        "INSERT OR IGNORE INTO container_sources(container_id,source_id,position) VALUES(?,?,?)",
      ).run(container, sourceId, pos);
    })();
    res
      .status(201)
      .json({
        data: db
          .prepare("SELECT * FROM database_sources WHERE id=?")
          .get(sourceId),
      });
  }),
);
router.delete(
  "/:id/sources/:sourceId",
  manage((req, res, db) => {
    if (req.params.id === req.params.sourceId)
      fail("Cannot unlink the original source");
    db.transaction(() => {
      db.prepare(
        "DELETE FROM database_views WHERE database_id=? AND source_id=?",
      ).run(req.params.id, req.params.sourceId);
      db.prepare(
        "DELETE FROM container_sources WHERE container_id=? AND source_id=?",
      ).run(req.params.id, req.params.sourceId);
    })();
    res.status(204).end();
  }),
);
function viewPayload(req, db, old = {}) {
  const name = req.body.name ?? old.name ?? "Untitled view";
  if (typeof name !== "string" || !name.trim() || name.length > 200)
    fail("Invalid view name");
  const layout = req.body.type ?? req.body.layout ?? old.layout ?? "table";
  if (!LAYOUTS.has(layout)) fail("Invalid view layout");
  const sourceId =
    req.body.source_id ?? req.body.sourceId ?? old.source_id ?? req.params.id;
  if (
    !db
      .prepare(
        "SELECT 1 FROM container_sources WHERE container_id=? AND source_id=?",
      )
      .get(req.params.id, sourceId)
  )
    fail("Source is not linked");
  can(db, req.user.id, sourceId);
  const config = req.body.config ?? json(old.config);
  if (!object(config) || JSON.stringify(config).length > 65536)
    fail("Invalid view configuration");
  const filters = req.body.filters ?? json(old.filters, []);
  service.validateFilter(filters, properties(db, sourceId));
  const sorts = req.body.sorts ?? json(old.sorts, []);
  if (!Array.isArray(sorts) || sorts.length > 20) fail("Invalid view sorts");
  const props = properties(db, sourceId);
  for (const sort of sorts)
    if (
      !props.some((p) => p.id === (sort.propertyId ?? sort.propId)) ||
      !["asc", "desc"].includes(sort.direction ?? sort.dir ?? "asc")
    )
      fail("Invalid view sort");
  for (const key of [
    "groupBy",
    "dateProperty",
    "endDateProperty",
    "coverProperty",
    "valueProperty",
  ])
    if (config[key] && !props.some((p) => p.id === config[key]))
      fail(`Invalid ${key} property`);
  if (
    config.visibleProperties &&
    (!Array.isArray(config.visibleProperties) ||
      config.visibleProperties.some((id) => !props.some((p) => p.id === id)))
  )
    fail("Invalid visible properties");
  const position = req.body.position ?? old.position ?? 0;
  if (!Number.isSafeInteger(position) || position < 0)
    fail("Invalid view position");
  return {
    name: name.trim(),
    layout,
    sourceId,
    config,
    filters,
    sorts,
    position,
  };
}
router.get(
  "/:id/views",
  read((req, res, db) => {
    const id = req.params.id;
    const ins = instance(req);
    let views = db
      .prepare(
        "SELECT * FROM database_views WHERE database_id=? AND instance_id=? ORDER BY position,id",
      )
      .all(id, ins);
    if (!views.length) {
      const vid = uuid();
      db.prepare(
        "INSERT INTO database_views(id,database_id,source_id,instance_id,name,layout,position,created_by) VALUES(?,?,?,?,?,'table',0,?)",
      ).run(vid, id, id, ins, "Table", req.user.id);
      views = db.prepare("SELECT * FROM database_views WHERE id=?").all(vid);
    }
    res.json({
      data: views
        .filter((v) => {
          try {
            can(db, req.user.id, v.source_id);
            return true;
          } catch {
            return false;
          }
        })
        .map(service.viewJSON),
    });
  }),
);
router.post(
  "/:id/views",
  manage((req, res, db) => {
    const v = viewPayload(req, db);
    const id = uuid();
    const ins = instance(req);
    const pos = db
      .prepare(
        "SELECT COALESCE(MAX(position),-1)+1 AS p FROM database_views WHERE database_id=? AND instance_id=?",
      )
      .get(req.params.id, ins).p;
    db.prepare(
      "INSERT INTO database_views(id,database_id,source_id,instance_id,name,layout,config,filters,sorts,position,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    ).run(
      id,
      req.params.id,
      v.sourceId,
      ins,
      v.name,
      v.layout,
      JSON.stringify(v.config),
      JSON.stringify(v.filters),
      JSON.stringify(v.sorts),
      pos,
      req.user.id,
    );
    res
      .status(201)
      .json({
        data: service.viewJSON(
          db.prepare("SELECT * FROM database_views WHERE id=?").get(id),
        ),
      });
  }),
);
router.patch(
  "/:id/views/:viewId",
  manage((req, res, db) => {
    const old = db
      .prepare("SELECT * FROM database_views WHERE id=? AND database_id=?")
      .get(req.params.viewId, req.params.id);
    if (!old) fail("View not found", 404);
    const v = viewPayload(req, db, old);
    db.prepare(
      "UPDATE database_views SET name=?,layout=?,source_id=?,config=?,filters=?,sorts=?,position=?,updated_at=datetime('now') WHERE id=?",
    ).run(
      v.name,
      v.layout,
      v.sourceId,
      JSON.stringify(v.config),
      JSON.stringify(v.filters),
      JSON.stringify(v.sorts),
      v.position,
      old.id,
    );
    res.json({
      data: service.viewJSON(
        db.prepare("SELECT * FROM database_views WHERE id=?").get(old.id),
      ),
    });
  }),
);
router.delete(
  "/:id/views/:viewId",
  manage((req, res, db) => {
    const old = db
      .prepare("SELECT * FROM database_views WHERE id=? AND database_id=?")
      .get(req.params.viewId, req.params.id);
    if (!old) fail("View not found", 404);
    const count = db
      .prepare(
        "SELECT COUNT(*) AS n FROM database_views WHERE database_id=? AND instance_id=?",
      )
      .get(req.params.id, old.instance_id).n;
    if (count < 2) fail("Keep at least one view in this instance");
    db.prepare("DELETE FROM database_views WHERE id=?").run(old.id);
    res.status(204).end();
  }),
);
router.get(
  "/:id/view-state",
  read((req, res, db) => {
    const s = db
      .prepare(
        "SELECT active_view,sorts,filters FROM database_view_state WHERE database_id=? AND user_id=?",
      )
      .get(req.params.id, req.user.id);
    res.json({
      data: s
        ? {
            active_view: s.active_view,
            sorts: json(s.sorts, []),
            filters: json(s.filters, []),
          }
        : { active_view: "table", sorts: [], filters: [] },
    });
  }),
);
router.put(
  "/:id/view-state",
  read((req, res, db) => {
    const layout = req.body.active_view ?? "table";
    if (!LAYOUTS.has(layout)) fail("Invalid layout");
    const filters = req.body.filters ?? [];
    service.validateFilter(filters, properties(db, req.params.id));
    const sorts = req.body.sorts ?? [];
    if (!Array.isArray(sorts)) fail("Invalid sorts");
    db.prepare(
      `INSERT INTO database_view_state(id,database_id,user_id,active_view,sorts,filters) VALUES(?,?,?,?,?,?) ON CONFLICT(database_id,user_id) DO UPDATE SET active_view=excluded.active_view,sorts=excluded.sorts,filters=excluded.filters,updated_at=datetime('now')`,
    ).run(
      uuid(),
      req.params.id,
      req.user.id,
      layout,
      JSON.stringify(sorts),
      JSON.stringify(filters),
    );
    res.json({ data: "ok" });
  }),
);
function templateJSON(t) {
  return { ...t, cells: json(t.cells), blocks: json(t.blocks, []) };
}
function templateBody(req, db, old = {}) {
  const name = req.body.name ?? old.name;
  if (typeof name !== "string" || !name.trim() || name.length > 200)
    fail("Template name required");
  let blocks = req.body.blocks ?? json(old.blocks, []);
  let cells = req.body.cells ?? json(old.cells);
  if (req.body.fromPageId) {
    const record = service.getRecordByPage(
      db,
      req.user.id,
      req.body.fromPageId,
    );
    if (!record || record.row.database_id !== req.params.id)
      fail("Choose an item in this source");
    blocks = db
      .prepare(
        "SELECT id,type,content,color,position,parent_block_id FROM blocks WHERE page_id=? ORDER BY position",
      )
      .all(req.body.fromPageId)
      .map((b) => ({ ...b, content: json(b.content, null) }));
    cells = record.row.cells;
  }
  if (!Array.isArray(blocks) || blocks.length > 1000)
    fail("Invalid template blocks");
  const allowed = [
    "text",
    "heading1",
    "heading2",
    "heading3",
    "checklist",
    "toggle",
    "bullet",
    "numbered",
    "image",
    "code",
    "divider",
    "embed",
    "subpage",
    "columns",
    "inline_database",
    "table",
    "quote",
    "callout",
    "equation",
    "toc",
    "file",
    "audio",
    "video",
    "bookmark",
    "synced",
  ];
  if (blocks.some((b) => !object(b) || !allowed.includes(b.type)))
    fail("Invalid template block type");
  cells = service.validateCells(db, req.user.id, req.params.id, cells, {
    allowComputed: true,
  });
  blocks = blocks.map((b, i) => ({
    ...b,
    id: b.id || uuid(),
    position: i,
    content:
      typeof sanitizeContent === "function"
        ? sanitizeContent(b.content)
        : b.content,
  }));
  return {
    name: name.trim(),
    title: String(req.body.title ?? old.title ?? "Untitled").slice(0, 10000),
    cells,
    blocks,
    icon: req.body.icon ?? old.icon ?? null,
  };
}
router.get(
  "/:id/templates",
  read((req, res, db) =>
    res.json({
      data: db
        .prepare(
          "SELECT * FROM database_templates WHERE database_id=? ORDER BY name,id",
        )
        .all(req.params.id)
        .map(templateJSON),
    }),
  ),
);
router.post(
  "/:id/templates",
  manage((req, res, db) => {
    const t = templateBody(req, db);
    const id = uuid();
    db.prepare(
      "INSERT INTO database_templates(id,database_id,name,title,cells,blocks,icon,created_by) VALUES(?,?,?,?,?,?,?,?)",
    ).run(
      id,
      req.params.id,
      t.name,
      t.title,
      JSON.stringify(t.cells),
      JSON.stringify(t.blocks),
      t.icon,
      req.user.id,
    );
    res
      .status(201)
      .json({
        data: templateJSON(
          db.prepare("SELECT * FROM database_templates WHERE id=?").get(id),
        ),
      });
  }),
);
router.patch(
  "/:id/templates/:templateId",
  manage((req, res, db) => {
    const old = db
      .prepare("SELECT * FROM database_templates WHERE id=? AND database_id=?")
      .get(req.params.templateId, req.params.id);
    if (!old) fail("Template not found", 404);
    const t = templateBody(req, db, old);
    db.prepare(
      "UPDATE database_templates SET name=?,title=?,cells=?,blocks=?,icon=?,updated_at=datetime('now') WHERE id=?",
    ).run(
      t.name,
      t.title,
      JSON.stringify(t.cells),
      JSON.stringify(t.blocks),
      t.icon,
      old.id,
    );
    res.json({
      data: templateJSON(
        db.prepare("SELECT * FROM database_templates WHERE id=?").get(old.id),
      ),
    });
  }),
);
router.delete(
  "/:id/templates/:templateId",
  manage((req, res, db) => {
    const result = db
      .prepare("DELETE FROM database_templates WHERE id=? AND database_id=?")
      .run(req.params.templateId, req.params.id);
    if (!result.changes) fail("Template not found", 404);
    res.status(204).end();
  }),
);
function formJSON(f) {
  return { ...f, open: !!f.is_open, questions: json(f.questions, []) };
}
function formBody(req, db, old = {}) {
  const name = req.body.name ?? old.name ?? "New form";
  if (typeof name !== "string" || !name.trim() || name.length > 200)
    fail("Form name required");
  const questions = req.body.questions ?? json(old.questions, []);
  const props = properties(db, req.params.id);
  if (!Array.isArray(questions) || questions.length > 100)
    fail("Invalid questions");
  const ids = new Set();
  for (const q of questions) {
    if (
      !object(q) ||
      typeof q.propertyId !== "string" ||
      ids.has(q.propertyId) ||
      !props.some(
        (p) =>
          p.id === q.propertyId &&
          !service.COMPUTED.has(p.type) &&
          !["relation", "person", "files"].includes(p.type),
      )
    )
      fail("Invalid or unsupported question property");
    ids.add(q.propertyId);
    if (q.label !== undefined && typeof q.label !== "string")
      fail("Question label must be text");
  }
  return {
    name: name.trim(),
    questions: questions.map((q) => ({
      propertyId: q.propertyId,
      label: String(
        q.label || props.find((p) => p.id === q.propertyId).name,
      ).slice(0, 500),
      required: !!q.required,
      description: String(q.description || "").slice(0, 2000),
    })),
    open: req.body.open ?? !!(old.is_open ?? true),
  };
}
router.get(
  "/:id/forms",
  read((req, res, db) =>
    res.json({
      data: db
        .prepare(
          "SELECT * FROM database_forms WHERE database_id=? ORDER BY created_at",
        )
        .all(req.params.id)
        .map(formJSON),
    }),
  ),
);
router.post(
  "/:id/forms",
  manage((req, res, db) => {
    const f = formBody(req, db);
    const id = uuid();
    db.prepare(
      "INSERT INTO database_forms(id,database_id,name,questions,is_open,created_by) VALUES(?,?,?,?,?,?)",
    ).run(
      id,
      req.params.id,
      f.name,
      JSON.stringify(f.questions),
      f.open ? 1 : 0,
      req.user.id,
    );
    res
      .status(201)
      .json({
        data: formJSON(
          db.prepare("SELECT * FROM database_forms WHERE id=?").get(id),
        ),
      });
  }),
);
router.patch(
  "/:id/forms/:formId",
  manage((req, res, db) => {
    const old = db
      .prepare("SELECT * FROM database_forms WHERE id=? AND database_id=?")
      .get(req.params.formId, req.params.id);
    if (!old) fail("Form not found", 404);
    const f = formBody(req, db, old);
    db.prepare(
      "UPDATE database_forms SET name=?,questions=?,is_open=? WHERE id=?",
    ).run(f.name, JSON.stringify(f.questions), f.open ? 1 : 0, old.id);
    res.json({
      data: formJSON(
        db.prepare("SELECT * FROM database_forms WHERE id=?").get(old.id),
      ),
    });
  }),
);
router.delete(
  "/:id/forms/:formId",
  manage((req, res, db) => {
    const result = db
      .prepare("DELETE FROM database_forms WHERE id=? AND database_id=?")
      .run(req.params.formId, req.params.id);
    if (!result.changes) fail("Form not found", 404);
    res.status(204).end();
  }),
);
router.post(
  "/:id/forms/:formId/submit",
  edit((req, res, db) => {
    const form = db
      .prepare("SELECT * FROM database_forms WHERE id=? AND database_id=?")
      .get(req.params.formId, req.params.id);
    if (!form) fail("Form not found", 404);
    if (!form.is_open) fail("This form is closed", 409);
    const cells = req.body.cells ?? {};
    const questions = json(form.questions, []);
    if (
      Object.keys(cells).some(
        (id) => !questions.some((q) => q.propertyId === id),
      )
    )
      fail("Unexpected answer");
    for (const q of questions)
      if (
        q.required &&
        (cells[q.propertyId] === null ||
          cells[q.propertyId] === undefined ||
          cells[q.propertyId] === "" ||
          (Array.isArray(cells[q.propertyId]) && !cells[q.propertyId].length))
      )
        fail(`Answer required: ${q.label}`);
    res
      .status(201)
      .json({
        data: service.createRow(db, req.user.id, req.params.id, { cells }),
      });
  }),
);
router.get(
  "/:id/chart",
  read((req, res, db) => {
    const props = properties(db, req.params.id);
    const groupBy = req.query.groupBy;
    const valueProperty = req.query.propertyId;
    const aggregation = req.query.aggregation || "count";
    if (groupBy && !props.some((p) => p.id === groupBy))
      fail("Unknown grouping property");
    if (aggregation !== "count" && !props.some((p) => p.id === valueProperty))
      fail("Unknown value property");
    if (!service.AGGREGATES.has(aggregation)) fail("Invalid aggregation");
    const grouped = new Map();
    for (const row of service.readRows(db, req.user.id, req.params.id)) {
      const value = row.cells[groupBy];
      const keys = Array.isArray(value)
        ? value.length
          ? value
          : ["Unassigned"]
        : [value ?? "Unassigned"];
      for (const key of keys) {
        const label =
          typeof key === "object" ? JSON.stringify(key) : String(key);
        if (!grouped.has(label)) grouped.set(label, []);
        grouped.get(label).push(row.cells[valueProperty]);
      }
    }
    res.json({
      data: [...grouped].map(([label, values]) => ({
        label,
        value: service.aggregate(values, aggregation, values.length),
      })),
    });
  }),
);
router.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res
    .status(err.status || 500)
    .json({ error: err.status ? err.message : "Database operation failed" });
});
module.exports = router;
