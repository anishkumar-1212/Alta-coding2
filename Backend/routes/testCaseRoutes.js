const express = require("express");

const protect = require("../middleware/authMiddleware");
const organizationAccess = require("../middleware/organizationMiddleware");
const allowRoles = require("../middleware/roleMiddleware");

const {
  getTestCases,
  createTestCase,
  updateTestCase,
  deleteTestCase,
  reorderTestCases,
} = require("../controllers/testCaseController");

const router = express.Router();

// Get test cases for a question
router.get("/question/:questionId", protect, organizationAccess, getTestCases);

// Create a test case
router.post(
  "/question/:questionId",
  protect,
  organizationAccess,
  allowRoles("faculty", "admin"),
  createTestCase,
);

// Reorder test cases for a question
router.patch(
  "/question/:questionId/reorder",
  protect,
  organizationAccess,
  allowRoles("faculty", "admin"),
  reorderTestCases,
);

// Update a test case
router.put(
  "/:testCaseId",
  protect,
  organizationAccess,
  allowRoles("faculty", "admin"),
  updateTestCase,
);

// Delete a test case
router.delete(
  "/:testCaseId",
  protect,
  organizationAccess,
  allowRoles("faculty", "admin"),
  deleteTestCase,
);

module.exports = router;
