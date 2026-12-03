const bcrypt = require("bcryptjs");
const { v4: uuid } = require("uuid");
function runSeed(db) {
  for (const slot of [1, 2]) {
    const name =
      process.env[`USER${slot}_NAME`] || (slot === 1 ? "admin" : null);
    if (!name || db.prepare("SELECT id FROM users WHERE username=?").get(name))
      continue;
    const password = process.env[`USER${slot}_PASS`];
    if (!password || password.length < 12)
      throw new Error(
        `Set USER${slot}_PASS to at least 12 characters before creating ${name}`,
      );
    db.prepare("INSERT INTO users(id,username,password_hash)VALUES(?,?,?)").run(
      uuid(),
      name,
      bcrypt.hashSync(password, 12),
    );
  }
}
module.exports = { runSeed };
