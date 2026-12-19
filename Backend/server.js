const dotenv = require("dotenv");
dotenv.config();
const { submissionQueue, connection } = require("./services/queueService");

const express = require("express");
const cors = require("cors");

const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const questionRoutes = require("./routes/questionRoutes");
const executionRoutes = require("./routes/executionRoutes");
const testCaseRoutes = require("./routes/testCaseRoutes");
const submissionRoutes = require("./routes/submissionRoutes");
const facultyRoutes = require("./routes/facultyRoutes");
const adminRoutes = require("./routes/adminRoutes");
const practiceRoutes = require("./routes/practiceRoutes");

const app = express();

// Trust Render's reverse proxy
app.set("trust proxy", 1);

// Bounded JSON payloads permit larger stdin/code requests; controllers enforce tighter per-field limits.
app.use(express.json({ limit: "1mb" }));

const allowedOrigins = new Set(
  [process.env.FRONTEND_URL, ...(process.env.CORS_ORIGINS || "").split(",")]
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean),
);
if (process.env.NODE_ENV !== "production") {
  allowedOrigins.add("http://localhost:5173");
  allowedOrigins.add("http://localhost:5174");
}

app.use(
  cors({
    origin(origin, callback) {
      // Non-browser clients have no Origin header; browser origins must be explicitly configured.
      if (!origin || allowedOrigins.has(origin.replace(/\/$/, ""))) return callback(null, true);
      return callback(new Error("Origin is not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  }),
);

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/questions", questionRoutes);
app.use("/api/execution", executionRoutes);
app.use("/api/test-cases", testCaseRoutes);
app.use("/api/submissions", submissionRoutes);
app.use("/api/faculty", facultyRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/practice", practiceRoutes);

// Basic routes
app.get("/", (req, res) => {
  res.send("CodeForge AI Backend is running");
});

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Server and API are working",
  });
});

// Normalize parser/CORS and unexpected route errors without returning internals to clients.
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === "entity.too.large") {
    return res.status(413).json({ success: false, message: "Request body is too large" });
  }
  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({ success: false, message: "Request body must contain valid JSON" });
  }
  if (error.message === "Origin is not allowed by CORS") {
    return res.status(403).json({ success: false, message: "Request origin is not allowed" });
  }
  console.error("Unhandled API error:", error.message);
  return res.status(500).json({ success: false, message: "Internal server error" });
});

// Database + Server
const PORT = process.env.PORT || 5001;

if (require.main === module) {
  const startServer = async () => {
    try {
      // 1. Connect MongoDB
      await connectDB();

      // 2. Verify Redis + BullMQ connection
      await submissionQueue.waitUntilReady();

      console.log("BullMQ Submission Queue connected successfully");

      // 3. Start background worker
      const { submissionWorker } = require("./services/workerService");

      // 4. Start Express server
      const server = app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
      });

      const shutdown = async () => {
        await new Promise((resolve) => server.close(resolve));
        await submissionWorker.close();
        await submissionQueue.close();
        await connection.quit();
        process.exit(0);
      };
      process.once("SIGINT", shutdown);
      process.once("SIGTERM", shutdown);
    } catch (error) {
      console.error("Server startup failed:", error.message);
      process.exit(1);
    }
  };

  startServer();
}

module.exports = app;
