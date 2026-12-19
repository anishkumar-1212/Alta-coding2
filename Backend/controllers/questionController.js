const mongoose = require("mongoose");
const Question = require("../models/Question");
const QuestionVersion = require("../models/QuestionVersion");
const Submission = require("../models/Submission");
const SubmissionTestResult = require("../models/SubmissionTestResult");
const TestCase = require("../models/TestCase");

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

// Get all questions

const getQuestions = async (req, res) => {
  try {
    const isStudent = req.userRole === "student";

    // Ensure organization is available
    if (!req.organizationId) {
      return res.status(403).json({
        success: false,
        message: "Organization not found for this user",
      });
    }

    // Pagination
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    // Organization isolation
    const filter = {
      organization: req.organizationId,
    };

    // Students can only see published questions
    if (isStudent) {
      filter.status = "published";
    }

    // Difficulty, topic, solvedStatus, and search filters
    const { difficulty, topic, search, solvedStatus } = req.query;

    if (difficulty) {
      if (!["easy", "medium", "hard"].includes(difficulty)) {
        return res.status(400).json({
          success: false,
          message: "Invalid difficulty",
        });
      }

      filter.difficulty = difficulty;
    }

    // Topic filter
    if (topic) {
      filter.topics = topic;
    }

    // Solved status filter (students only)
    if (solvedStatus) {
      if (!["solved", "unsolved"].includes(solvedStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid solvedStatus filter",
        });
      }

      if (isStudent) {
        const orgSolvedIds = await Submission.distinct("question", {
          user: req.user.userId,
          status: "accepted",
        });
        if (solvedStatus === "solved") {
          filter._id = { $in: orgSolvedIds };
        } else {
          filter._id = { $nin: orgSolvedIds };
        }
      }
    }

    // Search by title
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.title = {
        $regex: escapedSearch,
        $options: "i",
      };
    }

    // Fetch questions and total count
    const [questions, totalQuestions] = await Promise.all([
      Question.find(filter)
        .populate("createdBy", "name")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),

      Question.countDocuments(filter),
    ]);

    // Find questions solved by this student and compute acceptance rates in one pass
    const pageQuestionIds = questions.map((q) => q._id);
    const [solvedQuestionIds, submissionStats] = await Promise.all([
      isStudent
        ? Submission.distinct("question", {
            user: req.user.userId,
            status: "accepted",
            question: { $in: pageQuestionIds },
          })
        : Promise.resolve([]),
      pageQuestionIds.length
        ? Submission.aggregate([
            {
              $match: {
                question: { $in: pageQuestionIds },
                status: {
                  $in: [
                    "accepted",
                    "wrong_answer",
                    "runtime_error",
                    "compilation_error",
                    "time_limit_exceeded",
                  ],
                },
              },
            },
            {
              $group: {
                _id: "$question",
                total: { $sum: 1 },
                accepted: {
                  $sum: { $cond: [{ $eq: ["$status", "accepted"] }, 1, 0] },
                },
              },
            },
          ])
        : Promise.resolve([]),
    ]);

    const solvedSet = new Set(solvedQuestionIds.map((id) => id.toString()));
    const acceptanceMap = new Map(
      submissionStats.map((stat) => [
        stat._id.toString(),
        stat.total > 0 ? Math.round((stat.accepted / stat.total) * 1000) / 10 : null,
      ]),
    );

    const questionsWithProgress = questions.map((question) => {
      const questionObject = question.toObject();
      const qId = question._id.toString();

      return {
        ...questionObject,
        isSolved: isStudent ? solvedSet.has(qId) : undefined,
        acceptanceRate: acceptanceMap.has(qId) ? acceptanceMap.get(qId) : null,
      };
    });

    return res.status(200).json({
      success: true,
      count: totalQuestions,
      page,
      limit,
      totalPages: Math.ceil(totalQuestions / limit),
      questions: questionsWithProgress,
    });
  } catch (error) {
    console.error("Get questions error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch questions",
    });
  }
};

// Get one question by ID
const getQuestionById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid question ID",
      });
    }

    const question = await Question.findOne({ _id: id, organization: req.organizationId }).populate("createdBy", "name");

    if (!question) {
      return res.status(404).json({
        success: false,
        message: "Question not found",
      });
    }

    // Students can only view published questions (use DB membership role, not stale JWT claim)
    if (req.userRole === "student" && question.status !== "published") {
      return res.status(404).json({
        success: false,
        message: "Question not found",
      });
    }

    res.status(200).json({
      success: true,
      question,
    });
  } catch (error) {
    console.error("Get question error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to fetch question",
    });
  }
};

