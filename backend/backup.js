// backup.js
//
// Render's free web service tier does NOT persist local disk across restarts/redeploys.
// This module works around that by treating a private GitHub repo as the "real"
// persistent store for our SQLite database + uploaded images:
//
//   - restoreBackup()  -> runs once at boot, BEFORE anything opens the DB file.
//                         Downloads the latest backup zip from GitHub (if any)
//                         and extracts it into backend/data/.
//   - scheduleBackup() -> runs on an interval (and on SIGTERM/SIGINT) to zip up
//                         backend/data/ and push it to GitHub as the new backup.
//
// If GITHUB_TOKEN / GITHUB_REPO aren't set, everything here is a harmless no-op,
// so this is safe to leave in for local/Docker use too.

const https = require("https");
const fs = require("fs");
const path = require("path");
const AdmZip = require("adm-zip");

const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
const GITHUB_REPO = process.env.GITHUB_REPO; // format: "yourusername/your-backup-repo"
const BACKUP_FILE_PATH = process.env.GITHUB_BACKUP_PATH || "data-backup.zip";
const BRANCH = process.env.GITHUB_BRANCH || "main";
const DATA_DIR = path.resolve(
  process.env.NOTION_DATA_DIR || path.join(__dirname, "data"),
);
let pushing = false;

const isConfigured = () => Boolean(GITHUB_TOKEN && GITHUB_REPO);

function githubRequest(method, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      hostname: "api.github.com",
      path: `/repos/${GITHUB_REPO}/contents/${BACKUP_FILE_PATH}?ref=${BRANCH}`,
      method,
      headers: {
        "User-Agent": "notion-backup-script",
        Authorization: `Bearer ${GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
        ...(payload
          ? {
              "Content-Type": "application/json",
              "Content-Length": Buffer.byteLength(payload),
            }
          : {}),
      },
    };
    const req = https.request(options, (res) => {
      let raw = "";
      res.on("data", (chunk) => (raw += chunk));
      res.on("end", () => {
        try {
          resolve({
            status: res.statusCode,
            body: raw ? JSON.parse(raw) : null,
          });
        } catch (err) {
          resolve({ status: res.statusCode, body: null });
        }
      });
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function restoreBackup() {
  if (fs.existsSync(path.join(DATA_DIR, "notion.db"))) return;
  if (!isConfigured()) {
    console.log(
      "[backup] GITHUB_TOKEN/GITHUB_REPO not set — skipping restore, starting with a fresh database.",
    );
    return;
  }
  try {
    const res = await githubRequest("GET");
    if (res.status === 200 && res.body?.content) {
      const zipBuffer = Buffer.from(res.body.content, "base64");
      const zip = new AdmZip(zipBuffer);
      let expanded = 0;
      for (const entry of zip.getEntries()) {
        if (
          entry.entryName.includes("..") ||
          entry.entryName.startsWith("/") ||
          entry.entryName.includes("\\")
        )
          throw new Error("Invalid backup path");
        expanded += entry.header.size;
        if (expanded > 512 * 1024 * 1024)
          throw new Error("Backup is too large");
      }
      fs.mkdirSync(DATA_DIR, { recursive: true });
      zip.extractAllTo(DATA_DIR, false);
      console.log(
        "[backup] Restored data/ from GitHub backup — your notes are back.",
      );
    } else if (res.status === 404) {
      console.log(
        "[backup] No backup found in the repo yet — starting fresh (this is normal on first launch).",
      );
    } else {
      console.warn("[backup] Unexpected response while restoring:", res.status);
    }
  } catch (err) {
    console.error("[backup] Restore failed, starting fresh:", err.message);
  }
}

async function pushBackup() {
  if (!isConfigured() || pushing) return;
  pushing = true;
  let snapshot;
  try {
    if (!fs.existsSync(DATA_DIR)) return;

    const zip = new AdmZip();
    // SQLite's online backup includes committed WAL data in a consistent snapshot.
    snapshot = fs.mkdtempSync(
      path.join(require("os").tmpdir(), "workspace-backup-"),
    );
    const db = require("./db/connection").getDb();
    await db.backup(path.join(snapshot, "notion.db"));
    zip.addLocalFile(path.join(snapshot, "notion.db"));
    const images = path.join(DATA_DIR, "images");
    if (fs.existsSync(images)) zip.addLocalFolder(images, "images");
    const content = zip.toBuffer().toString("base64");

    // Need the current file's sha to update it (GitHub requires this for overwrites)
    const existing = await githubRequest("GET");
    const sha = existing.status === 200 ? existing.body.sha : undefined;

    const res = await githubRequest("PUT", {
      message: `backup ${new Date().toISOString()}`,
      content,
      branch: BRANCH,
      ...(sha ? { sha } : {}),
    });

    if (res.status === 200 || res.status === 201) {
      console.log(
        "[backup] Pushed backup to GitHub at",
        new Date().toISOString(),
      );
    } else {
      console.error("[backup] Push failed:", res.status);
    }
  } catch (err) {
    console.error("[backup] Push failed:", err.message);
  } finally {
    pushing = false;
    if (snapshot) fs.rmSync(snapshot, { recursive: true, force: true });
  }
}

function scheduleBackup(intervalMs = 2 * 60 * 1000) {
  if (!isConfigured()) {
    console.log(
      "[backup] Skipping scheduled backups (GITHUB_TOKEN/GITHUB_REPO not set).",
    );
    return;
  }
  setInterval(pushBackup, intervalMs);

  // Best-effort: try to save the latest state if the process is asked to stop
  // (e.g. Render redeploying or spinning the service down).
  const flushAndExit = async () => {
    await pushBackup();
    process.exit(0);
  };
  process.on("SIGTERM", flushAndExit);
  process.on("SIGINT", flushAndExit);
}

module.exports = { restoreBackup, pushBackup, scheduleBackup };
