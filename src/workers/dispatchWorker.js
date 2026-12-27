require("dotenv").config();
const mongoose = require("mongoose");
const { Worker } = require("bullmq");
const redis = require("../config/redis");
const connectDB = require("../config/db");
const { dispatch, expireOffers } = require("../services/dispatchService");
const { markOfflineRiders } = require("../services/locationService");
(async () => {
  await connectDB();
  const worker = new Worker("dispatch", async job => dispatch(job.data.orderId), { connection: redis, concurrency: 30 });
  worker.on("failed", (job, err) => console.error("Dispatch failed", job?.id, err.message));
  setInterval(() => expireOffers().catch(console.error), 3000);
  setInterval(() => markOfflineRiders().catch(console.error), 10000);
  console.log("Dispatch worker running");
})();
