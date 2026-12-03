const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const { runSchema } = require("../db/schema");
const {
  createService,
  encrypt,
  decrypt,
  dateEvent,
  SCOPES,
} = require("../services/googleCalendar");
process.env.JWT_SECRET = "synthetic-calendar-test-secret-32-characters";
let db,
  service,
  state,
  requests = [],
  events = new Map(),
  revocations = 0;
let tokenResult = {
    refresh_token: "test-refresh",
    access_token: "test-access",
  },
  refreshOnRequest = false;
const tokenHandlers = [];
const factory = () => ({
  generateCodeVerifierAsync: async () => ({
    codeVerifier: "private-verifier",
    codeChallenge: "challenge",
  }),
  generateAuthUrl: (params) => {
    state = params.state;
    assert.equal(params.code_challenge_method, "S256");
    return "https://accounts.google.com/consent";
  },
  getToken: async (params) => {
    assert.equal(params.codeVerifier, "private-verifier");
    return { tokens: { ...tokenResult } };
  },
  setCredentials() {},
  on(event, handler) {
    tokenHandlers.push(handler);
    this.tokenHandler = handler;
  },
  revokeToken: async (token) => {
    assert.equal(token, "test-refresh");
    revocations++;
  },
  request: async function (req) {
    if (refreshOnRequest) {
      refreshOnRequest = false;
      this.tokenHandler({
        access_token: "renewed-access",
        expiry_date: Date.now() + 3600000,
      });
    }
    await Promise.resolve();
    requests.push(req);
    const u = new URL(req.url);
    if (u.pathname.endsWith("/calendars") && req.method === "POST")
      return { data: { id: "app-created" } };
    if (req.method === "POST" && u.pathname.endsWith("/events")) {
      events.set(req.data.id, req.data);
      return {
        data: { ...req.data, htmlLink: "https://calendar.google.com/event" },
      };
    }
    if (req.method === "PUT")
      return { data: { id: u.pathname.split("/").pop() } };
    if (u.pathname.endsWith("/events"))
      return {
        data: {
          items: [
            { id: "other", summary: "Existing", start: { date: "2026-10-31" } },
          ],
          nextPageToken: "more",
        },
      };
    throw new Error("Unexpected test request");
  },
});
before(() => {
  db = new Database(":memory:");
  runSchema(db);
  for (const id of ["a", "b"])
    db.prepare(
      "INSERT INTO users(id,username,password_hash) VALUES(?,?,?)",
    ).run(id, id, "unused");
  service = createService(db, factory);
});
after(() => db.close());
test("encrypted credentials detect tampering and requested scopes restrict calendar writes", () => {
  const encrypted = encrypt({ token: "secret" });
  assert.equal(encrypted.includes("secret"), false);
  assert.deepEqual(decrypt(encrypted), { token: "secret" });
  assert.throws(() =>
    decrypt(encrypted.replace(/.$/, encrypted.endsWith("A") ? "B" : "A")),
  );
  assert.equal(
    SCOPES.includes("https://www.googleapis.com/auth/calendar"),
    false,
  );
  assert.equal(
    SCOPES.includes("https://www.googleapis.com/auth/calendar.app.created"),
    true,
  );
});
test("OAuth states are user-bound, expiring and single use; tokens never leave status", async () => {
  await service.begin("a");
  const nonce = state;
  await assert.rejects(service.complete("b", nonce, "code"), /invalid/);
  await service.complete("a", nonce, "code");
  await assert.rejects(service.complete("a", nonce, "code"), /invalid/);
  assert.equal(service.status("a").connected, true);
  assert.equal(
    JSON.stringify(service.status("a")).includes("test-refresh"),
    false,
  );
  assert.equal(
    db
      .prepare("SELECT tokens FROM google_calendar_connections")
      .get()
      .tokens.includes("test-refresh"),
    false,
  );
  await service.begin("b");
  db.prepare("UPDATE google_oauth_states SET expires_at=0 WHERE user_id=?").run(
    "b",
  );
  await assert.rejects(service.complete("b", state, "code"), /invalid/);
});
test("date conversion uses exclusive all-day ends and checks timed ranges", () => {
  assert.deepEqual(dateEvent({ start: "2026-10-31", end: "2026-11-02" }), {
    start: { date: "2026-10-31" },
    end: { date: "2026-11-03" },
  });
  assert.equal(
    dateEvent("2026-10-31T12:00:00+05:30").end.dateTime,
    "2026-10-31T07:30:00.000Z",
  );
  assert.throws(() => dateEvent({ start: "2026-10-31", end: "2026-10-30" }));
});
test("event reads are bounded and publishing requires row ownership and dedicated app calendar", async () => {
  db.prepare(
    "INSERT INTO pages(id,title,type,owner_id) VALUES('db','Tasks','database','a'),('item','My task','page','a')",
  ).run();
  db.prepare(
    "INSERT INTO db_properties(id,database_id,name,type) VALUES('date','db','Date','date')",
  ).run();
  db.prepare(
    "INSERT INTO db_rows(id,database_id,page_id,cells) VALUES('row','db','item',?)",
  ).run(JSON.stringify({ date: "2026-10-31" }));
  await assert.rejects(service.publish("b", "row", "date"), /not found/);
  await assert.rejects(service.publish("a", "row", "missing"), /Date property/);
  assert.equal(requests.length, 0);
  await service.publish("a", "row", "date");
  await service.publish("a", "row", "date");
  assert.equal(requests.filter((r) => r.url.endsWith("/calendars")).length, 1);
  assert.equal(
    requests.filter((r) => r.method === "POST" && r.url.includes("/events"))
      .length,
    1,
  );
  assert.equal(requests.filter((r) => r.method === "PUT").length, 1);
  assert.equal(
    requests
      .filter((r) => r.url.includes("/events"))
      .every((r) => r.url.includes("/calendars/app-created/")),
    true,
  );
  await assert.rejects(
    service.events("a", "primary", "2026-01-01", "2026-12-31"),
    /93 days/,
  );
  assert.equal(
    (await service.events("a", "primary", "2026-10-01", "2026-11-01"))
      .truncated,
    true,
  );
  await service.disconnect("a");
  assert.equal(service.status("a").connected, false);
  assert.equal(revocations, 1);
});

