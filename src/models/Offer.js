const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
  rider: { type: mongoose.Schema.Types.ObjectId, ref: "Rider", required: true },
  status: { type: String, enum: ["PENDING","ACCEPTED","EXPIRED","REJECTED"], default: "PENDING" },
  expiresAt: { type: Date, required: true }
}, { timestamps: true });
schema.index({ order: 1, rider: 1 }, { unique: true });
module.exports = mongoose.model("Offer", schema);
