const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  name: { type: String, required: true },
  location: { lat: Number, lng: Number }
}, { timestamps: true });
module.exports = mongoose.model("Restaurant", schema);
