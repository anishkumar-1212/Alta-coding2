const Question = require("../models/Question");
const PracticeProgress = require("../models/PracticeProgress");
const TopicProgress = require("../models/TopicProgress");
const Streak = require("../models/Streak");

const formatUtcDate = (date = new Date()) => date.toISOString().slice(0, 10);

const getYesterdayUtcDate = (dateStr) => {
  const date = new Date(`${dateStr}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return formatUtcDate(date);
};

// Deterministically update practice progress, topic progress, and streak
// from a real worker-persisted submission verdict (never from client state or AI).
const updateProgressForSubmission = async (submission, now = new Date()) => {
  if (!submission || !submission.user || !submission.question) return null;

  const isAccepted = submission.status === "accepted";
  const isFailureInfra = submission.status === "failed";
  if (isFailureInfra) return null;

  const question = await Question.findById(submission.question).select("organization topics");
  if (!question || !question.organization) return null;

  const scope = {
    organization: question.organization,
    user: submission.user,
  };

  // 1. Update per-question PracticeProgress
  const existing = await PracticeProgress.findOne({
    ...scope,
    question: question._id,
  });

  const isFirstAttempt = !existing;
  const wasAlreadySolved = existing?.status === "solved";

  const progress = existing || new PracticeProgress({
    ...scope,
    question: question._id,
    status: "attempted",
    attemptsCount: 0,
    acceptedCount: 0,
  });

  progress.attemptsCount += 1;
  progress.lastSubmittedAt = now;
  progress.lastLanguage = submission.language || progress.lastLanguage;

  if (isAccepted) {
    progress.acceptedCount += 1;
    progress.status = "solved";
    if (!progress.firstSolvedAt) {
      progress.firstSolvedAt = now;
    }
  }

  await progress.save();

  // 2. Update TopicProgress (only count distinct questions once per metric)
  const topics = Array.isArray(question.topics)
    ? [...new Set(question.topics.map((t) => String(t).trim()).filter(Boolean))]
    : [];

  for (const topic of topics) {
    const inc = {};
    if (isFirstAttempt) inc.attemptedCount = 1;
    if (isAccepted && !wasAlreadySolved) inc.solvedCount = 1;

    const update = {};
    if (Object.keys(inc).length > 0) update.$inc = inc;
    if (isAccepted && !wasAlreadySolved) update.$set = { lastSolvedAt: now };

    if (Object.keys(update).length > 0) {
      await TopicProgress.findOneAndUpdate(
        { ...scope, topic },
        update,
        { upsert: true, returnDocument: "after" },
      );
    }
  }

  // 3. Update Streak strictly on real Accepted verdicts
  if (isAccepted) {
    const today = formatUtcDate(now);
    const yesterday = getYesterdayUtcDate(today);

    const streak = (await Streak.findOne(scope)) || new Streak(scope);

    if (streak.lastActiveDate === today) {
      // Same day: keep currentStreak unchanged, increment heatmap count
    } else if (streak.lastActiveDate === yesterday) {
      streak.currentStreak += 1;
      streak.lastActiveDate = today;
    } else {
      streak.currentStreak = 1;
      streak.lastActiveDate = today;
    }

    if (streak.currentStreak > streak.longestStreak) {
      streak.longestStreak = streak.currentStreak;
    }

    const entry = streak.activityLog.find((item) => item.date === today);
    if (entry) {
      entry.count += 1;
    } else {
      streak.activityLog.push({ date: today, count: 1 });
      // Retain the latest 365 active days
      if (streak.activityLog.length > 365) {
        streak.activityLog.sort((a, b) => a.date.localeCompare(b.date));
        streak.activityLog = streak.activityLog.slice(-365);
      }
    }

    await streak.save();
  }

  return { isFirstAttempt, wasAlreadySolved, isAccepted };
};

module.exports = {
  updateProgressForSubmission,
  formatUtcDate,
};
