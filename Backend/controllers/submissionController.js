const mongoose = require("mongoose");
const Submission = require("../models/Submission");
const Question = require("../models/Question");
const TestCase = require("../models/TestCase");
const { submissionQueue } = require("../services/queueService");
const { isLanguageSupported, languageMap } = require("../services/executionService");

const MAX_SOURCE_BYTES = 128 * 1024;

// Create a new code submission and enqueue it
const createSubmission = async (req, res) => {
  try {
    const { questionId } = req.params;
    const { code, language } = req.body;

    // Idempotency key to prevent duplicate-click double processing
    const idempotencyKey = req.headers["x-idempotency-key"];

    if (!mongoose.Types.ObjectId.isValid(questionId)) {
      return res.status(400).json({ message: "Invalid question ID" });
    }

    if (typeof code !== "string" || code.trim() === "") {
      return res.status(400).json({ message: "Code is required" });
    }
    if (Buffer.byteLength(code, "utf8") > MAX_SOURCE_BYTES) {
      return res.status(413).json({ message: "Source code must be 128 KB or smaller" });
    }

    if (!req.organizationId) {
      return res.status(403).json({ message: "Organization not found for this user" });
    }

    if (req.userRole !== "student") {
      return res.status(403).json({ message: "Only students can submit code" });
    }

    if (!isLanguageSupported(language)) {
      return res.status(400).json({
        message: `Language must be one of: ${Object.keys(languageMap).join(", ")}`,
      });
    }

    // Scope lookup to caller's organization first so cross-org draft IDs never leak status.
    const question = await Question.findOne({
      _id: questionId,
      organization: req.organizationId,
    });

    if (!question) {
      return res.status(404).json({ message: "Question not found" });
    }

    if (question.status !== "published") {
      return res.status(404).json({
        message: "Question not found",
      });
    }

    // Idempotency is scoped to the authenticated user and question; duplicate requests return the same record.
    if (idempotencyKey) {
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(idempotencyKey)) {
        return res.status(400).json({ message: "Invalid idempotency key" });
      }
      const idemJobId = `${req.user.userId}-${idempotencyKey}`;
      const job = await submissionQueue.getJob(idemJobId);
      if (job) {
        const existingSubmission = await Submission.findOne({ _id: job.data.submissionId, user: req.user.userId });
        if (existingSubmission) {
          if (existingSubmission.question.toString() !== questionId || existingSubmission.language !== language || existingSubmission.code !== code) {
            return res.status(409).json({ message: "Idempotency key was already used for a different submission" });
          }
          const safeSubmission = existingSubmission.toObject();
          delete safeSubmission.code;
          return res.status(200).json({ message: "Submission already queued", submission: safeSubmission });
        }
      }
    }

    const testCasesCount = await TestCase.countDocuments({
      question: questionId,
    });
    if (testCasesCount === 0) {
      return res
        .status(400)
        .json({ message: "No test cases found for this question" });
    }

    const submission = await Submission.create({
      question: questionId,
      user: req.user.userId,
      code,
      language,
      status: "pending",
      totalTestCases: testCasesCount,
    });

    try {
      const jobOptions = idempotencyKey ? { jobId: `${req.user.userId}-${idempotencyKey}` } : {};
      await submissionQueue.add("execute-submission", { submissionId: submission._id }, {
        ...jobOptions,
      });
      if (idempotencyKey) {
        const queuedJob = await submissionQueue.getJob(`${req.user.userId}-${idempotencyKey}`);
        const queuedSubmissionId = queuedJob?.data?.submissionId?.toString();
        if (queuedSubmissionId && queuedSubmissionId !== submission._id.toString()) {
          await Submission.findByIdAndDelete(submission._id);
          const priorSubmission = await Submission.findOne({ _id: queuedSubmissionId, user: req.user.userId });
          if (priorSubmission) {
            if (priorSubmission.question.toString() !== questionId || priorSubmission.language !== language || priorSubmission.code !== code) {
              return res.status(409).json({ message: "Idempotency key was already used for a different submission" });
            }
            const safeSubmission = priorSubmission.toObject();
            delete safeSubmission.code;
            return res.status(200).json({ message: "Submission already queued", submission: safeSubmission });
          }
        }
      }
    } catch (queueError) {
      // Do not leave an orphaned pending record when Redis rejects the enqueue.
      await Submission.findByIdAndDelete(submission._id);
      throw queueError;
    }

    return res.status(201).json({
      message: "Submission queued successfully",
      submission: {
        ...submission.toObject(),
        code: undefined,
      },
    });
  } catch (error) {
    console.error("Create submission error:", error.message);
    return res.status(500).json({
      message: "Failed to queue submission",
    });
  }
};

const getMySubmissions = async (req, res) => {
  try {
    const { questionId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(questionId)) {
      return res.status(400).json({ message: "Invalid question ID" });
    }

    if (!req.organizationId) {
      return res.status(403).json({ message: "Organization not found for this user" });
    }

    const question = await Question.findOne({
      _id: questionId,
      organization: req.organizationId,
    }).select("_id");

    if (!question) {
      return res.status(404).json({ message: "Question not found" });
    }

    const submissions = await Submission.find({
      question: questionId,
      user: req.user.userId,
    })
      .select("-code")
      .sort({ createdAt: -1 });

    return res.status(200).json(submissions);
  } catch (error) {
    console.error("Get submissions error:", error);
    return res.status(500).json({ message: "Failed to fetch submissions" });
  }
};

const getSubmissionById = async (req, res) => {
  try {
    const { submissionId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(submissionId)) {
      return res.status(400).json({ message: "Invalid submission ID" });
    }

    if (!req.organizationId) {
      return res.status(403).json({ message: "Organization not found for this user" });
    }

    const submission = await Submission.findOne({
      _id: submissionId,
      user: req.user.userId,
    }).select("-code");

    if (!submission) {
      return res.status(404).json({ message: "Submission not found" });
    }

    const question = await Question.findOne({
      _id: submission.question,
      organization: req.organizationId,
    }).select("_id");

    if (!question) {
      return res.status(404).json({ message: "Submission not found" });
    }

    return res.status(200).json(submission);
  } catch (error) {
    console.error("Get submission error:", error);
    return res.status(500).json({ message: "Failed to fetch submission" });
  }
};

module.exports = {
  createSubmission,
  getMySubmissions,
  getSubmissionById,
};
