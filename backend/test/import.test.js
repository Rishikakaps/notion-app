const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "notion-import-"));
process.env.NOTION_DATA_DIR = dir;
process.env.JWT_SECRET = "import-test-only";
const { getDb, closeDb } = require("../db/connection");
const {
  importArchive,
  readArchive,
  parseCSV,
} = require("../services/importService");
const AdmZip = require("adm-zip");
const jwt = require("jsonwebtoken");
let db, server, origin;
const token = (id) => jwt.sign({ id, username: id }, process.env.JWT_SECRET);
const archive = (plan) => {
  const z = new AdmZip();
  z.addFile("workspace.json", Buffer.from(JSON.stringify(plan)));
  return z;
};
const empty = () => ({
  format: "personal-workspace-v1",
  pages: [],
  blocks: [],
  properties: [],
  rows: [],
  views: [],
  templates: [],
  comments: [],
});
before(async () => {
  db = getDb();
  for (const id of ["exporter", "importer"])
    db.prepare(
      "INSERT INTO users(id,username,password_hash) VALUES(?,?,?)",
    ).run(id, id, "unused");
  const express = require("express"),
    app = express();
  app.use("/export", require("../routes/export"));
  app.use("/import", require("../routes/import"));
  app.use((e, req, res, next) =>
    res.status(e.status || 500).json({ error: e.message }),
  );
  server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  origin = "http://127.0.0.1:" + server.address().port;
});
after(async () => {
  await new Promise((r) => server.close(r));
  closeDb();
  fs.rmSync(dir, { recursive: true, force: true });
});
test("RFC4180 CSV supports quoted commas, newlines, escaped quotes and zero", () => {
  const p = parseCSV(
    '\uFEFFName,Notes,Hours\r\n"A, B","line 1\nline ""2""",0\r\n',
  );
  assert.deepEqual(p.rows, [
    { Name: "A, B", Notes: 'line 1\nline "2"', Hours: "0" },
  ]);
  assert.throws(() => parseCSV('Name\n"broken'), /Unterminated/);
  assert.throws(() => parseCSV('Name\n"x"z'), /Unexpected/);
});
test("native ZIP remaps a complete graph and imports no grants or accounts", () => {
  const plan = empty();
  plan.pages = [
    {
      id: "home",
      title: "Home",
      type: "page",
      sharing: "public",
      owner_id: "foreign",
    },
    { id: "source", title: "Source", type: "database", parent_id: "home" },
    { id: "item", title: "Item", type: "page", parent_id: "source" },
    { id: "linked", title: "Linked", type: "database", parent_id: "home" },
  ];
  plan.properties = [
    {
      id: "title",
      database_id: "source",
      name: "Name",
      type: "title",
      is_title: 1,
    },
    {
      id: "rel",
      database_id: "source",
      name: "Related",
      type: "relation",
      config: {
        targetDatabaseId: "source",
        twoWay: true,
        inversePropertyId: "rel",
      },
    },
    { id: "person", database_id: "source", name: "Owner", type: "person" },
    {
      id: "calc",
      database_id: "source",
      name: "Calc",
      type: "formula",
      config: { expression: 'prop("title")' },
    },
  ];
  plan.rows = [
    {
      id: "record",
      database_id: "source",
      page_id: "item",
      cells: {
        title: "Item",
        rel: ["record", "external"],
        person: ["foreign"],
        calc: "untrusted",
      },
    },
  ];
  plan.blocks = [
    {
      id: "body",
      page_id: "item",
      type: "text",
      content:
        '<strong>Body</strong><script>danger()</script><page-link pageid="home" title="Home"></page-link>',
    },
    {
      id: "embed",
      page_id: "home",
      type: "inline_database",
      content: {
        databaseId: "linked",
        sourcePageId: "source",
        viewId: "saved",
      },
    },
    {
      id: "pic",
      page_id: "item",
      type: "image",
      content: { url: "/api/images/old.png" },
    },
  ];
  plan.views = [
    {
      id: "saved",
      database_id: "linked",
      source_id: "source",
      instance_id: "block:embed",
      name: "Related",
      layout: "list",
      config: { visibleProperties: ["title", "rel"] },
      filters: {
        and: [{ propertyId: "rel", op: "contains", value: "record" }],
      },
      sorts: [{ propertyId: "title", direction: "asc" }],
    },
  ];
  plan.container_sources = [
    { container_id: "linked", source_id: "source", position: 2 },
  ];
  plan.forms = [
    {
      id: "form",
      database_id: "source",
      name: "Form",
      questions: [{ propertyId: "title", required: true }],
      is_open: 0,
    },
  ];
  plan.templates = [
    {
      id: "tpl",
      database_id: "source",
      name: "Template",
      title: "New",
      cells: { rel: ["record"] },
      blocks: [
        {
          id: "tpl-block",
          type: "text",
          content: '<page-link pageid="home" title="Home"></page-link>',
        },
      ],
    },
  ];
  plan.comments = [
    {
      id: "comment",
      page_id: "item",
      block_id: "body",
      content: "Comment",
      user_id: "foreign",
    },
    { id: "reply", page_id: "item", parent_id: "comment", content: "Reply" },
  ];
  plan.users = [{ id: "foreign", password_hash: "do-not-import" }];
  plan.permissions = [{ page_id: "home", user_id: "foreign", level: "full" }];
  plan.assets = [{ filename: "old.png", page_id: "item", name: "My image" }];
  const z = archive(plan);
  z.addFile(
    "images/old.png",
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0]),
  );
  const result = importArchive(db, "exporter", z.toBuffer(), dir);
  assert.equal(result.rows, 1);
  assert.equal(result.forms, 1);
  assert.equal(result.images, 1);
  const home = db.prepare("SELECT * FROM pages WHERE title='Home'").get(),
    source = db.prepare("SELECT * FROM pages WHERE title='Source'").get(),
    item = db.prepare("SELECT * FROM pages WHERE title='Item'").get(),
    linked = db.prepare("SELECT * FROM pages WHERE title='Linked'").get();
  for (const p of [home, source, item, linked]) {
    assert.equal(p.owner_id, "exporter");
    assert.equal(p.sharing, "private");
    assert.notEqual(p.id, "home");
  }
  assert.equal(source.parent_id, home.id);
  assert.equal(item.parent_id, source.id);
  const props = db
      .prepare("SELECT * FROM db_properties WHERE database_id=?")
      .all(source.id),
    rel = props.find((p) => p.name === "Related"),
    title = props.find((p) => p.name === "Name"),
    person = props.find((p) => p.name === "Owner");
  assert.equal(JSON.parse(rel.config).targetDatabaseId, source.id);
  assert.equal(JSON.parse(rel.config).inversePropertyId, rel.id);
  const row = db.prepare("SELECT * FROM db_rows WHERE page_id=?").get(item.id),
    cells = JSON.parse(row.cells);
  assert.deepEqual(cells[rel.id], [row.id]);
  assert.deepEqual(cells[person.id], ["exporter"]);
  assert.equal(Object.keys(cells).length, 3);
  const body = db
    .prepare("SELECT * FROM blocks WHERE page_id=? AND type='text'")
    .get(item.id);
  assert.ok(!body.content.includes("script"));
  assert.ok(body.content.includes(home.id));
  const embed = db
      .prepare(
        "SELECT * FROM blocks WHERE page_id=? AND type='inline_database'",
      )
      .get(home.id),
    view = db
      .prepare("SELECT * FROM database_views WHERE database_id=?")
      .get(linked.id);
  assert.equal(view.instance_id, "block:" + embed.id);
  assert.equal(JSON.parse(embed.content).viewId, view.id);
  assert.equal(JSON.parse(view.filters).and[0].value, row.id);
  assert.equal(JSON.parse(view.sorts)[0].propertyId, title.id);
  assert.equal(
    JSON.parse(
      db
        .prepare("SELECT questions FROM database_forms WHERE database_id=?")
        .get(source.id).questions,
    )[0].propertyId,
    title.id,
  );
  const comments = db
    .prepare("SELECT * FROM comments WHERE page_id=? ORDER BY content")
    .all(item.id);
  assert.equal(comments[1].parent_id, comments[0].id);
  assert.ok(comments.every((c) => c.user_id === "exporter"));
  const asset = db.prepare("SELECT * FROM assets WHERE page_id=?").get(item.id);
  assert.equal(asset.name, "My image");
  assert.ok(fs.existsSync(path.join(dir, "images", asset.filename)));
  assert.equal(
    db.prepare("SELECT id FROM users WHERE id='foreign'").get(),
    undefined,
  );
});
test("actual authenticated export/import HTTP roundtrip preserves bodies, sources, views and forms", async () => {
  const response = await fetch(origin + "/export/workspace", {
    headers: { authorization: "Bearer " + token("exporter") },
  });
  assert.equal(response.status, 200);
  const bytes = Buffer.from(await response.arrayBuffer());
  const exported = JSON.parse(new AdmZip(bytes).readAsText("workspace.json"));
  assert.ok(exported.container_sources.length);
  assert.equal(exported.forms.length, 1);
  assert.equal(exported.assets.length, 1);
  assert.equal(exported.users, undefined);
  const form = new FormData();
  form.append(
    "file",
    new Blob([bytes], { type: "application/zip" }),
    "workspace.zip",
  );
  const r = await fetch(origin + "/import", {
    method: "POST",
    headers: { authorization: "Bearer " + token("importer") },
    body: form,
  });
  const result = await r.json();
  assert.equal(r.status, 200, JSON.stringify(result));
  assert.equal(result.data.rows, 1);
  assert.equal(result.data.forms, 1);
  const imported = db
    .prepare("SELECT * FROM pages WHERE owner_id='importer'")
    .all();
  assert.equal(imported.length, 4);
  assert.ok(imported.every((p) => p.sharing === "private"));
  const item = imported.find((p) => p.title === "Item");
  assert.equal(
    db.prepare("SELECT count(*) n FROM blocks WHERE page_id=?").get(item.id).n,
    2,
  );
  assert.equal(
    db.prepare("SELECT count(*) n FROM assets WHERE owner_id=?").get("importer")
      .n,
    1,
  );
});
test("invalid linked source rolls back rows, pages and staged files", () => {
  const p = empty();
  p.pages = [{ id: "bad", title: "Bad rollback", type: "database" }];
  p.container_sources = [{ container_id: "bad", source_id: "absent" }];
  const z = archive(p);
  z.addFile("images/a.png", Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const count = db.prepare("SELECT count(*) n FROM pages").get().n;
  const files = fs.readdirSync(path.join(dir, "images"));
  assert.throws(
    () => importArchive(db, "importer", z.toBuffer(), dir),
    /Invalid linked source/,
  );
  assert.equal(db.prepare("SELECT count(*) n FROM pages").get().n, count);
  assert.deepEqual(fs.readdirSync(path.join(dir, "images")), files);
  assert.ok(!fs.readdirSync(dir).some((n) => n.startsWith(".import-")));
});
test("legacy Notion ZIP preserves database hierarchy, multiline CSV and linked row bodies", () => {
  const z = new AdmZip();
  z.addFile(
    "Home.md",
    Buffer.from("# Legacy Home\n\n[Task](Home/Tasks/Task.md)"),
  );
  z.addFile(
    "Home/Tasks.csv",
    Buffer.from('Name,Notes,Status,Hours\nTask,"two\nlines",Todo,0'),
  );
  z.addFile(
    "Home/Tasks/Task.md",
    Buffer.from(
      "# Task\n\nStatus: Todo\n\nBody with [home](../../Home.md)\n\n- [x] Done",
    ),
  );
  const result = importArchive(db, "importer", z.toBuffer(), dir);
  assert.equal(result.format, "notion-markdown-csv");
  assert.equal(result.rows, 1);
  const source = db.prepare("SELECT * FROM pages WHERE title='Tasks'").get(),
    item = db.prepare("SELECT * FROM pages WHERE title='Task'").get(),
    home = db.prepare("SELECT * FROM pages WHERE title='Legacy Home'").get();
  assert.equal(source.parent_id, home.id);
  assert.equal(item.parent_id, source.id);
  const blocks = db
    .prepare("SELECT * FROM blocks WHERE page_id=?")
    .all(item.id);
  assert.equal(blocks.length, 2);
  assert.ok(blocks[0].content.includes(home.id));
  const row = db.prepare("SELECT * FROM db_rows WHERE page_id=?").get(item.id),
    notes = db
      .prepare(
        "SELECT id FROM db_properties WHERE database_id=? AND name='Notes'",
      )
      .get(source.id);
  assert.equal(JSON.parse(row.cells)[notes.id], "two\nlines");
});
test("rejects ZIP traversal and entry limit before extraction", () => {
  const z = new AdmZip();
  z.addFile("safe.txt", Buffer.from("x"));
  const buffer = z.toBuffer();
  const old = Buffer.from("safe.txt"),
    replacement = Buffer.from("../x.txt");
  for (
    let pos = buffer.indexOf(old);
    pos !== -1;
    pos = buffer.indexOf(old, pos + old.length)
  )
    replacement.copy(buffer, pos);
  assert.throws(() => readArchive(buffer), /unsafe path/);
  const many = new AdmZip();
  for (let i = 0; i < 5001; i++) many.addFile(i + ".txt", Buffer.from(""));
  assert.throws(() => readArchive(many.toBuffer()), /5000/);
});
test("expanded-size budget is checked before decompressing and malformed plans fail safely", () => {
  const z = new AdmZip();
  z.addFile("small.txt", Buffer.from("x"));
  const buffer = z.toBuffer();
  for (let i = 0; i < buffer.length - 24; i++) {
    const signature = buffer.readUInt32LE(i);
    if (signature === 0x04034b50)
      buffer.writeUInt32LE(100 * 1024 * 1024 + 1, i + 22);
    if (signature === 0x02014b50)
      buffer.writeUInt32LE(100 * 1024 * 1024 + 1, i + 24);
  }
  assert.throws(() => readArchive(buffer), /Expanded ZIP/);
  for (const raw of [null, { format: "personal-workspace-v1", pages: [null] }])
    assert.throws(
      () => importArchive(db, "importer", archive(raw).toBuffer(), dir),
      (e) => e.status === 400,
    );
});
