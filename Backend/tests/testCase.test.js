require("dotenv").config();
const mongoose = require("mongoose");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const app = require("../server");
const User = require("../models/User");
const Question = require("../models/Question");
const TestCase = require("../models/TestCase");
const Organization = require("../models/Organization");
const OrganizationMember = require("../models/OrganizationMember");
let mongoServer;

describe("Test Case Visibility Enforcement", () => {
  let studentToken;
  let facultyToken;
  let testQuestion;
  let sampleTestCase;
  let hiddenTestCase;
  let organization;
  let facultyUser;
  let studentUser;

  beforeAll(async () => {
    try {
      const { MongoMemoryServer } = require("mongodb-memory-server");
      mongoServer = await MongoMemoryServer.create();
      await mongoose.connect(mongoServer.getUri());
    } catch {
      await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/alta_dashboard");
    }

    facultyUser = await User.create({ name: "Faculty Test", email: `faculty_${Date.now()}@test.com`, password: "password", role: "faculty" });
    studentUser = await User.create({ name: "Student Test", email: `student_${Date.now()}@test.com`, password: "password", role: "student" });
    organization = await Organization.create({ name: "Test Case Org", slug: `test-cases-${Date.now()}` });
    await OrganizationMember.create([
      { organization: organization._id, user: facultyUser._id, role: "faculty" },
      { organization: organization._id, user: studentUser._id, role: "student" },
    ]);

    facultyToken = jwt.sign(
      { userId: facultyUser._id.toString(), role: facultyUser.role },
      process.env.JWT_SECRET
    );

    studentToken = jwt.sign(
      { userId: studentUser._id.toString(), role: studentUser.role },
      process.env.JWT_SECRET
    );

    testQuestion = await Question.create({
      title: "Visibility Test Question",
      description: "Testing visibility",
      createdBy: facultyUser._id,
      organization: organization._id,
      status: "published"
    });

    sampleTestCase = await TestCase.create({
      question: testQuestion._id,
      input: "1",
      expectedOutput: "1",
      visibility: "sample"
    });

    hiddenTestCase = await TestCase.create({
      question: testQuestion._id,
      input: "2",
      expectedOutput: "2",
      visibility: "hidden"
    });
  });

  afterAll(async () => {
    if (testQuestion) {
      await Question.findByIdAndDelete(testQuestion._id);
      await TestCase.deleteMany({ question: testQuestion._id });
    }
    if (organization) await Organization.findByIdAndDelete(organization._id);
    if (facultyUser || studentUser) await OrganizationMember.deleteMany({ user: { $in: [facultyUser?._id, studentUser?._id].filter(Boolean) } });
    if (facultyUser || studentUser) await User.deleteMany({ _id: { $in: [facultyUser?._id, studentUser?._id].filter(Boolean) } });
    if (mongoose.connection.readyState !== 0) await mongoose.connection.close();
    if (mongoServer) await mongoServer.stop();
  });

  test("Faculty should see both sample and hidden test cases", async () => {
    const response = await request(app)
      .get(`/api/test-cases/question/${testQuestion._id}`)
      .set("Authorization", `Bearer ${facultyToken}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.length).toBe(2);
    
    const visibilities = response.body.map(tc => tc.visibility);
    expect(visibilities).toContain("sample");
    expect(visibilities).toContain("hidden");
  });

  test("Student should ONLY see sample test cases", async () => {
    const response = await request(app)
      .get(`/api/test-cases/question/${testQuestion._id}`)
      .set("Authorization", `Bearer ${studentToken}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.length).toBe(1);
    
    const visibilities = response.body.map(tc => tc.visibility);
    expect(visibilities).toContain("sample");
    expect(visibilities).not.toContain("hidden");
  });
});
