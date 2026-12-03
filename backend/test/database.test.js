const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "notion-databases-"));
process.env.NOTION_DATA_DIR = dir;
process.env.JWT_SECRET = "test-secret-only";
const { getDb, closeDb } = require("../db/connection");
const svc = require("../services/databaseService");
const { evaluateFormula } = require("../utils/formulaEngine");
let db;
let server;
let origin;
const jwt = require("jsonwebtoken");
const tokens = {};
function source(id, title, owner = "a", sharing = "private") {
  db.prepare(
    "INSERT INTO pages(id,title,type,owner_id,sharing) VALUES(?,?,'database',?,?)",
  ).run(id, title, owner, sharing);
  svc.ensureDatabase(db, id);
  return svc.properties(db, id);
}
async function request(method, url, body, user = "a") {
  const r = await fetch(origin + url, {
    method,
    headers: {
      authorization: "Bearer " + tokens[user],
      "content-type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await r.text();
  return { status: r.status, data: text ? JSON.parse(text) : null };
}
before(async () => {
  db = getDb();
  for (const id of ["a", "b"]) {
    db.prepare(
      "INSERT INTO users(id,username,password_hash) VALUES(?,?,?)",
    ).run(id, id, "unused");
    tokens[id] = jwt.sign({ id, username: id }, process.env.JWT_SECRET);
  }
  const express = require("express");
  const app = express();
  app.use(express.json());
  app.use("/api/databases", require("../routes/databases"));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb();
  fs.rmSync(dir, { recursive: true, force: true });
});
test("private schema, query and writes enforce source access", async () => {
  source("private", "Private");
  for (const [method, url, body] of [
    ["GET", "/private/schema"],
    ["POST", "/private/query", {}],
    ["POST", "/private/rows", {}],
  ]) {
    const r = await request(method, "/api/databases" + url, body, "b");
    assert.equal(r.status, 404);
  }
});
test("rows have stable page IDs, typed cells and canonical title", () => {
  const props = source("tasks", "Tasks");
  const title = props.find((p) => p.is_title);
  const n = svc.addProperty(db, "a", "tasks", {
    name: "Hours",
    type: "number",
  });
  const row = svc.createRow(db, "a", "tasks", {
    title: "Task",
    cells: { [n.id]: "0" },
  });
  assert.notEqual(row.id, row.page_id);
  assert.equal(row.cells[n.id], 0);
  assert.equal(row.cells[title.id], "Task");
  svc.writeCells(db, "a", "tasks", row.id, { [title.id]: "Renamed" });
  assert.equal(
    db.prepare("SELECT title FROM pages WHERE id=?").get(row.page_id).title,
    "Renamed",
  );
  assert.equal(svc.getRecordByPage(db, "a", row.page_id).row.id, row.id);
  assert.throws(
    () => svc.writeCells(db, "a", "tasks", row.id, { missing: "x" }),
    /Unknown property/,
  );
});
test("reciprocal relations validate identities, cardinality and update atomically", () => {
  source("projects", "Projects");
  source("related-tasks", "Tasks");
  const p = svc.createRow(db, "a", "projects", { title: "Project" });
  const t = svc.createRow(db, "a", "related-tasks", { title: "Task" });
  const rel = svc.addProperty(db, "a", "related-tasks", {
    name: "Project",
    type: "relation",
    config: {
      targetDatabaseId: "projects",
      twoWay: true,
      inverseName: "Tasks",
      limit: 1,
    },
  });
  svc.writeCells(db, "a", "related-tasks", t.id, { [rel.id]: [p.id] });
  assert.deepEqual(
    svc.readRows(db, "a", "projects")[0].cells[rel.config.inversePropertyId],
    [t.id],
  );
  assert.throws(
    () =>
      svc.writeCells(db, "a", "related-tasks", t.id, { [rel.id]: ["missing"] }),
    /Invalid relation target/,
  );
  assert.deepEqual(svc.readRows(db, "a", "related-tasks")[0].cells[rel.id], [
    p.id,
  ]);
  svc.writeCells(db, "a", "related-tasks", t.id, { [rel.id]: [] });
  assert.deepEqual(
    svc.readRows(db, "a", "projects")[0].cells[rel.config.inversePropertyId],
    [],
  );
});
test("count rollup needs only relation, sum and dependent formulas reflect writes", () => {
  const tasks = svc.properties(db, "related-tasks");
  const rel = tasks.find((p) => p.type === "relation");
  const task = svc.readRows(db, "a", "related-tasks")[0];
  const project = svc.readRows(db, "a", "projects")[0];
  const hours = svc.addProperty(db, "a", "related-tasks", {
    name: "Hours",
    type: "number",
  });
  const inverse = rel.config.inversePropertyId;
  const count = svc.addProperty(db, "a", "projects", {
    name: "Count",
    type: "rollup",
    config: { relationPropertyId: inverse, aggregation: "count" },
  });
  const sum = svc.addProperty(db, "a", "projects", {
    name: "Hours",
    type: "rollup",
    config: {
      relationPropertyId: inverse,
      targetPropertyId: hours.id,
      aggregation: "sum",
    },
  });
  const formula = svc.addProperty(db, "a", "projects", {
    name: "Double",
    type: "formula",
    config: { expression: 'prop("Hours") * 2' },
  });
  svc.writeCells(db, "a", "related-tasks", task.id, {
    [rel.id]: [project.id],
    [hours.id]: 3,
  });
  let row = svc.readRows(db, "a", "projects")[0];
  assert.equal(row.cells[count.id], 1);
  assert.equal(row.cells[sum.id], 3);
  assert.equal(row.cells[formula.id], 6);
  svc.writeCells(db, "a", "related-tasks", task.id, { [hours.id]: 5 });
  assert.equal(svc.readRows(db, "a", "projects")[0].cells[formula.id], 10);
  assert.throws(
    () => svc.writeCells(db, "a", "projects", project.id, { [count.id]: 99 }),
    /Computed/,
  );
});
test("formulas preserve false and zero and reject JavaScript globals/property access", () => {
  const props = [
    { id: "n", name: "Number" },
    { id: "b", name: "Done" },
  ];
  assert.equal(evaluateFormula('prop("Number")', { n: 0 }, props), 0);
  assert.equal(evaluateFormula('prop("Done")', { b: false }, props), false);
  assert.equal(evaluateFormula("if(false, 1 / 0, 12)", {}, props), 12);
  assert.equal(evaluateFormula("2 + 3 * 4", {}, props), 14);
  for (const expression of [
    "process.exit()",
    "globalThis",
    'constructor("return process")()',
    "typeof process",
  ])
    assert.throws(() => evaluateFormula(expression, {}, props));
});
test("computed cycles return per-cell diagnostics instead of recursion", () => {
  source("cycles", "Cycles");
  const a = svc.addProperty(db, "a", "cycles", {
    name: "A",
    type: "formula",
    config: { expression: 'prop("B")' },
  });
  svc.addProperty(db, "a", "cycles", {
    name: "B",
    type: "formula",
    config: { expression: 'prop("A")' },
  });
  svc.createRow(db, "a", "cycles", { title: "Cycle" });
  const row = svc.readRows(db, "a", "cycles")[0];
  assert.equal(row.cells[a.id], null);
  assert.match(row.formula_errors[a.id], /Circular/);
});
test("nested typed filters, stable multi-sort and pagination use the same rows", () => {
  source("query", "Query");
  const n = svc.addProperty(db, "a", "query", {
    name: "Number",
    type: "number",
  });
  for (const [title, value] of [
    ["B", 2],
    ["A", 1],
    ["C", 3],
  ])
    svc.createRow(db, "a", "query", { title, cells: { [n.id]: value } });
  const body = {
    filters: {
      or: [
        { propertyId: n.id, op: "gt", value: 1 },
        { propertyId: n.id, op: "equals", value: 1 },
      ],
    },
    sorts: [{ propertyId: n.id, direction: "asc" }],
    limit: 2,
  };
  const first = svc.query(db, "a", "query", body);
  assert.deepEqual(
    first.data.map((r) => r.cells[n.id]),
    [1, 2],
  );
  assert.equal(first.has_more, true);
  const second = svc.query(db, "a", "query", {
    ...body,
    cursor: first.next_cursor,
  });
  assert.deepEqual(
    second.data.map((r) => r.cells[n.id]),
    [3],
  );
  assert.equal(second.has_more, false);
});
test("saved view instances are independent and edits persist", async () => {
  const a = await request(
    "POST",
    "/api/databases/query/views?instanceId=embed-a",
    { name: "A", type: "list" },
  );
  const b = await request(
    "POST",
    "/api/databases/query/views?instanceId=embed-b",
    { name: "B", type: "board" },
  );
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  await request("PATCH", `/api/databases/query/views/${a.data.data.id}`, {
    name: "Renamed",
  });
  const result = await request(
    "GET",
    "/api/databases/query/views?instanceId=embed-b",
  );
  assert.equal(result.data.data[0].name, "B");
  assert.equal(result.data.data[0].type, "board");
});
test("templates clone block IDs and apply typed defaults", async () => {
  source("template-source", "Templates");
  const title = svc.properties(db, "template-source").find((p) => p.is_title);
  const template = await request(
    "POST",
    "/api/databases/template-source/templates",
    {
      name: "Checklist",
      title: "Default",
      cells: {},
      blocks: [{ id: "original", type: "text", content: "Hello" }],
    },
  );
  assert.equal(template.status, 201);
  const row = svc.createRow(db, "a", "template-source", {
    templateId: template.data.data.id,
  });
  assert.equal(row.page_title, "Default");
  const blocks = db
    .prepare("SELECT * FROM blocks WHERE page_id=?")
    .all(row.page_id);
  assert.equal(blocks.length, 1);
  assert.notEqual(blocks[0].id, "original");
  assert.equal(row.cells[title.id], "Default");
});
test("trash hides row without destroying page or relation identity", async () => {
  source("trash-source", "Trash");
  const row = svc.createRow(db, "a", "trash-source", { title: "Recover me" });
  const result = await request(
    "DELETE",
    `/api/databases/trash-source/rows/${row.id}`,
  );
  assert.equal(result.status, 204);
  assert.equal(svc.readRows(db, "a", "trash-source").length, 0);
  assert.ok(db.prepare("SELECT id FROM pages WHERE id=?").get(row.page_id));
  db.prepare("UPDATE pages SET trashed_at=NULL WHERE id=?").run(row.page_id);
  assert.equal(svc.readRows(db, "a", "trash-source")[0].id, row.id);
});
test("forms validate required answers, membership and closed collection", async () => {
  source("forms-source", "Forms");
  const title = svc.properties(db, "forms-source").find((p) => p.is_title);
  const f = await request("POST", "/api/databases/forms-source/forms", {
    name: "Intake",
    questions: [{ propertyId: title.id, label: "Name", required: true }],
  });
  assert.equal(f.status, 201);
  const url = `/api/databases/forms-source/forms/${f.data.data.id}`;
  assert.equal(
    (await request("POST", url + "/submit", { cells: {} })).status,
    400,
  );
  assert.equal(
    (
      await request("POST", url + "/submit", {
        cells: { [title.id]: "Response" },
      })
    ).status,
    201,
  );
  await request("PATCH", url, { open: false });
  assert.equal(
    (
      await request("POST", url + "/submit", {
        cells: { [title.id]: "Closed" },
      })
    ).status,
    409,
  );
});
test("template clone remaps nested block identities without rewriting page targets", () => {
  const original = [
    {
      id: "outer",
      type: "toggle",
      content: {
        children: [
          {
            id: "inner",
            type: "text",
            content: "Body",
            parent_block_id: "outer",
          },
          { id: "link", type: "subpage", content: { pageId: "target-page" } },
        ],
      },
    },
  ];
  const copy = svc.cloneTemplateBlocks(original);
  assert.notEqual(copy[0].id, "outer");
  assert.notEqual(copy[0].content.children[0].id, "inner");
  assert.equal(copy[0].content.children[0].parent_block_id, copy[0].id);
  assert.equal(copy[0].content.children[1].content.pageId, "target-page");
});
test("failed type conversion rolls back every value and property definition", () => {
  source("convert", "Convert");
  const p = svc.addProperty(db, "a", "convert", { name: "Text", type: "text" });
  svc.createRow(db, "a", "convert", {
    title: "First",
    cells: { [p.id]: "123" },
  });
  svc.createRow(db, "a", "convert", {
    title: "Second",
    cells: { [p.id]: "not numeric" },
  });
  assert.throws(
    () =>
      svc.patchProperty(db, "a", "convert", p.id, {
        type: "number",
        config: {},
      }),
    /finite number/,
  );
  assert.equal(
    svc.properties(db, "convert").find((x) => x.id === p.id).type,
    "text",
  );
  assert.deepEqual(
    svc.readRows(db, "a", "convert").map((r) => r.cells[p.id]),
    ["123", "not numeric"],
  );
});
