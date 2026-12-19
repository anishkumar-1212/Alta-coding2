const { Queue } = require("bullmq");
const IORedis = require("ioredis");

const redisUrl = process.env.REDIS_URL ||
  (process.env.NODE_ENV !== "production" ? "redis://127.0.0.1:6379" : null);

if (!redisUrl) throw new Error("REDIS_URL is required in production");

// The API producer and worker share this connection; BullMQ requires retries to be disabled per request.
const connection = new IORedis(redisUrl, {
  maxRetriesPerRequest: null,
  retryStrategy: (times) => Math.min(times * 1000, 20000),
});

connection.on("error", (error) => console.error("Redis connection error:", error.message));

const submissionQueue = new Queue("submission-execution", {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 2000 },
    removeOnComplete: 1000,
    removeOnFail: 5000,
  },
});

module.exports = { submissionQueue, connection };
