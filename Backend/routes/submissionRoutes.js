const express = require("express");

const protect = require("../middleware/authMiddleware");
const organizationAccess = require("../middleware/organizationMiddleware");
const rateLimit = require("express-rate-limit");

const {
  createSubmission,
  getMySubmissions,
  getSubmissionById,
} = require("../controllers/submissionController");

const submitLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5, // Limit each authenticated user (not shared campus IP) to 5 submissions/min
  keyGenerator: (req) => req.user.userId,
  message: {
    success: false,
    message: "Too many submissions, please try again later.",
  },
});

const router = express.Router();

// Submit code for a question
router.post("/question/:questionId", protect, organizationAccess, submitLimiter, createSubmission);

// Get logged-in user's submissions for a question
router.get("/question/:questionId", protect, organizationAccess, getMySubmissions);

// Get one submission
router.get("/:submissionId", protect, organizationAccess, getSubmissionById);

module.exports = router;
