const OrganizationMember = require("../models/OrganizationMember");

const organizationAccess = async (req, res, next) => {
  try {
    // Step 1: Check authentication
    if (!req.user || !req.user.userId) {
      return res.status(401).json({
        success: false,
        message: "Not authorized",
      });
    }

    // Step 2: Find the user's organization membership
    const membership = await OrganizationMember.findOne({
      user: req.user.userId,
    }).populate("organization");

    // Step 3: Check membership
    if (!membership || !membership.organization) {
      return res.status(403).json({
        success: false,
        message: "User does not belong to any organization",
      });
    }

    // Step 4: Attach organization details to request
    req.organization = membership.organization;
    req.organizationId = membership.organization._id;
    req.userRole = membership.role;

    next();
  } catch (error) {
    console.error("Organization access error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

module.exports = organizationAccess;
