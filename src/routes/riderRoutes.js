

const express = require("express");
const Rider = require("../models/Rider");
const { protect, authorize } = require("../middleware/auth");
const redisConnection = require("../config/redis");

const router = express.Router();

// Create rider profile
router.post(
    "/profile",
    protect,
    authorize("rider"),
    async (req, res, next) => {
        try {
            const { vehicleType, vehicleNumber } = req.body;

            if (!vehicleType || !vehicleNumber) {
                return res.status(400).json({
                    success: false,
                    message: "Vehicle type and number are required"
                });
            }

            const existing = await Rider.findOne({
                user: req.user._id
            });

            if (existing) {
                return res.status(409).json({
                    success: false,
                    message: "Rider profile already exists"
                });
            }

            const rider = await Rider.create({
                user: req.user._id,
                vehicleType,
                vehicleNumber
            });

            res.status(201).json({
                success: true,
                message: "Rider profile created",
                rider
            });
        } catch (error) {
            next(error);
        }
    }
);

// Online / offline
router.patch(
    "/availability",
    protect,
    authorize("rider"),
    async (req, res, next) => {
        try {
            const { isOnline } = req.body;

            if (typeof isOnline !== "boolean") {
                return res.status(400).json({
                    success: false,
                    message: "isOnline must be true or false"
                });
            }

            const rider = await Rider.findOne({
                user: req.user._id
            });

            if (!rider) {
                return res.status(404).json({
                    success: false,
                    message: "Rider profile not found"
                });
            }

            rider.isOnline = isOnline;

            if (!isOnline) {
                rider.isAvailable = false;
            } else {
                rider.isAvailable =
                    rider.currentLoad < rider.maxCapacity;
            }

            await rider.save();

            res.json({
                success: true,
                message: "Rider availability updated",
                rider
            });
        } catch (error) {
            next(error);
        }
    }
);

// Update rider location
router.post(
    "/location",
    protect,
    authorize("rider"),
    async (req, res, next) => {
        try {
            const { longitude, latitude } = req.body;

            if (
                !Number.isFinite(longitude) ||
                !Number.isFinite(latitude) ||
                longitude < -180 ||
                longitude > 180 ||
                latitude < -90 ||
                latitude > 90
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Valid longitude and latitude are required"
                });
            }

            const rider = await Rider.findOne({
                user: req.user._id
            });

            if (!rider) {
                return res.status(404).json({
                    success: false,
                    message: "Rider profile not found"
                });
            }

            rider.location = {
                type: "Point",
                coordinates: [longitude, latitude]
            };

            rider.lastLocationUpdate = new Date();

            await rider.save();

            await redisConnection.geoadd(
                "rider_locations",
                longitude,
                latitude,
                rider._id.toString()
            );

            res.json({
                success: true,
                message: "Rider location updated"
            });
        } catch (error) {
            next(error);
        }
    }
);

module.exports = router;
