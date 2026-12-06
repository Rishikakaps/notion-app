const express = require("express");
const bcrypt = require("bcryptjs");
const { createHash, createHmac, randomBytes } = require("node:crypto");

const loopback = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const localHost = new Set(["127.0.0.1", "localhost", "[::1]"]);
const validPIN = (value) => typeof value === "string" && value.length === 4 && /^[0-9]{4}$/.test(value);
const validPassword = (value) => typeof value === "string" && value.length <= 1024;
const deviceDigest = (value) => createHash("sha256").update(value).digest("hex");
const maxPINAttempts = 5;
const deviceLifetime = 30 * 86400000;

function localRequest(req) {
  if (process.env.WORKSPACE_LOCAL_SIGN_IN !== "true" ||
      !loopback.has(req.socket.remoteAddress) ||
      ["forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip"].some(
        (name) => req.headers[name] !== undefined,
      )) return false;
  try {
    const expected = new URL(process.env.PUBLIC_APP_URL);
    const origin = req.get("origin");
    return localHost.has(expected.hostname) &&
      ["http:", "https:"].includes(expected.protocol) &&
      expected.protocol === (req.socket.encrypted ? "https:" : "http:") &&
      req.get("host") === expected.host &&
      ((req.method === "GET" && !origin) || origin === expected.origin);
  } catch {
    return false;
  }
}

function protectPIN(userId, pin) {
  return createHmac("sha256", process.env.JWT_SECRET)
    .update("workspace-local-pin\0" + userId + "\0" + pin)
    .digest("base64url");
}

function quickSignInRouter(db, { authenticateToken, permitAttempt, verifyPassword, issueSession }) {
  const router = express.Router();
  router.get("/", (req, res) => res.json({ data: { enabled: localRequest(req) } }));
  router.use((req, res, next) => {
    if (!localRequest(req) || !req.is("application/json"))
      return res.status(404).json({ error: "Local sign-in is unavailable on this connection." });
    next();
  });

  const findUser = db.prepare("SELECT * FROM users WHERE username = ?");
  const findAccount = db.prepare("SELECT * FROM users WHERE id = ?");
  const getPIN = db.prepare("SELECT * FROM local_sign_in_pins WHERE user_id = ?");
  const savePIN = db.prepare(`
    INSERT INTO local_sign_in_pins(user_id, pin_hash, auth_version, failures)
    VALUES (?, ?, ?, 0)
    ON CONFLICT(user_id) DO UPDATE SET
      pin_hash = excluded.pin_hash, auth_version = excluded.auth_version, failures = 0
  `);
  const setFailures = db.prepare("UPDATE local_sign_in_pins SET failures = ? WHERE user_id = ?");
  const removePIN = db.prepare("DELETE FROM local_sign_in_pins WHERE user_id = ?");
  const rejectCredentials = (res) => res.status(401).json({ error: "Invalid credentials" });

  router.post("/pin", authenticateToken, permitAttempt, (req, res) => {
    const { password, pin } = req.body;
    if (!validPassword(password) || !validPIN(pin))
      return res.status(400).json({ error: "Enter your password and exactly four digits." });
    const user = findAccount.get(req.user.id);
    if (!verifyPassword(req, user, password))
      return res.status(403).json({ error: "Current password is incorrect." });
    savePIN.run(user.id, bcrypt.hashSync(protectPIN(user.id, pin), 12), user.auth_version);
    res.status(204).end();
  });

  router.delete("/pin", authenticateToken, (req, res) => {
    removePIN.run(req.user.id);
    res.status(204).end();
  });

  const checkPIN = db.transaction((username, pin) => {
    const user = findUser.get(username);
    const saved = user && getPIN.get(user.id);
    if (!saved || saved.auth_version !== user.auth_version) return null;
    if (saved.failures >= maxPINAttempts) return false;
    if (!bcrypt.compareSync(protectPIN(user.id, pin), saved.pin_hash)) {
      setFailures.run(saved.failures + 1, user.id);
      return saved.failures + 1 >= maxPINAttempts ? false : null;
    }
    setFailures.run(0, user.id);
    return user;
  });

  router.post("/pin/login", permitAttempt, (req, res) => {
    const { username, pin } = req.body;
    if (typeof username !== "string" || username.length > 200 || !validPIN(pin))
      return res.status(400).json({ error: "Enter your username and four-digit PIN." });
    const user = checkPIN.immediate(username, pin);
    if (user === false)
      return res.status(429).json({ error: "PIN locked. Sign in with your password to set it again." });
    if (!user) return rejectCredentials(res);
    issueSession(res, user);
  });

  const replaceDevice = db.transaction((user, hash, expires) => {
    db.prepare("DELETE FROM local_biometric_devices WHERE user_id = ?").run(user.id);
    db.prepare(`
      INSERT INTO local_biometric_devices(user_id, token_hash, auth_version, expires_at)
      VALUES (?, ?, ?, ?)
    `).run(user.id, hash, user.auth_version, expires);
  });

  router.post("/device", permitAttempt, (req, res) => {
    const { username, password } = req.body;
    if (typeof username !== "string" || username.length > 200 || !validPassword(password))
      return res.status(400).json({ error: "Enter your username and password." });
    const user = findUser.get(username);
    if (!verifyPassword(req, user, password)) return rejectCredentials(res);
    const token = randomBytes(32).toString("base64url");
    replaceDevice.immediate(user, deviceDigest(token), Date.now() + deviceLifetime);
    res.json({ data: { token } });
  });

  router.post("/device/login", (req, res) => {
    const { token } = req.body;
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token))
      return rejectCredentials(res);
    const user = db.prepare(`
      SELECT users.* FROM local_biometric_devices AS device
      JOIN users ON users.id = device.user_id AND users.auth_version = device.auth_version
      WHERE device.token_hash = ? AND device.expires_at > ?
    `).get(deviceDigest(token), Date.now());
    if (!user) return rejectCredentials(res);
    issueSession(res, user);
  });

  router.delete("/device", authenticateToken, (req, res) => {
    db.prepare("DELETE FROM local_biometric_devices WHERE user_id = ?").run(req.user.id);
    res.status(204).end();
  });

  return router;
}

module.exports = { localRequest, quickSignInRouter };
