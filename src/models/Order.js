const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  restaurant: { type: mongoose.Schema.Types.ObjectId, ref: "Restaurant", required: true },
  items: [{ name: String, quantity: { type: Number, min: 1 }, price: { type: Number, min: 0 } }],
  total: { type: Number, required: true },
  status: { type: String, enum: ["PLACED","ACCEPTED","READY","PICKED_UP","DELIVERED","CANCELLED"], default: "PLACED" },
  rider: { type: mongoose.Schema.Types.ObjectId, ref: "Rider", default: null },
  idempotencyKey: { type: String, required: true },
  paymentStatus: { type: String, enum: ["PENDING","PAID","FAILED"], default: "PENDING" },
  dispatchState: { type: String, enum: ["IDLE","QUEUED","OFFERED","ASSIGNED","EXHAUSTED"], default: "IDLE" },
  delayReason: String,
  estimatedDeliveryAt: Date
}, { timestamps: true });
schema.index({ customer: 1, idempotencyKey: 1 }, { unique: true });
module.exports = mongoose.model("Order", schema);
