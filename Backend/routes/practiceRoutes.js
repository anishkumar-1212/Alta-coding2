const express = require("express");
const protect = require("../middleware/authMiddleware");
const organizationAccess = require("../middleware/organizationMiddleware");
const allowRoles = require("../middleware/roleMiddleware");
const { getDashboard } = require("../controllers/practiceController");

const router = express.Router();

// Student practice dashboard (streak, solved count, topics, recent submissions, heatmap)
router.get(
  "/dashboard",
  protect,
  organizationAccess,
  allowRoles("student"),
  getDashboard,
);

module.exports = router;
