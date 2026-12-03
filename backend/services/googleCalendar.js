const crypto = require("crypto");
const { OAuth2Client } = require("google-auth-library");
const { getAccess } = require("../middleware/access");
const SCOPES = [
  "https://www.googleapis.com/auth/calendar.events.readonly",
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
  "https://www.googleapis.com/auth/calendar.app.created",
];
function key() {
  const secret = process.env.TOKEN_ENCRYPTION_KEY || process.env.JWT_SECRET;
  if (!secret) throw new Error("Token encryption key is not configured");
  return crypto
    .createHash("sha256")
    .update("personal-calendar:" + secret)
    .digest();
}
function encrypt(value) {
  const iv = crypto.randomBytes(12),
    cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  return [iv, cipher.getAuthTag(), body]
    .map((b) => b.toString("base64url"))
    .join(".");
}
function decrypt(value) {
  const [iv, tag, body] = value
    .split(".")
    .map((v) => Buffer.from(v, "base64url"));
  const cipher = crypto.createDecipheriv("aes-256-gcm", key(), iv);
  cipher.setAuthTag(tag);
  return JSON.parse(
    Buffer.concat([cipher.update(body), cipher.final()]).toString("utf8"),
  );
}
function runCalendarSchema(db) {
  db.exec(
    `CREATE TABLE IF NOT EXISTS google_calendar_connections(user_id TEXT PRIMARY KEY REFERENCES users(id),tokens TEXT NOT NULL,calendar_id TEXT,connected_at TEXT NOT NULL);CREATE TABLE IF NOT EXISTS google_oauth_states(state_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),verifier TEXT NOT NULL,expires_at INTEGER NOT NULL);CREATE TABLE IF NOT EXISTS google_calendar_links(user_id TEXT NOT NULL REFERENCES users(id),row_id TEXT NOT NULL REFERENCES db_rows(id) ON DELETE CASCADE,event_id TEXT NOT NULL,updated_at TEXT NOT NULL,PRIMARY KEY(user_id,row_id));`,
  );
}
const digest = (s) => crypto.createHash("sha256").update(s).digest("hex");
function configuration() {
  const base = (process.env.PUBLIC_APP_URL || "http://localhost:3000").replace(
    /\/$/,
    "",
  );
  return {
    configured: !!(
      process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ),
    base,
    redirect:
      process.env.GOOGLE_REDIRECT_URI || base + "/api/calendar/callback",
  };
}
const databaseQueues = new WeakMap();
function createService(db, factory) {
  runCalendarSchema(db);
  let queues = databaseQueues.get(db);
  if (!queues) {
    queues = new Map();
    databaseQueues.set(db, queues);
  }
  function serial(userId, operation) {
    const prior = queues.get(userId) || Promise.resolve();
    const next = prior.catch(() => {}).then(operation);
    queues.set(userId, next);
    return next.finally(() => {
      if (queues.get(userId) === next) queues.delete(userId);
    });
  }
  const make = () =>
    factory
      ? factory()
      : new OAuth2Client({
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          redirectUri: configuration().redirect,
        });
  const connection = (userId) =>
    db
      .prepare("SELECT * FROM google_calendar_connections WHERE user_id=?")
      .get(userId);
  async function clientFor(userId) {
    const stored = connection(userId);
    if (!stored)
      throw Object.assign(new Error("Connect Google Calendar first"), {
        status: 409,
      });
    let tokens;
    try {
      tokens = decrypt(stored.tokens);
    } catch {
      throw Object.assign(
        new Error(
          "Calendar credentials cannot be read. Disconnect and reconnect.",
        ),
        { status: 409 },
      );
    }
    const client = make();
    client.setCredentials(tokens);
    let encoded = stored.tokens;
    client.on?.("tokens", (next) => {
      tokens = { ...tokens, ...next };
      const updated = encrypt(tokens);
      const result = db
        .prepare(
          "UPDATE google_calendar_connections SET tokens=? WHERE user_id=? AND tokens=?",
        )
        .run(updated, userId, encoded);
      if (result.changes) encoded = updated;
    });
    return client;
  }
  async function request(userId, method, path, data) {
    const client = await clientFor(userId);
    try {
      return (
        await client.request({
          url: "https://www.googleapis.com/calendar/v3" + path,
          method,
          ...(data ? { data } : {}),
        })
      ).data;
    } catch (e) {
      throw Object.assign(
        new Error(
          e.response?.status === 401 || e.response?.status === 403
            ? "Google denied access. Reconnect and review the requested scopes."
            : "Google Calendar request failed. Try again.",
        ),
        { status: 502 },
      );
    }
  }
  return {
    status(userId) {
      const c = connection(userId);
      return {
        ...configuration(),
        connected: !!c,
        calendarCreated: !!c?.calendar_id,
        connectedAt: c?.connected_at,
        mode: "Read existing calendars; publish only to a dedicated app-created calendar",
      };
    },
    async begin(userId) {
      if (!configuration().configured && !factory)
        throw Object.assign(
          new Error(
            "Configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the server",
          ),
          { status: 503 },
        );
      const client = make();
      const { codeVerifier, codeChallenge } =
        await client.generateCodeVerifierAsync();
      const state = crypto.randomBytes(32).toString("base64url");
      db.prepare(
        "DELETE FROM google_oauth_states WHERE expires_at<? OR user_id=?",
      ).run(Date.now(), userId);
      db.prepare("INSERT INTO google_oauth_states VALUES(?,?,?,?)").run(
        digest(state),
        userId,
        encrypt(codeVerifier),
        Date.now() + 600000,
      );
      return {
        url: client.generateAuthUrl({
          access_type: "offline",
          prompt: "consent",
          scope: SCOPES,
          state,
          code_challenge: codeChallenge,
          code_challenge_method: "S256",
        }),
      };
    },
    async complete(userId, state, code) {
      return serial(userId, async () => {
        const st =
          typeof state === "string"
            ? db
                .prepare("SELECT * FROM google_oauth_states WHERE state_hash=?")
                .get(digest(state))
            : null;
        if (!st || st.user_id !== userId || st.expires_at < Date.now())
          throw Object.assign(
            new Error("Expired or invalid Google connection request"),
            { status: 400 },
          );
        db.prepare("DELETE FROM google_oauth_states WHERE state_hash=?").run(
          st.state_hash,
        );
        if (typeof code !== "string" || code.length > 4096)
          throw Object.assign(new Error("Missing authorization code"), {
            status: 400,
          });
        const client = make();
        const { tokens } = await client.getToken({
          code,
          codeVerifier: decrypt(st.verifier),
          redirect_uri: configuration().redirect,
        });
        const merged = { ...tokens };
        if (!merged.refresh_token)
          throw Object.assign(
            new Error(
              "Google did not return offline access. Reconnect with consent.",
            ),
            { status: 409 },
          );
        db.transaction(() => {
          db.prepare("DELETE FROM google_calendar_links WHERE user_id=?").run(
            userId,
          );
          db.prepare(
            "INSERT INTO google_calendar_connections(user_id,tokens,connected_at)VALUES(?,?,?) ON CONFLICT(user_id)DO UPDATE SET tokens=excluded.tokens,calendar_id=NULL,connected_at=excluded.connected_at",
          ).run(userId, encrypt(merged), new Date().toISOString());
        })();
        return true;
      });
    },
    async disconnect(userId) {
      return serial(userId, async () => {
        const c = connection(userId);
        if (c) {
          const client = make();
          try {
            await client.revokeToken(decrypt(c.tokens).refresh_token);
          } catch {
            throw Object.assign(
              new Error(
                "Google revocation failed. Try again or revoke the app in your Google account.",
              ),
              { status: 502 },
            );
          }
          db.transaction(() => {
            db.prepare("DELETE FROM google_calendar_links WHERE user_id=?").run(
              userId,
            );
            db.prepare(
              "DELETE FROM google_calendar_connections WHERE user_id=?",
            ).run(userId);
            db.prepare("DELETE FROM google_oauth_states WHERE user_id=?").run(
              userId,
            );
          })();
        }
      });
    },
    async calendars(userId) {
      const data = await request(
        userId,
        "GET",
        "/users/me/calendarList?maxResults=250",
      );
      return (data.items || []).map((c) => ({
        id: c.id,
        summary: c.summary,
        primary: c.primary,
        timeZone: c.timeZone,
      }));
    },
    async events(userId, calendarId, start, end) {
      const min = new Date(start),
        max = new Date(end);
      if (
        !Number.isFinite(min.getTime()) ||
        !Number.isFinite(max.getTime()) ||
        max <= min ||
        max - min > 93 * 86400000
      )
        throw Object.assign(
          new Error("Choose a date range of at most 93 days"),
          { status: 400 },
        );
      const params = new URLSearchParams({
        timeMin: min.toISOString(),
        timeMax: max.toISOString(),
        singleEvents: "true",
        orderBy: "startTime",
        maxResults: "250",
      });
      const data = await request(
        userId,
        "GET",
        "/calendars/" + encodeURIComponent(calendarId) + "/events?" + params,
      );
      return {
        events: (data.items || []).map((e) => ({
          id: e.id,
          title: e.summary || "Untitled event",
          start: e.start,
          end: e.end,
          url: e.htmlLink,
          status: e.status,
        })),
        truncated: !!data.nextPageToken,
      };
    },
    async publish(userId, rowId, datePropertyId) {
      return serial(userId, async () => {
        const row = db
          .prepare(
            "SELECT r.*,p.title FROM db_rows r JOIN pages p ON p.id=r.page_id WHERE r.id=?",
          )
          .get(rowId);
        if (!row || !getAccess(db, userId, row.page_id).canEdit)
          throw Object.assign(new Error("Item not found or not editable"), {
            status: 404,
          });
        const property = db
          .prepare(
            "SELECT id FROM db_properties WHERE id=? AND database_id=? AND type='date'",
          )
          .get(datePropertyId, row.database_id);
        if (!property)
          throw Object.assign(
            new Error("Choose a Date property for this database"),
            { status: 400 },
          );
        const value = JSON.parse(row.cells || "{}")[datePropertyId];
        const event = dateEvent(value);
        let c = connection(userId);
        if (!c)
          throw Object.assign(new Error("Connect Google Calendar first"), {
            status: 409,
          });
        if (!c.calendar_id) {
          const created = await request(userId, "POST", "/calendars", {
            summary: "Personal workspace",
          });
          db.prepare(
            "UPDATE google_calendar_connections SET calendar_id=? WHERE user_id=?",
          ).run(created.id, userId);
          c = connection(userId);
        }
        const id = digest(userId + ":" + rowId);
        const old = db
          .prepare(
            "SELECT * FROM google_calendar_links WHERE user_id=? AND row_id=?",
          )
          .get(userId, rowId);
        const payload = {
          ...event,
          summary: row.title,
          description:
            "Workspace page: " + configuration().base + "/pages/" + row.page_id,
          ...(!old ? { id } : {}),
        };
        const path =
          "/calendars/" +
          encodeURIComponent(c.calendar_id) +
          "/events" +
          (old ? "/" + encodeURIComponent(old.event_id) : "");
        let result;
        try {
          result = await request(userId, old ? "PUT" : "POST", path, payload);
        } catch (e) {
          if (!old) {
            const existing = await request(
              userId,
              "GET",
              "/calendars/" +
                encodeURIComponent(c.calendar_id) +
                "/events/" +
                id,
            ).catch(() => null);
            if (existing) result = existing;
            else throw e;
          } else throw e;
        }
        db.prepare(
          "INSERT INTO google_calendar_links VALUES(?,?,?,?) ON CONFLICT(user_id,row_id)DO UPDATE SET updated_at=excluded.updated_at",
        ).run(userId, rowId, result.id, new Date().toISOString());
        return { id: result.id, url: result.htmlLink };
      });
    },
  };
}
function validISO(value) {
  if (typeof value !== "string") return false;
  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2}))?$/,
  );
  if (!match) return false;
  const year = Number(match[1]),
    month = Number(match[2]),
    day = Number(match[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day >
      [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
  )
    return false;
  if (
    match[4] &&
    (Number(match[4]) > 23 ||
      Number(match[5]) > 59 ||
      Number(match[6] || 0) > 59)
  )
    return false;
  if (
    match[7] &&
    match[7] !== "Z" &&
    (Number(match[7].slice(1, 3)) > 23 || Number(match[7].slice(4)) > 59)
  )
    return false;
  return Number.isFinite(Date.parse(value));
}
function dateEvent(value) {
  const start = typeof value === "string" ? value : value?.start;
  const end = typeof value === "object" && value ? value.end : null;
  if (!validISO(start) || (end && !validISO(end)))
    throw Object.assign(new Error("This item needs a valid ISO date"), {
      status: 400,
    });
  if (/^\d{4}-\d{2}-\d{2}$/.test(start)) {
    const last = end || start;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(last) || last < start)
      throw Object.assign(new Error("Invalid date range"), { status: 400 });
    return {
      start: { date: start },
      end: {
        date: new Date(Date.parse(last) + 86400000).toISOString().slice(0, 10),
      },
    };
  }
  if (end && /^\d{4}-\d{2}-\d{2}$/.test(end))
    throw Object.assign(new Error("Timed events need a timed end"), {
      status: 400,
    });
  const finish = end ? new Date(end) : new Date(Date.parse(start) + 3600000);
  if (
    !Number.isFinite(finish.getTime()) ||
    finish.getTime() <= Date.parse(start)
  )
    throw Object.assign(new Error("End must be after start"), { status: 400 });
  return {
    start: { dateTime: new Date(start).toISOString() },
    end: { dateTime: finish.toISOString() },
  };
}
module.exports = {
  createService,
  runCalendarSchema,
  dateEvent,
  encrypt,
  decrypt,
  SCOPES,
};