// Create a new question
const createQuestion = async (req, res) => {
  try {
    const {
      title,
      description,
      difficulty,
      topics,
      constraints,
      inputFormat,
      outputFormat,
      sampleInput,
      sampleOutput,
      explanation,
    } = req.body;

    if (typeof title !== "string" || !title.trim() || typeof description !== "string" || !description.trim()) {
      return res.status(400).json({
        success: false,
        message: "Title and description are required",
      });
    }

    // Ensure authenticated user's organization is available
    if (!req.organizationId) {
      return res.status(403).json({
        success: false,
        message: "Organization not found for this user",
      });
    }

    const question = await Question.create({
      title,
      description,
      difficulty,
      topics,
      constraints,
      inputFormat,
      outputFormat,
      sampleInput,
      sampleOutput,
      explanation,

      // Assign organization from authenticated membership
      organization: req.organizationId,

      status: "draft",
      createdBy: req.user.userId,
    });

    return res.status(201).json({
      success: true,
      message: "Question created successfully as draft",
      question,
    });
  } catch (error) {
    console.error("Create question error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to create question",
    });
  }
};

// Update a question
const updateQuestion = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid question ID",
      });
    }

    const question = await Question.findOne({ _id: id, organization: req.organizationId });

    if (!question) {
      return res.status(404).json({
        success: false,
        message: "Question not found",
      });
    }

    const isOwner = question.createdBy.toString() === req.user.userId;

    const isAdmin = req.userRole === "admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "You can only update your own questions",
      });
    }

    const allowedFields = [
      "title",
      "description",
      "difficulty",
      "topics",
      "constraints",
      "inputFormat",
      "outputFormat",
      "sampleInput",
      "sampleOutput",
      "explanation",
    ];

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        question[field] = req.body[field];
      }
    });

    // Status must be changed only through publish/unpublish routes

    await question.save();

    res.status(200).json({
      success: true,
      message: "Question updated successfully",
      question,
    });
  } catch (error) {
    console.error("Update question error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to update question",
    });
  }
};

// Delete a question
const deleteQuestion = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid question ID",
      });
    }

    const question = await Question.findOne({ _id: id, organization: req.organizationId });

    if (!question) {
      return res.status(404).json({
        success: false,
        message: "Question not found",
      });
    }

    const isOwner = question.createdBy.toString() === req.user.userId;

    const isAdmin = req.userRole === "admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "You can only delete your own questions",
      });
    }

    const testCases = await TestCase.find({ question: question._id }).select("_id");
    const submissions = await Submission.find({ question: question._id }).select("_id");
    const submissionIds = submissions.map((submission) => submission._id);
    await SubmissionTestResult.deleteMany({
      $or: [
        { submission: { $in: submissionIds } },
        { testCase: { $in: testCases.map((testCase) => testCase._id) } },
      ],
    });
    await Submission.deleteMany({ question: question._id });
    await TestCase.deleteMany({ question: question._id });
    await QuestionVersion.deleteMany({ question: question._id });
    await question.deleteOne();

    res.status(200).json({
      success: true,
      message: "Question deleted successfully",
    });
  } catch (error) {
    console.error("Delete question error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to delete question",
    });
  }
};

// Publish a question
const publishQuestion = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid question ID",
      });
    }

    const question = await Question.findOne({ _id: id, organization: req.organizationId });

    if (!question) {
      return res.status(404).json({
        success: false,
        message: "Question not found",
      });
    }

    const isOwner = question.createdBy.toString() === req.user.userId;

    const isAdmin = req.userRole === "admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to publish this question",
      });
    }

    if (!question.title.trim() || !question.description.trim()) {
      return res.status(400).json({ success: false, message: "A title and problem description are required before publishing" });
    }
    if (!(await TestCase.exists({ question: question._id }))) {
      return res.status(400).json({ success: false, message: "Add at least one test case before publishing" });
    }

    const latestVersion = await QuestionVersion.findOne({
      question: question._id,
    }).sort({ version: -1 });

    const nextVersion = latestVersion ? latestVersion.version + 1 : 1;

    const questionVersion = await QuestionVersion.create({
      question: question._id,
      version: nextVersion,
      title: question.title,
      description: question.description,
      difficulty: question.difficulty,
      topics: question.topics,
      constraints: question.constraints,
      inputFormat: question.inputFormat,
      outputFormat: question.outputFormat,
      sampleInput: question.sampleInput,
      sampleOutput: question.sampleOutput,
      explanation: question.explanation,
      publishedBy: req.user.userId,
    });

    question.status = "published";

    await question.save();

    res.status(200).json({
      success: true,
      message: "Question published successfully",
      question,
      version: questionVersion,
    });
  } catch (error) {
    console.error("Publish question error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to publish question",
    });
  }
};

// Unpublish a question
const unpublishQuestion = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid question ID",
      });
    }

    const question = await Question.findOne({ _id: id, organization: req.organizationId });

    if (!question) {
      return res.status(404).json({
        success: false,
        message: "Question not found",
      });
    }

    const isOwner = question.createdBy.toString() === req.user.userId;

    const isAdmin = req.userRole === "admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to unpublish this question",
      });
    }

    if (question.status !== "published") {
      return res.status(400).json({
        success: false,
        message: "Question is already unpublished",
      });
    }

    question.status = "draft";

    await question.save();

    res.status(200).json({
      success: true,
      message: "Question unpublished successfully",
      question,
    });
  } catch (error) {
    console.error("Unpublish question error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to unpublish question",
    });
  }
};

module.exports = {
  getQuestions,
  getQuestionById,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  publishQuestion,
  unpublishQuestion,
};
