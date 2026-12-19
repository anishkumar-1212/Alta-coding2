require("dotenv").config();
const mongoose = require("mongoose");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const app = require("../server");
const User = require("../models/User");
const Organization = require("../models/Organization");
const OrganizationMember = require("../models/OrganizationMember");
const Question = require("../models/Question");
const Submission = require("../models/Submission");
const PracticeProgress = require("../models/PracticeProgress");
const TopicProgress = require("../models/TopicProgress");
const Streak = require("../models/Streak");
const { updateProgressForSubmission } = require("../services/progressService");

let mongoServer;

describe("Phase 5 - Practice Progress, Streaks & Filters", () => {
  let org;
  let otherOrg;
  let student;
  let faculty;
  let q1;
  let q2;
  let studentToken;
  let facultyToken;

  beforeAll(async () => {
    try {
      const { MongoMemoryServer } = require("mongodb-memory-server");
      mongoServer = await MongoMemoryServer.create();
      await mongoose.connect(mongoServer.getUri());
    } catch {
      await mongoose.connect(
        process.env.MONGO_URI || "mongodb://127.0.0.1:27017/alta_dashboard",
      );
    }

    const suffix = Date.now();
    student = await User.create({
      name: "Practice Student",
      email: `practice_student_${suffix}@test.com`,
      password: "password",
      role: "student",
    });
    faculty = await User.create({
      name: "Practice Faculty",
      email: `practice_faculty_${suffix}@test.com`,
      password: "password",
      role: "faculty",
    });
    org = await Organization.create({
      name: "Practice Org",
      slug: `practice-org-${suffix}`,
    });
    otherOrg = await Organization.create({
      name: "Other Practice Org",
      slug: `other-practice-org-${suffix}`,
    });

    await OrganizationMember.create([
      { organization: org._id, user: student._id, role: "student" },
      { organization: org._id, user: faculty._id, role: "faculty" },
    ]);

    studentToken = jwt.sign(
      { userId: student._id.toString(), role: "student" },
      process.env.JWT_SECRET,
    );
    facultyToken = jwt.sign(
      { userId: faculty._id.toString(), role: "faculty" },
      process.env.JWT_SECRET,
    );

    q1 = await Question.create({
      title: "Array Sum",
      description: "Sum array",
      difficulty: "easy",
      topics: ["arrays", "math"],
      createdBy: faculty._id,
      organization: org._id,
      status: "published",
    });
    q2 = await Question.create({
      title: "Graph BFS",
      description: "Breadth-first search",
      difficulty: "medium",
      topics: ["graphs"],
      createdBy: faculty._id,
      organization: org._id,
      status: "published",
    });
  }, 15000);

  afterAll(async () => {
    await Streak.deleteMany({ user: student?._id });
    await TopicProgress.deleteMany({ user: student?._id });
    await PracticeProgress.deleteMany({ user: student?._id });
    await Submission.deleteMany({ user: student?._id });
    await Question.deleteMany({ _id: { $in: [q1?._id, q2?._id].filter(Boolean) } });
    await OrganizationMember.deleteMany({
      user: { $in: [student?._id, faculty?._id].filter(Boolean) },
    });
    await User.deleteMany({
      _id: { $in: [student?._id, faculty?._id].filter(Boolean) },
    });
    await Organization.deleteMany({
      _id: { $in: [org?._id, otherOrg?._id].filter(Boolean) },
    });
    if (mongoose.connection.readyState !== 0) await mongoose.connection.close();
    if (mongoServer) await mongoServer.stop();
  });

  test("Wrong Answer records attempt without increasing solved count or streak", async () => {
    const wa = await Submission.create({
      question: q1._id,
      user: student._id,
      code: "print(0)",
      language: "python",
      status: "wrong_answer",
      totalTestCases: 2,
    });

    await updateProgressForSubmission(wa, new Date("2026-12-16T10:00:00.000Z"));

    const progress = await PracticeProgress.findOne({
      organization: org._id,
      user: student._id,
      question: q1._id,
    });
    expect(progress.status).toBe("attempted");
    expect(progress.attemptsCount).toBe(1);
    expect(progress.acceptedCount).toBe(0);

    const streak = await Streak.findOne({ organization: org._id, user: student._id });
    expect(streak).toBeNull();

    const topic = await TopicProgress.findOne({
      organization: org._id,
      user: student._id,
      topic: "arrays",
    });
    expect(topic.attemptedCount).toBe(1);
    expect(topic.solvedCount).toBe(0);
  });

  test("Accepted verdicts update solved status, topics (deduped), and streaks deterministically", async () => {
    const acDay1 = await Submission.create({
      question: q1._id,
      user: student._id,
      code: "print(sum)",
      language: "python",
      status: "accepted",
      totalTestCases: 2,
      passedTestCases: 2,
    });
    await updateProgressForSubmission(acDay1, new Date("2026-12-17T09:00:00.000Z"));

    // Second Accepted on same question same day must NOT double-count solvedCount or streak
    const acDay1Again = await Submission.create({
      question: q1._id,
      user: student._id,
      code: "print(sum)",
      language: "c",
      status: "accepted",
      totalTestCases: 2,
      passedTestCases: 2,
    });
    await updateProgressForSubmission(acDay1Again, new Date("2026-12-17T11:00:00.000Z"));

    let streak = await Streak.findOne({ organization: org._id, user: student._id });
    expect(streak.currentStreak).toBe(1);
    expect(streak.longestStreak).toBe(1);
    expect(streak.activityLog.find((e) => e.date === "2026-12-17").count).toBe(2);

    const topic = await TopicProgress.findOne({
      organization: org._id,
      user: student._id,
      topic: "arrays",
    });
    expect(topic.solvedCount).toBe(1);

    // Next consecutive day Accepted increments streak to 2
    const acDay2 = await Submission.create({
      question: q2._id,
      user: student._id,
      code: "print('bfs')",
      language: "javascript",
      status: "accepted",
      totalTestCases: 1,
      passedTestCases: 1,
    });
    await updateProgressForSubmission(acDay2, new Date("2026-12-18T10:00:00.000Z"));

    streak = await Streak.findOne({ organization: org._id, user: student._id });
    expect(streak.currentStreak).toBe(2);
    expect(streak.longestStreak).toBe(2);

    // Gap day resets currentStreak to 1 while preserving longestStreak
    await updateProgressForSubmission(acDay2, new Date("2026-12-20T10:00:00.000Z"));
    streak = await Streak.findOne({ organization: org._id, user: student._id });
    expect(streak.currentStreak).toBe(1);
    expect(streak.longestStreak).toBe(2);
  });

  test("GET /api/practice/dashboard returns stats for student and blocks faculty", async () => {
    const facultyRes = await request(app)
      .get("/api/practice/dashboard")
      .set("Authorization", `Bearer ${facultyToken}`);
    expect(facultyRes.statusCode).toBe(403);

    const res = await request(app)
      .get("/api/practice/dashboard")
      .set("Authorization", `Bearer ${studentToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.solvedCount).toBe(2);
    expect(res.body.attemptedCount).toBe(2);
    expect(res.body.totalAvailable).toBe(2);
    expect(res.body.longestStreak).toBe(2);
    expect(res.body.topicProgress.length).toBeGreaterThanOrEqual(2);
    expect(res.body.recentSubmissions.length).toBeGreaterThanOrEqual(1);
    expect(res.body.recentSubmissions[0].code).toBeUndefined();
    expect(res.body.heatmap).toHaveLength(84);
  });

  test("GET /api/questions supports solvedStatus filter and returns acceptanceRate", async () => {
    const res = await request(app)
      .get("/api/questions?solvedStatus=solved")
      .set("Authorization", `Bearer ${studentToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.questions).toHaveLength(2);
    const arraySum = res.body.questions.find((q) => q.title === "Array Sum");
    expect(arraySum.isSolved).toBe(true);
    // 2 accepted out of 3 total (1 WA + 2 AC) = 66.7%
    expect(arraySum.acceptanceRate).toBe(66.7);

    const unsolved = await request(app)
      .get("/api/questions?solvedStatus=unsolved")
      .set("Authorization", `Bearer ${studentToken}`);
    expect(unsolved.statusCode).toBe(200);
    expect(unsolved.body.questions).toHaveLength(0);

    const invalid = await request(app)
      .get("/api/questions?solvedStatus=invalid")
      .set("Authorization", `Bearer ${studentToken}`);
    expect(invalid.statusCode).toBe(400);
  });
});
