const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { quickSignInRouter } = require("./quickSignIn");
const { getDb } = require("../db/connection");
const { authenticateToken } = require("../middleware/auth");
const router = express.Router(),
  db = getDb();
const attempts = new Map();
const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.COOKIE_SECURE === "true",
  path: "/",
};
function permitAttempt(req, res, next) {
  const key = req.ip;
  const now = Date.now();
  for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
  const prior = attempts.get(key);
  if (prior && prior.count >= 20)
    return res
      .status(429)
      .json({ error: "Too many login attempts. Try again in 15 minutes." });
  next();
}
function verifyPassword(req, user, password) {
  const key = req.ip;
  const prior = attempts.get(key);
  const now = Date.now();
  if (user && bcrypt.compareSync(password, user.password_hash)) {
    attempts.delete(key);
    return true;
  }
  attempts.set(key, { count: (prior?.count || 0) + 1, until: prior?.until || now + 900000 });
  return false;
}
function issueSession(res, user) {
  const token = jwt.sign(
    { id: user.id, username: user.username, version: user.auth_version },
    process.env.JWT_SECRET,
    { expiresIn: "7d" },
  );
  res.cookie("notion_session", token, { ...cookieOptions, maxAge: 7 * 86400000 });
  res.json({ data: { token, user: { id: user.id, username: user.username } } });
}
router.post("/login", permitAttempt, (req, res) => {
  const { username, password } = req.body;
  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    password.length > 1024
  )
    return res.status(400).json({ error: "Username and password required" });
  const user = db.prepare("SELECT * FROM users WHERE username=?").get(username);
  if (!verifyPassword(req, user, password))
    return res.status(401).json({ error: "Invalid credentials" });
  issueSession(res, user);
});
router.use("/quick-sign-in", quickSignInRouter(db, {
  authenticateToken, permitAttempt, verifyPassword, issueSession,
}));
router.get("/me", authenticateToken, (req, res) =>
  res.json({ data: req.user }),
);
router.get("/users", authenticateToken, (req, res) =>
  res.json({
    data: db.prepare("SELECT id,username FROM users ORDER BY username").all(),
  }),
);
router.post("/logout", (req, res) => {
  res.clearCookie("notion_session", cookieOptions);
  res.status(204).send();
});
router.post("/password", authenticateToken, (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id);
  if (
    typeof currentPassword !== "string" ||
    typeof newPassword !== "string" ||
    newPassword.length < 12 ||
    newPassword.length > 256
  )
    return res
      .status(400)
      .json({ error: "Use a password of 12–256 characters" });
  if (!bcrypt.compareSync(currentPassword, user.password_hash))
    return res.status(403).json({ error: "Current password is incorrect" });
  db.prepare(
    "UPDATE users SET password_hash=?,auth_version=auth_version+1 WHERE id=?",
  ).run(bcrypt.hashSync(newPassword, 12), user.id);
  res.clearCookie("notion_session", cookieOptions);
  res.json({ data: "Password changed. Sign in again." });
});
module.exports = router;
