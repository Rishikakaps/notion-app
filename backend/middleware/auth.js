const jwt = require("jsonwebtoken");
function readToken(req) {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7);
  return (req.headers.cookie || "")
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith("notion_session="))
    ?.slice("notion_session=".length);
}
function authenticateToken(req, res, next) {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: "Unauthorized" });
  try {
    const user = jwt.verify(token, process.env.JWT_SECRET);
    if (
      (require("../db/connection")
        .getDb()
        .prepare("SELECT auth_version FROM users WHERE id=?")
        .get(user.id)?.auth_version ?? -1) !== (user.version ?? 0)
    )
      return res.status(401).json({ error: "Unauthorized" });
    req.user = { id: user.id, username: user.username };
    next();
  } catch {
    res.status(401).json({ error: "Unauthorized" });
  }
}
module.exports = { authenticateToken, readToken };
