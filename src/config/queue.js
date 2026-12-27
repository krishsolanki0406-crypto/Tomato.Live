const { Queue } = require("bullmq");

const redisConnection = require("./redis");

const dispatchQueue = new Queue("order-dispatch", {
    connection: redisConnection,

    defaultJobOptions: {
        attempts: 3,

        backoff: {
            type: "exponential",
            delay: 2000
        },

        removeOnComplete: 1000,
        removeOnFail: 5000
    }
});

module.exports = dispatchQueue;