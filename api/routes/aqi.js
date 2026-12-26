/**
 * AQI routes â€” mounted at /api/aqi
 *
 * GET /api/aqi            â€” all cities sorted by aqi desc
 * GET /api/aqi/fresh      â€” Live/Recent cities only
 * GET /api/aqi/rankings   â€” ranked list + summary stats
 * GET /api/aqi/:city      â€” single city by name (case-insensitive)
 *
 * /fresh and /rankings MUST be declared before /:city
 * to prevent Express treating them as city params.
 */

const { Router } = require("express");
const AqiSnapshot = require("../models/AqiSnapshot");

const AqiHistory = require("../models/AqiHistory");

const router = Router();

/** Case-insensitive exact match, with regex characters in user input escaped. */
const cityMatch = (name) =>
  new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

/**
 * GET /api/aqi
 * Returns all cities sorted by aqi descending.
 * One document per city â€” no aggregation needed.
 */
router.get("/", async (_req, res, next) => {
  try {
    const snapshots = await AqiSnapshot
      .find({}, { __v: 0, _id: 0 })
      .sort({ aqi: -1 })
      .lean();

    res.json({ count: snapshots.length, data: snapshots });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/aqi/fresh
 * Returns only cities with freshness "Live" or "Recent".
 */
router.get("/fresh", async (_req, res, next) => {
  try {
    const snapshots = await AqiSnapshot
      .find(
        { freshness: { $in: ["Live", "Recent"] } },
        { __v: 0, _id: 0 }
      )
      .sort({ aqi: -1 })
      .lean();

    res.json({ count: snapshots.length, data: snapshots });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/aqi/rankings
 * Returns all cities ranked by aqi with summary statistics.
 */
router.get("/rankings", async (_req, res, next) => {
  try {
    const cities = (await AqiSnapshot
      .find({}, { __v: 0, _id: 0 })
      .lean())
      .filter((c) => c.aqi != null)
      .sort((a, b) => b.aqi - a.aqi);

    const rankings = cities.map((city, i) => ({ ...city, rank: i + 1 }));

    const average_aqi =
      cities.length > 0
        ? Math.round((cities.reduce((a, b) => a + b.aqi, 0) / cities.length) * 10) / 10
        : null;

    res.json({
      total: rankings.length,
      most_polluted: rankings[0]?.city ?? null,
      cleanest: rankings[rankings.length - 1]?.city ?? null,
      average_aqi,
      rankings,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/aqi/:city
 * Returns a single city snapshot by name (case-insensitive).
 */
router.get("/:city", async (req, res, next) => {
  try {
    const snapshot = await AqiSnapshot
      .findOne({ city: cityMatch(req.params.city) }, { __v: 0, _id: 0 })
      .lean();

    if (!snapshot) {
      return res.status(404).json({ error: "City not found" });
    }

    res.json(snapshot);
  } catch (err) {
    next(err);
  }
});

/** GET /api/aqi/forecast/:city: up to 3 days from today (UTC). */
router.get("/forecast/:city", async (req, res, next) => {
  try {
    const snapshot = await AqiSnapshot
      .findOne({ city: cityMatch(req.params.city) }, { forecast: 1, _id: 0 })
      .lean();
    if (!snapshot) return res.status(404).json({ error: "City not found" });

    const today = new Date().toISOString().slice(0, 10);
    res.json({ forecast: (snapshot.forecast ?? []).filter((d) => d.date >= today).slice(0, 3) });
  } catch (err) {
    next(err);
  }
});

/** GET /api/aqi/:city/history?days=7: readings oldest first (max 90 days). */
router.get("/:city/history", async (req, res, next) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 7, 1), 90);
    const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
    const data = await AqiHistory
      .find({ city: cityMatch(req.params.city), date: { $gte: since } }, { _id: 0, date: 1, aqi: 1 })
      .sort({ date: 1 })
      .lean();
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
