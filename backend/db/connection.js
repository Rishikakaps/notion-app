const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

const dataDir = path.resolve(
  process.env.NOTION_DATA_DIR || path.join(__dirname, "..", "data"),
);
let connection;
function getDb() {
  if (!connection) {
    fs.mkdirSync(path.join(dataDir, "images"), { recursive: true });
    connection = new Database(path.join(dataDir, "notion.db"));
    connection.pragma("journal_mode = WAL");
    connection.pragma("foreign_keys = ON");
    connection.pragma("busy_timeout = 5000");
    require("./schema").runSchema(connection);
  }
  return connection;
}
function closeDb() {
  if (connection) connection.close();
  connection = undefined;
}
module.exports = { getDb, closeDb, dataDir };
