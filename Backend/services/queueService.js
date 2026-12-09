const { Queue } = require("bullmq");
const IORedis = require("ioredis");

const redisUrl =
  process.env.REDIS_URI ||
  (process.env.NODE_ENV !== "production" ? "redis://127.0.0.1:6379" : null);

if (!redisUrl) {
  throw new Error("REDIS_URI is missing in production");
}

const connection = new IORedis(redisUrl, {
  maxRetriesPerRequest: null,
  retryStrategy(times) {
    return Math.min(times * 1000, 20000);
  },
});

connection.on("connect", () => {
  console.log("Redis connected successfully");
});

connection.on("error", (error) => {
  console.error("Redis connection error:", error.message);
});

const submissionQueue = new Queue("submission-execution", {
  connection,
});

module.exports = {
  submissionQueue,
  connection,
};
