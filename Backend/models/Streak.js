const mongoose = require("mongoose");

const activityEntrySchema = new mongoose.Schema(
  {
    date: {
      type: String, // YYYY-MM-DD (UTC)
      required: true,
    },
    count: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  { _id: false },
);

const streakSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    currentStreak: {
      type: Number,
      default: 0,
      min: 0,
    },
    longestStreak: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastActiveDate: {
      type: String, // YYYY-MM-DD (UTC)
      default: null,
    },
    activityLog: {
      type: [activityEntrySchema],
      default: [],
    },
  },
  { timestamps: true },
);

streakSchema.index({ organization: 1, user: 1 }, { unique: true });

module.exports = mongoose.model("Streak", streakSchema);
