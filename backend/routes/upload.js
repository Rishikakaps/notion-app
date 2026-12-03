const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { v4: uuid } = require("uuid");
const { authenticateToken } = require("../middleware/auth");
const { getAccess } = require("../middleware/access");
const { getDb, dataDir } = require("../db/connection");
const router = express.Router();
const dir = path.join(dataDir, "images");
fs.mkdirSync(dir, { recursive: true });
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 10 },
});
function imageType(b) {
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return ["image/png", ".png"];
  if (b[0] === 255 && b[1] === 216 && b[2] === 255)
    return ["image/jpeg", ".jpg"];
  if (["GIF87a", "GIF89a"].includes(b.subarray(0, 6).toString()))
    return ["image/gif", ".gif"];
  if (
    b.subarray(0, 4).toString() === "RIFF" &&
    b.subarray(8, 12).toString() === "WEBP"
  )
    return ["image/webp", ".webp"];
  return null;
}
router.post(
  ["/image", "/file"],
  authenticateToken,
  upload.single("file"),
  (req, res) => {
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });
    const db = getDb(),
      pageId = req.body.pageId || req.body.page_id || null;
    if (pageId && !getAccess(db, req.user.id, pageId).canEdit)
      return res
        .status(403)
        .json({ error: "Cannot attach files to this page" });
    const image = imageType(req.file.buffer);
    if (req.path === "/image" && !image)
      return res
        .status(400)
        .json({ error: "Use PNG, JPEG, GIF or WebP images" });
    const safeExt = /^\.[a-z0-9]{1,8}$/i.test(
      path.extname(req.file.originalname),
    )
      ? path.extname(req.file.originalname).toLowerCase()
      : ".bin";
    const filename = uuid() + (image ? image[1] : safeExt);
    const mime = image
      ? image[0]
      : /^audio\/(mpeg|ogg|wav|webm|mp4)$|^video\/(mp4|webm|ogg)$|^application\/pdf$/.test(
            req.file.mimetype,
          )
        ? req.file.mimetype
        : "application/octet-stream";
    fs.writeFileSync(path.join(dir, filename), req.file.buffer);
    try {
      db.prepare(
        "INSERT INTO assets(filename,owner_id,page_id,name,mime,size)VALUES(?,?,?,?,?,?)",
      ).run(
        filename,
        req.user.id,
        pageId,
        req.file.originalname.slice(0, 250),
        mime,
        req.file.size,
      );
    } catch (e) {
      fs.unlinkSync(path.join(dir, filename));
      throw e;
    }
    res
      .status(201)
      .json({
        data: {
          url: "/api/images/" + filename,
          name: req.file.originalname,
          size: req.file.size,
          mime,
        },
      });
  },
);
router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError)
    return res.status(400).json({ error: err.message });
  next(err);
});
module.exports = router;
