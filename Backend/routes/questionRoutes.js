const express = require("express");

const protect = require("../middleware/authMiddleware");
const organizationAccess = require("../middleware/organizationMiddleware");
const allowRoles = require("../middleware/roleMiddleware");

const {
  getQuestions,
  getQuestionById,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  publishQuestion,
  unpublishQuestion,
} = require("../controllers/questionController");

const router = express.Router();

// Get all questions
router.get("/", protect, organizationAccess, getQuestions);

// Get one question
router.get("/:id", protect, organizationAccess, getQuestionById);

// Faculty and admin can create questions
router.post(
  "/",
  protect,
  organizationAccess,
  allowRoles("faculty", "admin"),
  createQuestion,
);

// Faculty and admin can update questions
router.put(
  "/:id",
  protect,
  organizationAccess,
  allowRoles("faculty", "admin"),
  updateQuestion,
);

// Faculty and admin can delete questions
router.delete(
  "/:id",
  protect,
  organizationAccess,
  allowRoles("faculty", "admin"),
  deleteQuestion,
);

// Publish a question
router.post(
  "/:id/publish",
  protect,
  organizationAccess,
  allowRoles("faculty", "admin"),
  publishQuestion,
);

// Unpublish a question
router.post(
  "/:id/unpublish",
  protect,
  organizationAccess,
  allowRoles("faculty", "admin"),
  unpublishQuestion,
);

module.exports = router;
