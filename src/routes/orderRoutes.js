
const express = require("express");
const Order = require("../models/Order");
const Rider = require("../models/Rider");
const { protect, authorize } = require("../middleware/auth");
const { addDispatchJob } = require("../services/dispatchService");

const router = express.Router();

// Create order
router.post(
    "/",
    protect,
    authorize("customer"),
    async (req, res, next) => {
        try {
            const {
                restaurant,
                items,
                totalAmount,
                deliveryAddress,
                deliveryLocation
            } = req.body;

            if (
                !restaurant ||
                !Array.isArray(items) ||
                items.length === 0 ||
                !Number.isFinite(totalAmount) ||
                totalAmount < 0 ||
                !deliveryAddress ||
                !deliveryLocation ||
                deliveryLocation.type !== "Point" ||
                !Array.isArray(deliveryLocation.coordinates) ||
                deliveryLocation.coordinates.length !== 2
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid order details"
                });
            }

            const [longitude, latitude] =
                deliveryLocation.coordinates;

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
                    message: "Invalid delivery coordinates"
                });
            }

            const calculatedTotal = items.reduce(
                (sum, item) => {
                    if (
                        !item.name ||
                        !Number.isInteger(item.quantity) ||
                        item.quantity < 1 ||
                        !Number.isFinite(item.price) ||
                        item.price < 0
                    ) {
                        return NaN;
                    }

                    return sum + item.quantity * item.price;
                },
                0
            );

            if (
                !Number.isFinite(calculatedTotal) ||
                Math.abs(calculatedTotal - totalAmount) > 0.01
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid order items or total amount"
                });
            }

            const idempotencyKey =
                req.get("Idempotency-Key");

            if (idempotencyKey) {
                const existing = await Order.findOne({
                    idempotencyKey
                });

                if (existing) {
                    return res.status(200).json({
                        success: true,
                        message: "Existing order returned",
                        order: existing
                    });
                }
            }

            const order = await Order.create({
                customer: req.user._id,
                restaurant,
                items,
                totalAmount,
                deliveryAddress,
                deliveryLocation,
                idempotencyKey,
                status: "pending_dispatch"
            });

            try {
                await addDispatchJob(order._id);
            } catch (queueError) {
                order.status = "placed";
                await order.save();
                throw queueError;
            }

            res.status(201).json({
                success: true,
                message: "Order created and dispatch queued",
                order
            });
        } catch (error) {
            next(error);
        }
    }
);

// Get order details
router.get(
    "/:id",
    protect,
    async (req, res, next) => {
        try {
            const order = await Order.findById(req.params.id)
                .populate("customer", "name email phone")
                .populate("restaurant", "name")
                .populate({
                    path: "assignedRider",
                    populate: {
                        path: "user",
                        select: "name phone"
                    }
                });

            if (!order) {
                return res.status(404).json({
                    success: false,
                    message: "Order not found"
                });
            }

            const isOwner =
                order.customer._id.toString() ===
                    req.user._id.toString();

            const isRestaurant =
                order.restaurant._id.toString() ===
                    req.user._id.toString();

            const isAssignedRider =
                order.assignedRider &&
                order.assignedRider.user &&
                order.assignedRider.user._id.toString() ===
                    req.user._id.toString();

            if (
                req.user.role !== "admin" &&
                !isOwner &&
                !isRestaurant &&
                !isAssignedRider
            ) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied"
                });
            }

            res.json({
                success: true,
                order
            });
        } catch (error) {
            next(error);
        }
    }
);

// Update order status
router.post(
    "/:id/status",
    protect,
    authorize("rider", "restaurant", "admin"),
    async (req, res, next) => {
        try {
            const { status } = req.body;

            const allowedStatuses = [
                "picked_up",
                "delivered",
                "cancelled"
            ];

            if (!allowedStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid order status"
                });
            }

            const order = await Order.findById(req.params.id);

            if (!order) {
                return res.status(404).json({
                    success: false,
                    message: "Order not found"
                });
            }

            if (status === "picked_up" || status === "delivered") {
                if (req.user.role === "rider") {
                    const rider = await Rider.findOne({
                        user: req.user._id
                    });

                    if (
                        !rider ||
                        !order.assignedRider ||
                        order.assignedRider.toString() !==
                            rider._id.toString()
                    ) {
                        return res.status(403).json({
                            success: false,
                            message: "This order is not assigned to you"
                        });
                    }
                } else if (req.user.role !== "admin") {
                    return res.status(403).json({
                        success: false,
                        message: "Only the assigned rider or admin can update this status"
                    });
                }
            }

            if (
                status === "picked_up" &&
                order.status !== "assigned"
            ) {
                return res.status(409).json({
                    success: false,
                    message: "Order must be assigned before pickup"
                });
            }

            if (
                status === "delivered" &&
                order.status !== "picked_up"
            ) {
                return res.status(409).json({
                    success: false,
                    message: "Order must be picked up before delivery"
                });
            }

            if (
                status === "cancelled" &&
                ["delivered", "cancelled"].includes(order.status)
            ) {
                return res.status(409).json({
                    success: false,
                    message: "Order cannot be cancelled"
                });
            }

            order.status = status;
            await order.save();

            if (
                status === "delivered" &&
                order.assignedRider
            ) {
                const rider = await Rider.findById(
                    order.assignedRider
                );

                if (rider) {
                    rider.currentLoad = Math.max(
                        0,
                        rider.currentLoad - 1
                    );

                    rider.isAvailable =
                        rider.isOnline &&
                        rider.currentLoad < rider.maxCapacity;

                    await rider.save();
                }
            }

            const io = req.app.get("io");

            if (io) {
                io.to(`order:${order._id}`).emit(
                    "order:status",
                    {
                        orderId: order._id,
                        status: order.status
                    }
                );
            }

            res.json({
                success: true,
                message: "Order status updated",
                order
            });
        } catch (error) {
            next(error);
        }
    }
);

// Order tracking
router.get(
    "/:id/track",
    protect,
    async (req, res, next) => {
        try {
            const order = await Order.findById(req.params.id)
                .populate("customer", "_id")
                .populate("restaurant", "_id")
                .populate({
                    path: "assignedRider",
                    populate: {
                        path: "user",
                        select: "name phone"
                    }
                });

            if (!order) {
                return res.status(404).json({
                    success: false,
                    message: "Order not found"
                });
            }

            const isOwner =
                order.customer._id.toString() ===
                    req.user._id.toString();

            const isRestaurant =
                order.restaurant._id.toString() ===
                    req.user._id.toString();

            const isAssignedRider =
                order.assignedRider?.user?._id.toString() ===
                    req.user._id.toString();

            if (
                req.user.role !== "admin" &&
                !isOwner &&
                !isRestaurant &&
                !isAssignedRider
            ) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied"
                });
            }

            res.json({
                success: true,
                tracking: {
                    orderId: order._id,
                    status: order.status,
                    deliveryLocation: order.deliveryLocation,
                    riderLocation:
                        order.assignedRider?.location || null
                }
            });
        } catch (error) {
            next(error);
        }
    }
);

module.exports = router;
