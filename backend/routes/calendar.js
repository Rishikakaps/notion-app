const express = require("express");
const { getDb } = require("../db/connection");
const { authenticateToken } = require("../middleware/auth");
const { createService } = require("../services/googleCalendar");
const router = express.Router();
const service = createService(getDb());
router.use(authenticateToken);
const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res)).catch(next);
router.get("/status", (req, res) =>
  res.json({ data: service.status(req.user.id) }),
);
router.post(
  "/connect",
  wrap(async (req, res) =>
    res.json({ data: await service.begin(req.user.id) }),
  ),
);
router.get(
  "/callback",
  wrap(async (req, res) => {
    if (req.query.error) return res.redirect("/settings?calendar=cancelled");
    await service.complete(req.user.id, req.query.state, req.query.code);
    res.setHeader("Referrer-Policy", "no-referrer");
    res.redirect("/settings?calendar=connected");
  }),
);
router.delete(
  "/connection",
  wrap(async (req, res) => {
    await service.disconnect(req.user.id);
    res.status(204).send();
  }),
);
router.get(
  "/calendars",
  wrap(async (req, res) =>
    res.json({ data: await service.calendars(req.user.id) }),
  ),
);
router.get(
  "/events",
  wrap(async (req, res) =>
    res.json({
      data: await service.events(
        req.user.id,
        String(req.query.calendarId || "primary"),
        req.query.start,
        req.query.end,
      ),
    }),
  ),
);
router.post(
  "/publish/:rowId",
  wrap(async (req, res) =>
    res.json({
      data: await service.publish(
        req.user.id,
        req.params.rowId,
        req.body.datePropertyId,
      ),
    }),
  ),
);
module.exports = router;
