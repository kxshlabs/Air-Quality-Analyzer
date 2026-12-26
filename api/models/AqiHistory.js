/** One AQI reading per city per station timestamp, written by backend/src/db_writer.py. */
const { Schema, model } = require("mongoose");

const AqiHistorySchema = new Schema(
  { city: String, date: String, aqi: Number },
  { collection: "aqi_history" }
);
AqiHistorySchema.index({ city: 1, date: 1 }, { unique: true });

module.exports = model("AqiHistory", AqiHistorySchema);
