const mongoose = require("mongoose");

const topicProgressSchema = new mongoose.Schema(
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
    topic: {
      type: String,
      required: true,
      trim: true,
    },
    attemptedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    solvedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastSolvedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

topicProgressSchema.index(
  { organization: 1, user: 1, topic: 1 },
  { unique: true },
);

module.exports = mongoose.model("TopicProgress", topicProgressSchema);
