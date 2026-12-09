const Organization = require("../models/Organization");
const OrganizationMember = require("../models/OrganizationMember");

const ensureOrganizationMembership = async (user, role) => {
  if (!user || !user._id) {
    throw new Error("Valid user is required");
  }

  // Preserve an existing organization membership.
  const existingMembership = await OrganizationMember.findOne({
    user: user._id,
  });

  if (existingMembership) {
    return existingMembership;
  }

  // Resolve the default organization from environment configuration.
  const defaultSlug = process.env.DEFAULT_ORGANIZATION_SLUG;

  if (!defaultSlug) {
    throw new Error("DEFAULT_ORGANIZATION_SLUG is not configured");
  }

  const organization = await Organization.findOne({
    slug: defaultSlug,
  });

  if (!organization) {
    throw new Error(`Default organization '${defaultSlug}' was not found`);
  }

  try {
    return await OrganizationMember.create({
      user: user._id,
      organization: organization._id,
      role: role || user.role || "student",
    });
  } catch (error) {
    // Handle simultaneous login/registration attempts safely.
    if (error.code === 11000) {
      const membership = await OrganizationMember.findOne({
        user: user._id,
      });

      if (membership) return membership;
    }

    throw error;
  }
};

module.exports = ensureOrganizationMembership;
