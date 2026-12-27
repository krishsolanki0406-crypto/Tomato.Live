
const express = require("express");
const crypto = require("crypto");
const Order = require("../models/Order");
const PaymentEvent = require("../models/PaymentEvent");

const router = express.Router();

router.post("/webhook", async (req, res, next) => {
    try {
        const signature = req.headers["x-payment-signature"];

        if (!signature || !req.rawBody) {
            return res.status(400).json({
                success: false,
                message: "Webhook signature or raw body missing"
            });
        }

        const expectedSignature = crypto
            .createHmac(
                "sha256",
                process.env.PAYMENT_WEBHOOK_SECRET
            )
            .update(req.rawBody)
            .digest("hex");

        const received = Buffer.from(signature, "hex");
        const expected = Buffer.from(expectedSignature, "hex");

        if (
            received.length !== expected.length ||
            !crypto.timingSafeEqual(received, expected)
        ) {
            return res.status(401).json({
                success: false,
                message: "Invalid webhook signature"
            });
        }

        const { eventId, eventType, orderId, amount } = req.body;

        if (!eventId || !eventType || !orderId) {
            return res.status(400).json({
                success: false,
                message: "Invalid webhook payload"
            });
        }

        const order = await Order.findById(orderId);

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        try {
            await PaymentEvent.create({
                eventId,
                order: order._id,
                eventType,
                amount,
                payload: req.body,
                status: "received"
            });
        } catch (error) {
            if (error.code === 11000) {
                return res.status(200).json({
                    success: true,
                    message: "Duplicate event ignored"
                });
            }

            throw error;
        }

        const event = await PaymentEvent.findOne({ eventId });

        if (eventType === "payment.succeeded") {
            if (Number(amount) !== order.totalAmount) {
                event.status = "failed";
                await event.save();

                return res.status(400).json({
                    success: false,
                    message: "Payment amount does not match order"
                });
            }

            order.paymentStatus = "paid";
            await order.save();
        } else if (eventType === "payment.failed") {
            order.paymentStatus = "failed";
            await order.save();
        }

        event.status = "processed";
        event.processedAt = new Date();
        await event.save();

        res.json({
            success: true,
            message: "Payment event processed"
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
