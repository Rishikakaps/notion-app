const express = require("express");
const multer = require("multer");
const { authenticateToken } = require("../middleware/auth");
const { getDb, dataDir } = require("../db/connection");
const { importArchive, LIMIT_BYTES } = require("../services/importService");
const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: LIMIT_BYTES, files: 1, fields: 5 },
});
router.post("/", authenticateToken, upload.single("file"), (req, res, next) => {
  if (!req.file)
    return res
      .status(400)
      .json({ error: "Upload a workspace or Notion Markdown/CSV ZIP file" });
  try {
    res.json({
      data: importArchive(getDb(), req.user.id, req.file.buffer, dataDir),
    });
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    next(e);
  }
});
router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError)
    return res
      .status(400)
      .json({
        error:
          err.code === "LIMIT_FILE_SIZE"
            ? "ZIP exceeds the 100 MB upload limit"
            : err.message,
      });
  next(err);
});
module.exports = router;