test("strict ISO dates reject normalized impossible dates and timezone-free times", () => {
  for (const value of [
    "2026-02-30",
    "2025-02-29",
    "2026-04-31",
    "2026-13-01",
    "2026-00-01",
    "2026-10-31T24:00:00Z",
    "2026-02-30T10:00:00Z",
    "2026-10-31T10:00:00",
    "October 31, 2026",
  ])
    assert.throws(() => dateEvent(value), /valid ISO/);
  assert.deepEqual(dateEvent("2024-02-29").end, { date: "2024-03-01" });
  assert.throws(
    () => dateEvent({ start: "2026-02-28", end: "2026-02-30" }),
    /valid ISO/,
  );
});
test("concurrent publishers across service instances create one calendar and one event", async () => {
  await service.begin("a");
  await service.complete("a", state, "code");
  const before = requests.length,
    other = createService(db, factory);
  await Promise.all([
    service.publish("a", "row", "date"),
    other.publish("a", "row", "date"),
    service.publish("a", "row", "date"),
  ]);
  const writes = requests.slice(before);
  assert.equal(
    writes.filter((r) => r.method === "POST" && r.url.endsWith("/calendars"))
      .length,
    1,
  );
  assert.equal(
    writes.filter((r) => r.method === "POST" && r.url.endsWith("/events"))
      .length,
    1,
  );
  assert.equal(writes.filter((r) => r.method === "PUT").length, 2);
});
test("expired access credentials refresh encrypted tokens and retain the refresh token", async () => {
  const stored = db
    .prepare("SELECT tokens FROM google_calendar_connections WHERE user_id=?")
    .get("a");
  const tokens = decrypt(stored.tokens);
  tokens.expiry_date = Date.now() - 1000;
  db.prepare(
    "UPDATE google_calendar_connections SET tokens=? WHERE user_id=?",
  ).run(encrypt(tokens), "a");
  refreshOnRequest = true;
  await service.publish("a", "row", "date");
  const refreshed = decrypt(
    db
      .prepare("SELECT tokens FROM google_calendar_connections WHERE user_id=?")
      .get("a").tokens,
  );
  assert.equal(refreshed.access_token, "renewed-access");
  assert.equal(refreshed.refresh_token, "test-refresh");
  assert.ok(refreshed.expiry_date > Date.now());
});
test("reconnecting clears old calendar and event identities; late refresh cannot overwrite new account", async () => {
  const late = tokenHandlers.at(-1);
  tokenResult = {
    refresh_token: "other-account-refresh",
    access_token: "other-account-access",
  };
  await service.begin("a");
  await service.complete("a", state, "code");
  assert.equal(
    db
      .prepare(
        "SELECT calendar_id FROM google_calendar_connections WHERE user_id=?",
      )
      .get("a").calendar_id,
    null,
  );
  assert.equal(
    db
      .prepare("SELECT count(*) n FROM google_calendar_links WHERE user_id=?")
      .get("a").n,
    0,
  );
  late({ access_token: "stale-account-token" });
  assert.equal(
    decrypt(
      db
        .prepare(
          "SELECT tokens FROM google_calendar_connections WHERE user_id=?",
        )
        .get("a").tokens,
    ).access_token,
    "other-account-access",
  );
  const before = requests.length;
  await service.publish("a", "row", "date");
  assert.equal(
    requests.slice(before).filter((r) => r.method === "POST").length,
    2,
  );
  tokenResult = { access_token: "no-offline" };
  await service.begin("a");
  await assert.rejects(service.complete("a", state, "code"), /offline access/);
  assert.equal(
    decrypt(
      db
        .prepare(
          "SELECT tokens FROM google_calendar_connections WHERE user_id=?",
        )
        .get("a").tokens,
    ).refresh_token,
    "other-account-refresh",
  );
});
