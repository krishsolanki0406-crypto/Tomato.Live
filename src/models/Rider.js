
const mongoose = require("mongoose");

const riderSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            unique: true
        },

        vehicleType: {
            type: String,
            enum: ["bike", "scooter", "bicycle", "car"],
            required: true
        },

        vehicleNumber: {
            type: String,
            required: true,
            trim: true,
            uppercase: true
        },

        isAvailable: {
            type: Boolean,
            default: false
        },

        isOnline: {
            type: Boolean,
            default: false
        },

        currentLoad: {
            type: Number,
            default: 0,
            min: 0
        },

        maxCapacity: {
            type: Number,
            default: 3,
            min: 1
        },

        location: {
            type: {
                type: String,
                enum: ["Point"],
                default: "Point"
            },
            coordinates: {
                type: [Number],
                default: [0, 0]
            }
        },

        lastLocationUpdate: {
            type: Date
        }
    },
    {
        timestamps: true
    }
);

riderSchema.index({ location: "2dsphere" });

module.exports = mongoose.model("Rider", riderSchema);
