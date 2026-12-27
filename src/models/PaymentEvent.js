
const mongoose = require("mongoose");

const paymentEventSchema = new mongoose.Schema(
    {
        eventId: {
            type: String,
            required: true,
            unique: true
        },

        order: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Order",
            required: true
        },

        eventType: {
            type: String,
            required: true
        },

        amount: {
            type: Number,
            min: 0
        },

        status: {
            type: String,
            enum: ["received", "processed", "failed"],
            default: "received"
        },

        payload: {
            type: mongoose.Schema.Types.Mixed
        },

        processedAt: {
            type: Date
        }
    },
    {
        timestamps: true
    }
);

module.exports = mongoose.model("PaymentEvent", paymentEventSchema);
