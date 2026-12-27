
const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema(
    {
        customer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        restaurant: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        items: [
            {
                name: {
                    type: String,
                    required: true
                },
                quantity: {
                    type: Number,
                    required: true,
                    min: 1
                },
                price: {
                    type: Number,
                    required: true,
                    min: 0
                }
            }
        ],

        totalAmount: {
            type: Number,
            required: true,
            min: 0
        },

        deliveryAddress: {
            type: String,
            required: true
        },

        deliveryLocation: {
            type: {
                type: String,
                enum: ["Point"],
                default: "Point"
            },
            coordinates: {
                type: [Number],
                required: true
            }
        },

        assignedRider: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Rider",
            default: null
        },

        status: {
            type: String,
            enum: [
                "placed",
                "pending_dispatch",
                "assigned",
                "picked_up",
                "delivered",
                "cancelled"
            ],
            default: "placed"
        },

        paymentStatus: {
            type: String,
            enum: ["pending", "paid", "failed", "refunded"],
            default: "pending"
        },

        idempotencyKey: {
            type: String,
            unique: true,
            sparse: true
        }
    },
    {
        timestamps: true
    }
);

orderSchema.index({ deliveryLocation: "2dsphere" });
orderSchema.index({ customer: 1, createdAt: -1 });
orderSchema.index({ assignedRider: 1, status: 1 });

module.exports = mongoose.model("Order", orderSchema);
