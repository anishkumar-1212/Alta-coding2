const { Worker } = require("bullmq");
const { connection } = require("./queueService");
const { executeCode } = require("./executionService");
const Submission = require("../models/Submission");
const TestCase = require("../models/TestCase");
const SubmissionTestResult = require("../models/SubmissionTestResult");
const { updateProgressForSubmission } = require("./progressService");

const FINAL_STATUSES = new Set([
  "accepted", "wrong_answer", "runtime_error", "compilation_error",
  "time_limit_exceeded", "failed",
]);

const submissionWorker = new Worker("submission-execution", async (job) => {
  const { submissionId } = job.data;
  const submission = await Submission.findById(submissionId);
  if (!submission || FINAL_STATUSES.has(submission.status)) return;

  // Always use the persisted submission as the source of truth, including on BullMQ retries.
  submission.status = "running";
  submission.errorMessage = "";
  await submission.save();

  try {
    const testCases = await TestCase.find({ question: submission.question }).sort({ order: 1, createdAt: 1 });
    if (!testCases.length) {
      submission.status = "failed";
      submission.result = "No test cases are configured";
      await submission.save();
      return;
    }

    let passed = 0;
    let elapsedMs = 0;
    let maxMemory = 0;
    let verdict = "accepted";
    let resultText = "Accepted";
    let errorMessage = "";

    // Clear partial results before a retry so a transient outage never leaves a mixed attempt.
    await SubmissionTestResult.deleteMany({ submission: submission._id });

    for (const testCase of testCases) {
      const result = await executeCode({ language: submission.language, code: submission.code, input: testCase.input });
      const timeMs = Number.parseFloat(result.time || 0) * 1000;
      const memoryKb = Number.parseInt(result.memory || 0, 10);
      elapsedMs += Number.isFinite(timeMs) ? timeMs : 0;
      maxMemory = Math.max(maxMemory, Number.isFinite(memoryKb) ? memoryKb : 0);

      let caseStatus;
      let output = result.stdout || result.stderr || result.compileOutput || "";
      switch (result.statusId) {
        case 3: {
          const normalize = (value) => String(value || "").trim().split(/\s+/).join(" ");
          if (normalize(result.stdout) === normalize(testCase.expectedOutput)) {
            passed += 1;
            caseStatus = "accepted";
          } else {
            verdict = "wrong_answer";
            resultText = "Wrong Answer";
            caseStatus = verdict;
          }
          break;
        }
        case 4: verdict = "wrong_answer"; resultText = "Wrong Answer"; caseStatus = verdict; break;
        case 5: verdict = "time_limit_exceeded"; resultText = "Time Limit Exceeded"; caseStatus = verdict; break;
        case 6: verdict = "compilation_error"; resultText = "Compilation Error"; errorMessage = result.compileOutput || "Compilation failed"; caseStatus = verdict; break;
        case 7: case 8: case 9: case 10: case 11: case 12: case 14:
          verdict = "runtime_error"; resultText = "Runtime Error"; errorMessage = result.stderr || "Program exited with an error"; caseStatus = verdict; break;
        default:
          // A pending/unknown Judge0 status is an infrastructure failure and should be retried.
          throw Object.assign(new Error(`Unexpected Judge0 status: ${result.statusDescription || result.statusId || "missing"}`), { code: "JUDGE0_UNEXPECTED_STATUS" });
      }

      // Keep result rows private to the server; student APIs never expose this collection.
      await SubmissionTestResult.create({ submission: submission._id, testCase: testCase._id, status: caseStatus, executionTime: timeMs || 0, memoryUsed: memoryKb || 0, output });
      if (verdict !== "accepted") break;
    }

    // A judge/transport failure is retried by BullMQ; once retries end, preserve partial result count.
    submission.passedTestCases = passed;
    submission.totalTestCases = testCases.length;
    submission.executionTime = Math.round(elapsedMs);
    submission.memoryUsed = maxMemory;

    submission.status = verdict;
    submission.result = resultText;
    submission.errorMessage = errorMessage;
    await submission.save();

    // Update practice progress/streak asynchronously after the verdict is safely persisted.
    // A progress error must never alter or fail a finalized judging verdict.
    try {
      await updateProgressForSubmission(submission);
    } catch (progressError) {
      console.error("Progress update failed:", progressError.message);
    }
  } catch (error) {
    // Infrastructure errors are retryable; only persist a final verdict after BullMQ exhausts attempts.
    // The processor sees the current (zero-based) attempt count; the failed event sees the incremented count.
    throw error;
  }
}, { connection, concurrency: 3 });

submissionWorker.on("failed", async (job, error) => {
  console.error(`Submission job failed (attempt ${job?.attemptsMade}):`, error.message);
  if (!job || job.attemptsMade < (job.opts.attempts || 1)) return;
  try {
    await Submission.findByIdAndUpdate(job.data.submissionId, {
      status: "failed",
      result: "Internal Server Error",
      errorMessage: error.message,
    });
  } catch (updateError) {
    console.error("Could not mark exhausted submission failed:", updateError.message);
  }
});

module.exports = { submissionWorker };
