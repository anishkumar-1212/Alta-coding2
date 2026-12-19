const mongoose = require("mongoose");

const practiceProgressSchema = new mongoose.Schema(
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
    question: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Question",
      required: true,
    },
    status: {
      type: String,
      enum: ["attempted", "solved"],
      default: "attempted",
    },
    attemptsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    acceptedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    firstSolvedAt: {
      type: Date,
      default: null,
    },
    lastSubmittedAt: {
      type: Date,
      default: Date.now,
    },
    lastLanguage: {
      type: String,
      default: "",
    },
  },
  { timestamps: true, collection: "question_practice_progress" },
);

practiceProgressSchema.index(
  { organization: 1, user: 1, question: 1 },
  { unique: true },
);
practiceProgressSchema.index({ organization: 1, user: 1, status: 1 });

module.exports = mongoose.model("PracticeProgress", practiceProgressSchema);
