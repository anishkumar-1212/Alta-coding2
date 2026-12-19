const Question = require("../models/Question");
const Submission = require("../models/Submission");
const PracticeProgress = require("../models/PracticeProgress");
const TopicProgress = require("../models/TopicProgress");
const Streak = require("../models/Streak");
const { formatUtcDate } = require("../services/progressService");

const HEATMAP_DAYS = 84; // 12 weeks

const buildHeatmap = (activityLog = [], now = new Date()) => {
  const counts = new Map(
    activityLog.map((entry) => [entry.date, entry.count || 0]),
  );

  const heatmap = [];
  for (let i = HEATMAP_DAYS - 1; i >= 0; i -= 1) {
    const day = new Date(now);
    day.setUTCHours(0, 0, 0, 0);
    day.setUTCDate(day.getUTCDate() - i);
    const date = formatUtcDate(day);
    heatmap.push({ date, count: counts.get(date) || 0 });
  }
  return heatmap;
};

// Return a student's org-scoped practice dashboard stats
const getDashboard = async (req, res) => {
  try {
    if (!req.organizationId) {
      return res.status(403).json({
        success: false,
        message: "Organization not found for this user",
      });
    }

    const scope = {
      organization: req.organizationId,
      user: req.user.userId,
    };

    const [
      totalAvailable,
      solvedCount,
      attemptedCount,
      streak,
      topicProgress,
      orgQuestionIds,
    ] = await Promise.all([
      Question.countDocuments({
        organization: req.organizationId,
        status: "published",
      }),
      PracticeProgress.countDocuments({ ...scope, status: "solved" }),
      PracticeProgress.countDocuments(scope),
      Streak.findOne(scope).lean(),
      TopicProgress.find(scope).sort({ solvedCount: -1, topic: 1 }).limit(20).lean(),
      Question.find({ organization: req.organizationId }).distinct("_id"),
    ]);

    const recentSubmissions = await Submission.find({
      user: req.user.userId,
      question: { $in: orgQuestionIds },
    })
      .select("-code")
      .populate("question", "title difficulty")
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    // If the student missed yesterday and hasn't solved today, effective streak is 0
    const now = new Date();
    const today = formatUtcDate(now);
    const yesterdayDate = new Date(now);
    yesterdayDate.setUTCHours(0, 0, 0, 0);
    yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
    const yesterday = formatUtcDate(yesterdayDate);

    const lastActiveDate = streak?.lastActiveDate || null;
    const isStreakActive =
      lastActiveDate === today || lastActiveDate === yesterday;
    const currentStreak = isStreakActive ? streak?.currentStreak || 0 : 0;

    return res.status(200).json({
      success: true,
      solvedCount,
      attemptedCount,
      totalAvailable,
      currentStreak,
      longestStreak: streak?.longestStreak || 0,
      lastActiveDate,
      topicProgress,
      recentSubmissions,
      heatmap: buildHeatmap(streak?.activityLog, now),
    });
  } catch (error) {
    console.error("Get practice dashboard error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to load practice dashboard",
    });
  }
};

module.exports = { getDashboard };
