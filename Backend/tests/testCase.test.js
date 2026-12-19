require("dotenv").config();
const mongoose = require("mongoose");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const app = require("../server");
const User = require("../models/User");
const Question = require("../models/Question");
const TestCase = require("../models/TestCase");
const Submission = require("../models/Submission");
const SubmissionTestResult = require("../models/SubmissionTestResult");
const Organization = require("../models/Organization");
const OrganizationMember = require("../models/OrganizationMember");
let mongoServer;

describe("Test Case Authorization & Management", () => {
  let studentToken;
  let facultyToken;
  let otherFacultyToken;
  let adminToken;
  let crossOrgFacultyToken;
  let crossOrgStudentToken;
  let testQuestion;
  let draftQuestion;
  let sampleTestCase;
  let hiddenTestCase;
  let organization;
  let otherOrganization;
  let users = [];

  const signToken = (user) =>
    jwt.sign(
      { userId: user._id.toString(), role: user.role },
      process.env.JWT_SECRET,
    );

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
    const facultyUser = await User.create({
      name: "Faculty Owner",
      email: `faculty_${suffix}@test.com`,
      password: "password",
      role: "faculty",
    });
    const otherFacultyUser = await User.create({
      name: "Other Faculty",
      email: `other_faculty_${suffix}@test.com`,
      password: "password",
      role: "faculty",
    });
    const adminUser = await User.create({
      name: "Org Admin",
      email: `admin_${suffix}@test.com`,
      password: "password",
      role: "admin",
    });
    const studentUser = await User.create({
      name: "Student Test",
      email: `student_${suffix}@test.com`,
      password: "password",
      role: "student",
    });
    const crossOrgFacultyUser = await User.create({
      name: "Cross Org Faculty",
      email: `cross_faculty_${suffix}@test.com`,
      password: "password",
      role: "faculty",
    });
    const crossOrgStudentUser = await User.create({
      name: "Cross Org Student",
      email: `cross_student_${suffix}@test.com`,
      password: "password",
      role: "student",
    });
    users = [
      facultyUser,
      otherFacultyUser,
      adminUser,
      studentUser,
      crossOrgFacultyUser,
      crossOrgStudentUser,
    ];

    organization = await Organization.create({
      name: "Test Case Org",
      slug: `test-cases-${suffix}`,
    });
    otherOrganization = await Organization.create({
      name: "Other Test Org",
      slug: `other-test-cases-${suffix}`,
    });

    await OrganizationMember.create([
      { organization: organization._id, user: facultyUser._id, role: "faculty" },
      { organization: organization._id, user: otherFacultyUser._id, role: "faculty" },
      { organization: organization._id, user: adminUser._id, role: "admin" },
      { organization: organization._id, user: studentUser._id, role: "student" },
      { organization: otherOrganization._id, user: crossOrgFacultyUser._id, role: "faculty" },
      { organization: otherOrganization._id, user: crossOrgStudentUser._id, role: "student" },
    ]);

    facultyToken = signToken(facultyUser);
    otherFacultyToken = signToken(otherFacultyUser);
    adminToken = signToken(adminUser);
    studentToken = signToken(studentUser);
    crossOrgFacultyToken = signToken(crossOrgFacultyUser);
    crossOrgStudentToken = signToken(crossOrgStudentUser);

    testQuestion = await Question.create({
      title: "Visibility Test Question",
      description: "Testing visibility",
      createdBy: facultyUser._id,
      organization: organization._id,
      status: "published",
    });

    draftQuestion = await Question.create({
      title: "Draft Test Question",
      description: "Testing unpublished restriction",
      createdBy: facultyUser._id,
      organization: organization._id,
      status: "draft",
    });

    sampleTestCase = await TestCase.create({
      question: testQuestion._id,
      input: "1",
      expectedOutput: "1",
      visibility: "sample",
      order: 0,
      explanation: "Secret-ish explanation stripped for students",
    });

    hiddenTestCase = await TestCase.create({
      question: testQuestion._id,
      input: "2",
      expectedOutput: "2",
      visibility: "hidden",
      order: 1,
      explanation: "Hidden case notes",
    });
  });

  afterAll(async () => {
    const questionIds = [testQuestion?._id, draftQuestion?._id].filter(Boolean);
    if (questionIds.length) {
      await SubmissionTestResult.deleteMany({});
      await Submission.deleteMany({ question: { $in: questionIds } });
      await TestCase.deleteMany({ question: { $in: questionIds } });
      await Question.deleteMany({ _id: { $in: questionIds } });
    }
    const orgIds = [organization?._id, otherOrganization?._id].filter(Boolean);
    if (orgIds.length) await Organization.deleteMany({ _id: { $in: orgIds } });
    const userIds = users.map((u) => u._id);
    if (userIds.length) {
      await OrganizationMember.deleteMany({ user: { $in: userIds } });
      await User.deleteMany({ _id: { $in: userIds } });
    }
    if (mongoose.connection.readyState !== 0) await mongoose.connection.close();
    if (mongoServer) await mongoServer.stop();
  });

  test("Owner faculty sees both sample and hidden test cases with full metadata", async () => {
    const res = await request(app)
      .get(`/api/test-cases/question/${testQuestion._id}`)
      .set("Authorization", `Bearer ${facultyToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body.map((tc) => tc.visibility)).toEqual(
      expect.arrayContaining(["sample", "hidden"]),
    );
    expect(res.body[0].explanation).toBeDefined();
  });

  test("Org admin sees both sample and hidden test cases", async () => {
    const res = await request(app)
      .get(`/api/test-cases/question/${testQuestion._id}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveLength(2);
  });

  test("Student ONLY sees sample test cases without explanation or timestamps", async () => {
    const res = await request(app)
      .get(`/api/test-cases/question/${testQuestion._id}`)
      .set("Authorization", `Bearer ${studentToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].visibility).toBe("sample");
    expect(res.body[0].explanation).toBeUndefined();
    expect(res.body[0].createdAt).toBeUndefined();
  });

  test("Student cannot access test cases of an unpublished question", async () => {
    const res = await request(app)
      .get(`/api/test-cases/question/${draftQuestion._id}`)
      .set("Authorization", `Bearer ${studentToken}`);

    expect(res.statusCode).toBe(404);
  });

  test("Student cannot create, update, change visibility, reorder, or delete test cases", async () => {
    const createRes = await request(app)
      .post(`/api/test-cases/question/${testQuestion._id}`)
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ input: "3", expectedOutput: "3", visibility: "sample" });
    expect(createRes.statusCode).toBe(403);

    const updateRes = await request(app)
      .put(`/api/test-cases/${sampleTestCase._id}`)
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ visibility: "hidden", input: "hacked" });
    expect(updateRes.statusCode).toBe(403);

    const reorderRes = await request(app)
      .patch(`/api/test-cases/question/${testQuestion._id}/reorder`)
      .set("Authorization", `Bearer ${studentToken}`)
      .send({ orderedIds: [hiddenTestCase._id.toString(), sampleTestCase._id.toString()] });
    expect(reorderRes.statusCode).toBe(403);

    const deleteRes = await request(app)
      .delete(`/api/test-cases/${sampleTestCase._id}`)
      .set("Authorization", `Bearer ${studentToken}`);
    expect(deleteRes.statusCode).toBe(403);
  });

  test("Other faculty in same org is blocked from viewing and modifying another faculty's test cases", async () => {
    const getRes = await request(app)
      .get(`/api/test-cases/question/${testQuestion._id}`)
      .set("Authorization", `Bearer ${otherFacultyToken}`);
    expect(getRes.statusCode).toBe(403);

    const createRes = await request(app)
      .post(`/api/test-cases/question/${testQuestion._id}`)
      .set("Authorization", `Bearer ${otherFacultyToken}`)
      .send({ input: "4", expectedOutput: "4" });
    expect(createRes.statusCode).toBe(403);

    const updateRes = await request(app)
      .put(`/api/test-cases/${hiddenTestCase._id}`)
      .set("Authorization", `Bearer ${otherFacultyToken}`)
      .send({ visibility: "sample" });
    expect(updateRes.statusCode).toBe(403);

    const reorderRes = await request(app)
      .patch(`/api/test-cases/question/${testQuestion._id}/reorder`)
      .set("Authorization", `Bearer ${otherFacultyToken}`)
      .send({ orderedIds: [hiddenTestCase._id.toString(), sampleTestCase._id.toString()] });
    expect(reorderRes.statusCode).toBe(403);

    const deleteRes = await request(app)
      .delete(`/api/test-cases/${hiddenTestCase._id}`)
      .set("Authorization", `Bearer ${otherFacultyToken}`);
    expect(deleteRes.statusCode).toBe(403);
  });

  test("Cross-org faculty and student cannot access or modify another org's test cases", async () => {
    for (const token of [crossOrgFacultyToken, crossOrgStudentToken]) {
      const getRes = await request(app)
        .get(`/api/test-cases/question/${testQuestion._id}`)
        .set("Authorization", `Bearer ${token}`);
      expect(getRes.statusCode).toBe(404);
    }

    const createRes = await request(app)
      .post(`/api/test-cases/question/${testQuestion._id}`)
      .set("Authorization", `Bearer ${crossOrgFacultyToken}`)
      .send({ input: "9", expectedOutput: "9" });
    expect(createRes.statusCode).toBe(404);

    const updateRes = await request(app)
      .put(`/api/test-cases/${sampleTestCase._id}`)
      .set("Authorization", `Bearer ${crossOrgFacultyToken}`)
      .send({ input: "cross-org" });
    expect(updateRes.statusCode).toBe(404);

    const reorderRes = await request(app)
      .patch(`/api/test-cases/question/${testQuestion._id}/reorder`)
      .set("Authorization", `Bearer ${crossOrgFacultyToken}`)
      .send({ orderedIds: [hiddenTestCase._id.toString(), sampleTestCase._id.toString()] });
    expect(reorderRes.statusCode).toBe(404);

    const deleteRes = await request(app)
      .delete(`/api/test-cases/${sampleTestCase._id}`)
      .set("Authorization", `Bearer ${crossOrgFacultyToken}`);
    expect(deleteRes.statusCode).toBe(404);
  });

  test("Owner faculty can create (including empty stdin), validate explanation, edit, reorder, and delete with cleanup", async () => {
    const badExplanation = await request(app)
      .post(`/api/test-cases/question/${testQuestion._id}`)
      .set("Authorization", `Bearer ${facultyToken}`)
      .send({ input: "", expectedOutput: "ok", explanation: { bad: true } });
    expect(badExplanation.statusCode).toBe(400);

    const createRes = await request(app)
      .post(`/api/test-cases/question/${testQuestion._id}`)
      .set("Authorization", `Bearer ${facultyToken}`)
      .send({ input: "", expectedOutput: "hello", visibility: "hidden", order: 2 });
    expect(createRes.statusCode).toBe(201);
    const createdId = createRes.body.testCase._id;

    const updateRes = await request(app)
      .put(`/api/test-cases/${createdId}`)
      .set("Authorization", `Bearer ${facultyToken}`)
      .send({ visibility: "sample", explanation: "Updated note" });
    expect(updateRes.statusCode).toBe(200);
    expect(updateRes.body.testCase.visibility).toBe("sample");

    // Partial reorder list must be rejected
    const badReorder = await request(app)
      .patch(`/api/test-cases/question/${testQuestion._id}/reorder`)
      .set("Authorization", `Bearer ${facultyToken}`)
      .send({ orderedIds: [createdId] });
    expect(badReorder.statusCode).toBe(400);

    const reorderRes = await request(app)
      .patch(`/api/test-cases/question/${testQuestion._id}/reorder`)
      .set("Authorization", `Bearer ${facultyToken}`)
      .send({
        orderedIds: [
          createdId,
          hiddenTestCase._id.toString(),
          sampleTestCase._id.toString(),
        ],
      });
    expect(reorderRes.statusCode).toBe(200);
    expect(reorderRes.body.testCases[0]._id).toBe(createdId);
    expect(reorderRes.body.testCases[0].order).toBe(0);

    // Ensure dependent SubmissionTestResult is deleted with the test case
    const submission = await Submission.create({
      question: testQuestion._id,
      user: users[3]._id,
      code: "print('hi')",
      language: "python",
      status: "accepted",
      totalTestCases: 1,
    });
    await SubmissionTestResult.create({
      submission: submission._id,
      testCase: createdId,
      status: "accepted",
    });

    const deleteRes = await request(app)
      .delete(`/api/test-cases/${createdId}`)
      .set("Authorization", `Bearer ${facultyToken}`);
    expect(deleteRes.statusCode).toBe(200);

    const orphanCount = await SubmissionTestResult.countDocuments({
      testCase: createdId,
    });
    expect(orphanCount).toBe(0);
  });
});
