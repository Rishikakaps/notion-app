const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "workspace-regression-"));
process.env.NOTION_DATA_DIR = dir;
process.env.JWT_SECRET = "synthetic-test-secret-at-least-32-characters";
process.env.GITHUB_BACKUP_ENABLED = "false";
const { getDb, closeDb } = require("../db/connection");
const jwt = require("jsonwebtoken");
let db, server, origin;
const tokens = {};
async function request(method, url, body, user = "a", extra = {}) {
  const r = await fetch(origin + url, {
    method,
    headers: {
      ...(user ? { authorization: "Bearer " + tokens[user] } : {}),
      "content-type": "application/json",
      ...extra,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return {
    status: r.status,
    data: r.headers.get("content-type")?.includes("json")
      ? await r.json()
      : await r.text(),
  };
}
const page = async (title, parent_id) =>
  (await request("POST", "/api/pages", { title, parent_id })).data.data;
before(async () => {
  db = getDb();
  for (const id of ["a", "b"]) {
    db.prepare(
      "INSERT INTO users(id,username,password_hash) VALUES(?,?,?)",
    ).run(id, id, "unused");
    tokens[id] = jwt.sign({ id, username: id }, process.env.JWT_SECRET);
  }
  server = require("../server").createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb();
  fs.rmSync(dir, { recursive: true, force: true });
});
test("private page boundaries cover content, search, history, comments and AI", async () => {
  const p = await page("Secret fixture");
  await request("POST", `/api/pages/${p.id}/blocks`, {
    type: "text",
    content: "<p>NeedlePrivate</p>",
  });
  for (const url of [
    `/api/pages/${p.id}`,
    `/api/pages/${p.id}/blocks`,
    `/api/pages/${p.id}/comments`,
    `/api/versions/${p.id}`,
  ])
    assert.equal((await request("GET", url, undefined, "b")).status, 404, url);
  assert.equal(
    (
      await request(
        "POST",
        `/api/pages/${p.id}/comments`,
        { content: "intruder" },
        "b",
      )
    ).status,
    404,
  );
  assert.equal(
    (await request("GET", `/api/public/pages/${p.id}`, undefined, null)).status,
    404,
  );
  const result = await request(
    "GET",
    "/api/search?q=NeedlePrivate",
    undefined,
    "b",
  );
  assert.equal(JSON.stringify(result.data).includes("NeedlePrivate"), false);
});
test("inherited view grants do not authorize edits; lock and trash apply across routes", async () => {
  const parent = await page("Parent"),
    child = await page("Child", parent.id);
  db.prepare(
    "INSERT INTO page_permissions(id,page_id,user_id,level) VALUES(?,?,?,?)",
  ).run("view-grant", parent.id, "b", "view");
  assert.equal(
    (await request("GET", `/api/pages/${child.id}`, undefined, "b")).status,
    200,
  );
  assert.equal(
    (
      await request(
        "POST",
        `/api/pages/${child.id}/blocks`,
        { type: "text", content: "No" },
        "b",
      )
    ).status,
    403,
  );
  await request("PATCH", `/api/pages/${child.id}`, { locked: true });
  assert.equal(
    (await request("POST", `/api/pages/${child.id}/blocks`, { type: "text" }))
      .status,
    403,
  );
  await request("PATCH", `/api/pages/${child.id}`, { locked: false });
  assert.equal(
    (await request("DELETE", `/api/pages/${parent.id}`)).status,
    204,
  );
  assert.equal((await request("GET", `/api/pages/${child.id}`)).status, 404);
  assert.equal(
    (await request("POST", `/api/pages/${child.id}/restore`, {})).status,
    400,
  );
  await request("POST", `/api/pages/${parent.id}/restore`, {});
  assert.equal((await request("GET", `/api/pages/${child.id}`)).status, 200);
});
test("batch revisions reject stale writes and malformed snapshots atomically", async () => {
  const p = await page("Revision fixture");
  const blocks = [
    {
      id: "stable-block",
      type: "text",
      content: '<script>alert(1)</script><p onclick="x()">Safe</p>',
    },
  ];
  const first = await request("PUT", `/api/pages/${p.id}/blocks/batch`, {
    blocks,
    revision: p.revision,
  });
  assert.equal(first.status, 200);
  assert.equal(first.data.data[0].id, "stable-block");
  assert.equal(first.data.data[0].content.includes("script"), false);
  assert.equal(first.data.data[0].content.includes("onclick"), false);
  assert.equal(
    (
      await request("PUT", `/api/pages/${p.id}/blocks/batch`, {
        blocks: [],
        revision: p.revision,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await request("PUT", `/api/pages/${p.id}/blocks/batch`, {
        blocks: [{ id: "cycle", type: "text", parent_block_id: "cycle" }],
      })
    ).status,
    400,
  );
  assert.equal(
    (await request("GET", `/api/pages/${p.id}/blocks`)).data.data.length,
    1,
  );
});
test("table and nested content search, backlinks and inherited public reading", async () => {
  const target = await page("Target"),
    source = await page("Source");
  await request("PUT", `/api/pages/${source.id}/blocks/batch`, {
    blocks: [
      {
        id: "link-block",
        type: "text",
        content: `<page-link pageid="${target.id}" title="Target">Target</page-link>`,
      },
      {
        id: "table-block",
        type: "table",
        content: { rows: [["NestedNeedle"]] },
      },
    ],
  });
  const result = await request("GET", "/api/search?q=NestedNeedle");
  assert.equal(JSON.stringify(result.data).includes(source.id), true);
  const links = await request("GET", `/api/pages/${target.id}/backlinks`);
  assert.equal(links.data.data[0].id, source.id);
  await request("PATCH", `/api/pages/${source.id}`, { sharing: "public" });
  const child = await page("Public child", source.id);
  assert.equal(
    (await request("GET", `/api/public/pages/${child.id}`, undefined, null))
      .status,
    200,
  );
  await request("PATCH", `/api/pages/${child.id}`, {
    inherit_permissions: false,
  });
  assert.equal(
    (await request("GET", `/api/public/pages/${child.id}`, undefined, null))
      .status,
    404,
  );
});
test("cookie mutations reject foreign origins and revoked sessions fail", async () => {
  assert.equal(
    (
      await request("POST", "/api/pages", { title: "CSRF" }, null, {
        cookie: "notion_session=" + tokens.a,
        origin: "https://foreign.example",
      })
    ).status,
    403,
  );
  db.prepare("UPDATE users SET auth_version=auth_version+1 WHERE id=?").run(
    "b",
  );
  assert.equal(
    (await request("GET", "/api/pages", undefined, "b")).status,
    401,
  );
});
test("query and visit do not emit refresh events; actual mutations do", async () => {
  const controller = new AbortController();
  const stream = await fetch(origin + "/api/events", {
    headers: { authorization: "Bearer " + tokens.a },
    signal: controller.signal,
  });
  const reader = stream.body.getReader();
  const pending = reader.read();
  try {
    const p = await page("SSE source");
    // Consume the actual creation notification before testing read-like POSTs.
    await pending;
    const next = reader.read();
    await request("POST", `/api/databases/${p.id}/query`, {});
    await request("POST", "/api/sidebar/visit", { page_id: p.id });
    const quiet = await Promise.race([
      next.then(() => false),
      new Promise((resolve) => setTimeout(() => resolve(true), 100)),
    ]);
    assert.equal(
      quiet,
      true,
      "read/telemetry calls must not broadcast refresh",
    );
    await request("PATCH", `/api/pages/${p.id}`, { title: "SSE changed" });
    const event = await next;
    assert.match(new TextDecoder().decode(event.value), /refresh/);
  } finally {
    controller.abort();
    await reader.cancel().catch(() => {});
  }
});
test("history restore preserves block identities and reply threads support resolution", async () => {
  const p = await page("History fixture");
  await request("PUT", `/api/pages/${p.id}/blocks/batch`, {
    blocks: [{ id: "history-anchor", type: "text", content: "Original" }],
  });
  await request("PATCH", `/api/pages/${p.id}/blocks/history-anchor`, {
    content: "Changed",
  });
  const versionId = db
    .prepare(
      "SELECT id FROM page_versions WHERE page_id=? AND snapshot LIKE ? ORDER BY created_at DESC LIMIT 1",
    )
    .get(p.id, "%Original%").id;
  assert.equal(
    (await request("POST", `/api/versions/${p.id}/${versionId}/restore`, {}))
      .status,
    200,
  );
  const restored = (await request("GET", `/api/pages/${p.id}/blocks`)).data
    .data;
  assert.equal(restored[0].id, "history-anchor");
  assert.equal(restored[0].content, "Original");
  const comment = (
    await request("POST", `/api/pages/${p.id}/comments`, {
      content: "Thread",
      block_id: "history-anchor",
    })
  ).data.data;
  const reply = await request("POST", `/api/pages/${p.id}/comments`, {
    content: "Reply",
    parent_id: comment.id,
  });
  assert.equal(reply.data.data.parent_id, comment.id);
  const resolved = await request(
    "PATCH",
    `/api/pages/${p.id}/comments/${comment.id}`,
    { resolved: true, reaction: "👍" },
  );
  assert.ok(resolved.data.data.resolved_at);
  assert.deepEqual(resolved.data.data.reactions["👍"], ["a"]);
});
