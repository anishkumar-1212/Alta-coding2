const allowRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Not authorized",
      });
    }

    // Organization-scoped routes use the membership role attached by organizationAccess.
    // Standalone role routes (such as the dashboards) fall back to the verified JWT role.
    const role = req.userRole || req.user.role;
    if (!allowedRoles.includes(role)) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    next();
  };
};

module.exports = allowRoles;
