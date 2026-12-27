
require("dotenv").config();

const { Worker } = require("bullmq");
const connectDB = require("../config/db");
const redisConnection = require("../config/redis");
const Order = require("../models/Order");
const Rider = require("../models/Rider");

const startWorker = async () => {
    await connectDB();

    const worker = new Worker(
        "order-dispatch",
        async (job) => {
            const { orderId } = job.data;

            const order = await Order.findById(orderId);

            if (!order || order.status !== "pending_dispatch") {
                return;
            }

            const [longitude, latitude] =
                order.deliveryLocation.coordinates;

            const nearbyRiders = await Rider.find({
                isOnline: true,
                isAvailable: true,
                currentLoad: { $lt: 100 },
                location: {
                    $near: {
                        $geometry: {
                            type: "Point",
                            coordinates: [longitude, latitude]
                        },
                        $maxDistance: 5000
                    }
                }
            }).limit(20);

            const rider = nearbyRiders.find(
                (candidate) =>
                    candidate.currentLoad < candidate.maxCapacity
            );

            if (!rider) {
                throw new Error("No available nearby rider found");
            }

            // Atomically reserve one delivery slot.
            const claimedRider = await Rider.findOneAndUpdate(
                {
                    _id: rider._id,
                    isOnline: true,
                    isAvailable: true,
                    currentLoad: rider.currentLoad
                },
                {
                    $inc: { currentLoad: 1 }
                },
                { new: true }
            );

            if (!claimedRider) {
                throw new Error("Rider was claimed by another dispatch");
            }

            claimedRider.isAvailable =
                claimedRider.currentLoad <
                claimedRider.maxCapacity;

            await claimedRider.save();

            const assignedOrder = await Order.findOneAndUpdate(
                {
                    _id: orderId,
                    status: "pending_dispatch",
                    assignedRider: null
                },
                {
                    $set: {
                        assignedRider: claimedRider._id,
                        status: "assigned"
                    }
                },
                { new: true }
            );

            if (!assignedOrder) {
                claimedRider.currentLoad = Math.max(
                    0,
                    claimedRider.currentLoad - 1
                );

                claimedRider.isAvailable =
                    claimedRider.isOnline &&
                    claimedRider.currentLoad <
                        claimedRider.maxCapacity;

                await claimedRider.save();

                return;
            }

            console.log(
                `Order ${orderId} assigned to rider ${claimedRider._id}`
            );

            return {
                orderId,
                riderId: claimedRider._id.toString()
            };
        },
        {
            connection: redisConnection,
            concurrency: 10
        }
    );

    worker.on("completed", (job) => {
        console.log(`Dispatch job ${job.id} completed`);
    });

    worker.on("failed", (job, error) => {
        console.error(
            `Dispatch job ${job?.id} failed:`,
            error.message
        );
    });

    worker.on("error", (error) => {
        console.error("Worker error:", error.message);
    });

    console.log("Tomato Live dispatch worker started");

    const shutdown = async () => {
        await worker.close();
        await redisConnection.quit();
        process.exit(0);
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
};

startWorker().catch((error) => {
    console.error("Worker startup failed:", error);
    process.exit(1);
});
