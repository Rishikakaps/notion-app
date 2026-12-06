const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const { runSchema } = require("../db/schema");
const { quickSignInRouter } = require("../routes/quickSignIn");

const db = new Database(":memory:");
runSchema(db);
after(() => db.close());
process.env.JWT_SECRET = "synthetic-only-not-a-real-workspace-key";
process.env.WORKSPACE_LOCAL_SIGN_IN = "true";
process.env.PUBLIC_APP_URL = "http://127.0.0.1:4120";
const localURL = process.env.PUBLIC_APP_URL;

const userId = "test-user-id";
const username = "test-user";
const password = "synthetic-long-password";
db.prepare("INSERT INTO users(id, username, password_hash) VALUES (?, ?, ?)")
  .run(userId, username, bcrypt.hashSync(password, 4));

function newRouter() {
  return quickSignInRouter(db, {
    authenticateToken(req, res, next) {
      if (!req.authenticated) return res.status(401).end();
      req.user = { id: userId };
      next();
    },
    permitAttempt: (_req, _res, next) => next(),
    verifyPassword: (_req, user, supplied) => Boolean(user) && bcrypt.compareSync(supplied, user.password_hash),
    issueSession: (res, user) => res.json({ username: user.username }),
  });
}
let router = newRouter();
function request(method, url, body = {}, overrides = {}) {
  const { headers = {}, remoteAddress = "127.0.0.1", authenticated = false } = overrides;
  const req = {
    method, url, body, authenticated,
    headers: { host: "127.0.0.1:4120", origin: localURL, ...headers },
    socket: { remoteAddress },
    get(name) { return this.headers[name]; },
    is(type) { return type === "application/json"; },
  };
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      status(statusCode) { this.statusCode = statusCode; return this; },
      end() { resolve({ status: this.statusCode }); },
      json(data) { resolve({ status: this.statusCode, data }); },
    };
    router.handle(req, res, (err) => reject(err || new Error("Missing route")));
  });
}

test("only the configured direct loopback origin can use quick sign-in", async () => {
  const body = { username, pin: "0123" };
  assert.equal((await request("GET", "/")).data.data.enabled, true);
  assert.equal((await request("POST", "/pin/login", body, { remoteAddress: "192.0.2.3" })).status, 404);
  assert.equal((await request("POST", "/pin/login", body, { headers: { origin: "https://other.example" } })).status, 404);
  assert.equal((await request("POST", "/pin/login", body, { headers: { "x-forwarded-for": "127.0.0.1" } })).status, 404);
  process.env.WORKSPACE_LOCAL_SIGN_IN = "false";
  assert.equal((await request("GET", "/")).data.data.enabled, false);
  process.env.WORKSPACE_LOCAL_SIGN_IN = "true";
});

test("PIN enrollment requires a password and holds its retry limit across a restart", async () => {
  const auth = { authenticated: true };
  const pin = "0123";
  assert.equal((await request("POST", "/pin", { password, pin })).status, 401);
  assert.equal((await request("POST", "/pin", { password: "incorrect", pin }, auth)).status, 403);
  assert.equal((await request("POST", "/pin", { password, pin: "1234\n" }, auth)).status, 400);
  assert.equal((await request("POST", "/pin", { password, pin }, auth)).status, 204);
  assert.deepEqual((await request("POST", "/pin/login", { username, pin })).data, { username });
  for (let i = 0; i < 4; i++)
    assert.equal((await request("POST", "/pin/login", { username, pin: "9999" })).status, 401);
  router = newRouter();
  assert.equal((await request("POST", "/pin/login", { username, pin: "9999" })).status, 429);
  assert.equal((await request("POST", "/pin/login", { username, pin })).status, 429);
  assert.equal((await request("POST", "/pin", { password, pin }, auth)).status, 204);
  assert.equal((await request("POST", "/pin/login", { username, pin })).status, 200);
  db.prepare("UPDATE users SET auth_version = auth_version + 1 WHERE id = ?").run(userId);
  assert.equal((await request("POST", "/pin/login", { username, pin })).status, 401);
});

test("biometric device token is random, hashed, replaceable, expiring and revocable", async () => {
  const auth = { authenticated: true };
  assert.equal((await request("POST", "/device", { username, password: "incorrect" })).status, 401);
  async function enroll() { return (await request("POST", "/device", { username, password })).data.data.token; }
  const first = await enroll();
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(db.prepare("SELECT token_hash FROM local_biometric_devices").get().token_hash, first);
  assert.equal((await request("POST", "/device/login", { token: first })).status, 200);
  const second = await enroll();
  assert.notEqual(first, second);
  assert.equal((await request("POST", "/device/login", { token: first })).status, 401);
  db.prepare("UPDATE local_biometric_devices SET expires_at = 0").run();
  assert.equal((await request("POST", "/device/login", { token: second })).status, 401);
  const third = await enroll();
  assert.equal((await request("DELETE", "/device", {}, auth)).status, 204);
  assert.equal((await request("POST", "/device/login", { token: third })).status, 401);
  const fourth = await enroll();
  db.prepare("UPDATE users SET auth_version = auth_version + 1 WHERE id = ?").run(userId);
  assert.equal((await request("POST", "/device/login", { token: fourth })).status, 401);
});

test("both shortcuts establish a real workspace session over HTTP", async (t) => {
  const fs = require("node:fs");
  const path = require("node:path");
  const os = require("node:os");
  const { once } = require("node:events");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "local-sign-in-test-"));
  process.env.NOTION_DATA_DIR = dir;
  const { getDb, closeDb } = require("../db/connection");
  getDb().prepare("INSERT INTO users(id,username,password_hash) VALUES (?,?,?)")
    .run(userId, username, bcrypt.hashSync(password, 4));
  const server = require("../server").createApp().listen(0, "127.0.0.1");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    closeDb();
    fs.rmSync(dir, { force: true, recursive: true });
  });
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  process.env.PUBLIC_APP_URL = origin;

  const post = (route, body, cookie) => fetch(origin + "/api/auth" + route, {
    method: "POST",
    headers: { origin, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
  const cookieFrom = (response) => response.headers.get("set-cookie").split(";")[0];
  async function assertSession(response) {
    assert.equal(response.status, 200);
    assert.match(response.headers.get("set-cookie"), /HttpOnly/i);
    const me = await fetch(origin + "/api/auth/me", { headers: { cookie: cookieFrom(response) } });
    assert.equal(me.status, 200);
    assert.equal((await me.json()).data.id, userId);
  }

  const login = await post("/login", { username, password });
  assert.equal(login.status, 200);
  const pin = "0123";
  const save = await post("/quick-sign-in/pin", { password, pin }, cookieFrom(login));
  assert.equal(save.status, 204);
  await assertSession(await post("/quick-sign-in/pin/login", { username, pin }));

  const enroll = await post("/quick-sign-in/device", { username, password });
  assert.equal(enroll.status, 200);
  const { data: { token } } = await enroll.json();
  await assertSession(await post("/quick-sign-in/device/login", { token }));
});
