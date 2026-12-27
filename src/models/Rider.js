const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  capacity: { type: Number, default: 2, min: 1 },
  activeOrders: { type: Number, default: 0, min: 0 },
  online: { type: Boolean, default: false },
  lastPingAt: Date,
  location: { lat: Number, lng: Number },
  vehicleType: String,
  vehicleNumber: String
}, { timestamps: true });
module.exports = mongoose.model("Rider", schema);
