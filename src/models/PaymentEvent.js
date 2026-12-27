const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true },
  order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
  type: String,
  amount: Number
}, { timestamps: true });
module.exports = mongoose.model("PaymentEvent", schema);
