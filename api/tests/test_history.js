// Run: node --test tests/test_history.js (no database needed)
const test = require("node:test");
const assert = require("node:assert");
const app = require("../src/app");
const AqiSnapshot = require("../models/AqiSnapshot");
const AqiHistory = require("../models/AqiHistory");

const chain = (value) => ({ sort() { return this; }, lean: async () => value });

async function get(path) {
  const server = app.listen(0);
  const res = await fetch(`http://localhost:${server.address().port}${path}`);
  const body = await res.json();
  server.close();
  return { status: res.status, body };
}

test("history returns stored readings", async (t) => {
  const rows = [{ date: "2026-12-25 10:00:00", aqi: 90 }];
  t.mock.method(AqiHistory, "find", () => chain(rows));
  assert.deepStrictEqual((await get("/api/aqi/Delhi/history?days=7")).body, { data: rows });
});

test("forecast drops past days and returns at most 3", async (t) => {
  const forecast = ["2000-01-01", "2999-01-01", "2999-01-02", "2999-01-03", "2999-01-04"].map((date) => ({ date }));
  t.mock.method(AqiSnapshot, "findOne", () => chain({ forecast }));
  const { body } = await get("/api/aqi/forecast/Delhi");
  assert.deepStrictEqual(body.forecast, forecast.slice(1, 4));
});

test("forecast 404s for unknown city", async (t) => {
  t.mock.method(AqiSnapshot, "findOne", () => chain(null));
  assert.strictEqual((await get("/api/aqi/forecast/Nowhere")).status, 404);
});
