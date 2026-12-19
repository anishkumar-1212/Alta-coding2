const mongoose = require("mongoose");
const TestCase = require("../models/TestCase");
const Question = require("../models/Question");
const SubmissionTestResult = require("../models/SubmissionTestResult");

const allowedVisibility = ["sample", "hidden"];

// Check whether the logged-in user can manage the question
function canManageQuestion(question, req) {
  if (!question || !req.user || !req.userRole) {
    return false;
  }

  // Admin can manage all questions within their organization
  if (req.userRole === "admin") {
    return true;
  }

  // Faculty can manage only their own questions
  if (req.userRole === "faculty") {
    return (
      question.createdBy && question.createdBy.toString() === req.user.userId
    );
  }

  return false;
}

// Common error handler
function handleError(res, error, defaultMessage) {
  console.error(error);

  if (error.name === "ValidationError" || error.name === "CastError") {
    return res.status(400).json({
      message: "Invalid test case data",
    });
  }

  return res.status(500).json({
    message: defaultMessage,
  });
}

// Get test cases for a question
const getTestCases = async (req, res) => {
  try {
    const { questionId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(questionId)) {
      return res.status(400).json({
        message: "Invalid question ID",
      });
    }

    if (!req.organizationId) {
      return res.status(403).json({
        message: "Organization not found for this user",
      });
    }

    // Only retrieve questions belonging to this organization
    const question = await Question.findOne({
      _id: questionId,
      organization: req.organizationId,
    });

    if (!question) {
      return res.status(404).json({
        message: "Question not found",
      });
    }

    const isStudent = req.userRole === "student";
    const isStaff = req.userRole === "faculty" || req.userRole === "admin";

    if (!isStudent && !isStaff) {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    // Only the owning faculty or an organization admin can view full/hidden test cases
    if (isStaff && !canManageQuestion(question, req)) {
      return res.status(403).json({
        message: "You are not allowed to view test cases for this question",
      });
    }

    // Students cannot access test cases for unpublished questions
    if (isStudent && question.status !== "published") {
      return res.status(404).json({
        message: "Question not found",
      });
    }

    const filter = {
      question: questionId,
    };

    // Students receive only sample test cases
    if (isStudent) {
      filter.visibility = "sample";
    }

    const testCases = await TestCase.find(filter).sort({
      order: 1,
      createdAt: 1,
    });

    // Return only safe fields to students
    if (isStudent) {
      const safeTestCases = testCases.map((testCase) => ({
        _id: testCase._id,
        question: testCase.question,
        input: testCase.input,
        expectedOutput: testCase.expectedOutput,
        visibility: testCase.visibility,
        order: testCase.order,
      }));

      return res.json(safeTestCases);
    }

    return res.json(testCases);
  } catch (error) {
    return handleError(res, error, "Failed to fetch test cases");
  }
};

// Create a test case
const createTestCase = async (req, res) => {
  try {
    const { questionId } = req.params;
    const { input, expectedOutput, visibility, order, explanation } = req.body;

    if (!mongoose.Types.ObjectId.isValid(questionId)) {
      return res.status(400).json({
        message: "Invalid question ID",
      });
    }

    if (!req.organizationId) {
      return res.status(403).json({
        message: "Organization not found for this user",
      });
    }

    if (typeof input !== "string") {
      return res.status(400).json({
        message: "Input must be provided as a string (empty stdin is allowed)",
      });
    }

    if (typeof expectedOutput !== "string") {
      return res.status(400).json({
        message: "Expected output must be provided as a string (empty output is allowed)",
      });
    }
    if (Buffer.byteLength(input, "utf8") > 512 * 1024 || Buffer.byteLength(expectedOutput, "utf8") > 512 * 1024) {
      return res.status(413).json({ message: "Test input and expected output must each be 512 KB or smaller" });
    }

    if (visibility !== undefined && !allowedVisibility.includes(visibility)) {
      return res.status(400).json({
        message: "Visibility must be either sample or hidden",
      });
    }

    const finalOrder = order === undefined ? 0 : order;

    if (!Number.isInteger(finalOrder) || finalOrder < 0) {
      return res.status(400).json({
        message: "Order must be a non-negative integer",
      });
    }

    if (explanation !== undefined && typeof explanation !== "string") {
      return res.status(400).json({
        message: "Explanation must be a string",
      });
    }

    // Find question only within the user's organization
    const question = await Question.findOne({
      _id: questionId,
      organization: req.organizationId,
    });

    if (!question) {
      return res.status(404).json({
        message: "Question not found",
      });
    }

    if (!canManageQuestion(question, req)) {
      return res.status(403).json({
        message: "You are not allowed to add test cases to this question",
      });
    }

    const testCase = await TestCase.create({
      question: questionId,
      input,
      expectedOutput,
      visibility: visibility === undefined ? "sample" : visibility,
      order: finalOrder,
      explanation: explanation === undefined ? "" : explanation,
    });

    return res.status(201).json({
      message: "Test case created successfully",
      testCase,
    });
  } catch (error) {
    return handleError(res, error, "Failed to create test case");
  }
};

// Update a test case
const updateTestCase = async (req, res) => {
  try {
    const { testCaseId } = req.params;
    const { input, expectedOutput, visibility, order, explanation } = req.body;

    if (!mongoose.Types.ObjectId.isValid(testCaseId)) {
      return res.status(400).json({
        message: "Invalid test case ID",
      });
    }

    if (!req.organizationId) {
      return res.status(403).json({
        message: "Organization not found for this user",
      });
    }

    const testCase = await TestCase.findById(testCaseId);

    if (!testCase) {
      return res.status(404).json({
        message: "Test case not found",
      });
    }

    // Verify that the related question belongs to this organization
    const question = await Question.findOne({
      _id: testCase.question,
      organization: req.organizationId,
    });

    if (!question) {
      return res.status(404).json({
        message: "Test case not found",
      });
    }

    if (!canManageQuestion(question, req)) {
      return res.status(403).json({
        message: "You are not allowed to update this test case",
      });
    }

    if (input !== undefined) {
      if (typeof input !== "string") {
        return res.status(400).json({
          message: "Input must be a string (empty stdin is allowed)",
        });
      }

      testCase.input = input;
    }

    if (expectedOutput !== undefined) {
      if (typeof expectedOutput !== "string") {
        return res.status(400).json({
          message: "Expected output must be a string (empty output is allowed)",
        });
      }

      testCase.expectedOutput = expectedOutput;
    }

    if (Buffer.byteLength(testCase.input, "utf8") > 512 * 1024 || Buffer.byteLength(testCase.expectedOutput, "utf8") > 512 * 1024) {
      return res.status(413).json({ message: "Test input and expected output must each be 512 KB or smaller" });
    }

    if (visibility !== undefined) {
      if (!allowedVisibility.includes(visibility)) {
        return res.status(400).json({
          message: "Visibility must be either sample or hidden",
        });
      }

      testCase.visibility = visibility;
    }

    if (order !== undefined) {
      if (!Number.isInteger(order) || order < 0) {
        return res.status(400).json({
          message: "Order must be a non-negative integer",
        });
      }

      testCase.order = order;
    }

    if (explanation !== undefined) {
      if (typeof explanation !== "string") {
        return res.status(400).json({
          message: "Explanation must be a string",
        });
      }

      testCase.explanation = explanation;
    }

    await testCase.save();

    return res.json({
      message: "Test case updated successfully",
      testCase,
    });
  } catch (error) {
    return handleError(res, error, "Failed to update test case");
  }
};

// Delete a test case
const deleteTestCase = async (req, res) => {
  try {
    const { testCaseId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(testCaseId)) {
      return res.status(400).json({
        message: "Invalid test case ID",
      });
    }

    if (!req.organizationId) {
      return res.status(403).json({
        message: "Organization not found for this user",
      });
    }

    const testCase = await TestCase.findById(testCaseId);

    if (!testCase) {
      return res.status(404).json({
        message: "Test case not found",
      });
    }

    // Verify organization ownership through the related question
    const question = await Question.findOne({
      _id: testCase.question,
      organization: req.organizationId,
    });

    if (!question) {
      return res.status(404).json({
        message: "Test case not found",
      });
    }

    if (!canManageQuestion(question, req)) {
      return res.status(403).json({
        message: "You are not allowed to delete this test case",
      });
    }

    // Remove dependent result rows so no orphaned records remain
    await SubmissionTestResult.deleteMany({ testCase: testCaseId });
    await TestCase.findByIdAndDelete(testCaseId);

    return res.json({
      message: "Test case deleted successfully",
    });
  } catch (error) {
    return handleError(res, error, "Failed to delete test case");
  }
};

// Reorder all test cases for a question atomically
const reorderTestCases = async (req, res) => {
  try {
    const { questionId } = req.params;
    const { orderedIds } = req.body;

    if (!mongoose.Types.ObjectId.isValid(questionId)) {
      return res.status(400).json({
        message: "Invalid question ID",
      });
    }

    if (!req.organizationId) {
      return res.status(403).json({
        message: "Organization not found for this user",
      });
    }

    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return res.status(400).json({
        message: "orderedIds must be a non-empty array of test case IDs",
      });
    }

    const normalizedIds = orderedIds.map((id) => (typeof id === "string" ? id.trim() : ""));
    if (normalizedIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
      return res.status(400).json({
        message: "All orderedIds must be valid test case IDs",
      });
    }

    if (new Set(normalizedIds).size !== normalizedIds.length) {
      return res.status(400).json({
        message: "orderedIds must not contain duplicate IDs",
      });
    }

    const question = await Question.findOne({
      _id: questionId,
      organization: req.organizationId,
    });

    if (!question) {
      return res.status(404).json({
        message: "Question not found",
      });
    }

    if (!canManageQuestion(question, req)) {
      return res.status(403).json({
        message: "You are not allowed to reorder test cases for this question",
      });
    }

    const existingTestCases = await TestCase.find({ question: questionId }).select("_id");
    const existingIdSet = new Set(existingTestCases.map((tc) => tc._id.toString()));

    // Require an exact match so callers cannot inject foreign IDs or silently drop cases
    if (
      normalizedIds.length !== existingIdSet.size ||
      normalizedIds.some((id) => !existingIdSet.has(id))
    ) {
      return res.status(400).json({
        message: "orderedIds must contain every test case belonging to this question exactly once",
      });
    }

    await TestCase.bulkWrite(
      normalizedIds.map((id, index) => ({
        updateOne: {
          filter: { _id: id, question: questionId },
          update: { $set: { order: index } },
        },
      })),
    );

    const updatedTestCases = await TestCase.find({ question: questionId }).sort({
      order: 1,
      createdAt: 1,
    });

    return res.json({
      message: "Test cases reordered successfully",
      testCases: updatedTestCases,
    });
  } catch (error) {
    return handleError(res, error, "Failed to reorder test cases");
  }
};

module.exports = {
  getTestCases,
  createTestCase,
  updateTestCase,
  deleteTestCase,
  reorderTestCases,
};
