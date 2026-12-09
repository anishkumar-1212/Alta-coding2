const { google } = require("googleapis");
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const ensureOrganizationMembership = require("../utils/organizationMembership");
// const Organization = require("../models/Organization");
// const OrganizationMember = require("../models/OrganizationMember");

// =========================
// GOOGLE OAUTH CLIENT
// =========================
const googleClient = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI,
);

// =========================
// REGISTER USER
// =========================

const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Please provide name, email and password",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "User already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // Public registration always creates a student.
    const user = await User.create({
      name,
      email: normalizedEmail,
      password: hashedPassword,
      role: "student",
    });

    try {
      await ensureOrganizationMembership(user, "student");
    } catch (membershipError) {
      // Avoid leaving a user without membership if assignment fails.
      await User.findByIdAndDelete(user._id);
      throw membershipError;
    }

    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Registration error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Registration failed. Please try again.",
    });
  }
};

// =========================
// LOGIN USER
// =========================

const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Please provide email and password",
      });
    }

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // Google-created account has no password
    if (!user.password) {
      return res.status(401).json({
        success: false,
        message: "This account uses Google login. Please continue with Google.",
      });
    }

    const isPasswordCorrect = await bcrypt.compare(password, user.password);

    if (!isPasswordCorrect) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }
    await ensureOrganizationMembership(user);

    const token = jwt.sign(
      {
        userId: user._id,
        role: user.role,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "7d",
      },
    );

    res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Login error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// =========================
// GET CURRENT USER
// =========================

const getCurrentUser = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    console.error("Get current user error:", error.message);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// =========================
// GOOGLE LOGIN
// =========================
// Note: Meybe koi issue hai google regiteration baad me theek krunga

const googleLogin = (req, res) => {
  const authUrl = googleClient.generateAuthUrl({
    access_type: "offline",
    scope: ["openid", "email", "profile"],
  });

  res.redirect(authUrl);
};

// =========================
// GOOGLE CALLBACK
// =========================

const googleCallback = async (req, res) => {
  try {
    const { code } = req.query;

    if (!code) {
      return res.status(400).json({
        success: false,
        message: "Google authorization code missing",
      });
    }

    // Exchange authorization code for Google tokens
    const { tokens } = await googleClient.getToken(code);

    googleClient.setCredentials(tokens);

    // Get Google user information
    const oauth2 = google.oauth2({
      auth: googleClient,
      version: "v2",
    });

    const { data } = await oauth2.userinfo.get();

    const { id: googleId, name, email, picture } = data;

    // Find user by email
    let user = await User.findOne({ email });

    // Create new user
    if (!user) {
      user = await User.create({
        name,
        email,
        googleId,
        profileImage: picture || "",
      });
    } else {
      // Existing user
      // Connect Google account
      if (!user.googleId) {
        user.googleId = googleId;
        user.profileImage = picture || user.profileImage;

        await user.save();
      }
    }
    const organization = await Organization.findOne({ slug: "alta" });

    if (organization) {
      const existingMembership = await OrganizationMember.findOne({
        user: user._id,
        organization: organization._id,
      });

      if (!existingMembership) {
        await OrganizationMember.create({
          user: user._id,
          organization: organization._id,
          role: "student",
        });
      }
    }

    // Generate our application's JWT
    const token = jwt.sign(
      {
        userId: user._id,
        role: user.role,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "7d",
      },
    );
    console.log("JWT CREATED:", !!token);
    console.log("FRONTEND_URL:", process.env.FRONTEND_URL);

    const redirectUrl = `${process.env.FRONTEND_URL}/auth/success?token=${token}`;

    console.log("REDIRECTING TO:", redirectUrl);

    res.redirect(redirectUrl);

    // // Redirect to React
    // res.redirect(`${process.env.FRONTEND_URL}/auth/success?token=${token}`);
  } catch (error) {
    console.error("Google authentication error:", error.message);

    res.status(500).json({
      success: false,
      message: "Google authentication failed",
    });
  }
};

// =========================
// EXPORTS
// =========================

module.exports = {
  registerUser,
  loginUser,
  getCurrentUser,
  googleLogin,
  googleCallback,
};
