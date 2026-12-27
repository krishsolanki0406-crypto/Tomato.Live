const Order = require("../models/Order");
const Rider = require("../models/Rider");
const Offer = require("../models/Offer");
const redis = require("../config/redis");
const { dispatchQueue } = require("../config/queue");
const { nearby } = require("./locationService");

async function enqueue(orderId) {
  await Order.findByIdAndUpdate(orderId, { dispatchState: "QUEUED" });
  await dispatchQueue.add("dispatch-order", { orderId: String(orderId) }, { jobId: `dispatch-${orderId}`, attempts: 5, backoff: { type: "exponential", delay: 1000 }, removeOnComplete: true });
}
async function dispatch(orderId) {
  const order = await Order.findById(orderId);
  if (!order || order.status !== "READY" || order.paymentStatus !== "PAID" || order.rider) return;
  const restaurant = await require("../models/Restaurant").findById(order.restaurant);
  const origin = restaurant?.location || { lat: 0, lng: 0 };
  const riders = await nearby(origin.lat, origin.lng, Number(process.env.DISPATCH_RADIUS_KM || 5));
  for (const rider of riders) {
    const lock = await redis.set(`dispatch:lock:${orderId}`, String(rider._id), "NX", "EX", 35);
    if (!lock) return;
    const capacityLock = await redis.set(`rider:slot:${rider._id}:${orderId}`, "1", "NX", "EX", 40);
    if (!capacityLock) { await redis.del(`dispatch:lock:${orderId}`); continue; }
    const fresh = await Rider.findOneAndUpdate({ _id: rider._id, online: true, $expr: { $lt: ["$activeOrders", "$capacity"] } }, { $inc: { activeOrders: 1 } }, { new: true });
    if (!fresh) { await redis.del(`rider:slot:${rider._id}:${orderId}`, `dispatch:lock:${orderId}`); continue; }
    const offer = await Offer.create({ order: order._id, rider: rider._id, expiresAt: new Date(Date.now() + Number(process.env.OFFER_TTL_SECONDS || 30) * 1000) });
    await Order.findOneAndUpdate({ _id: order._id, rider: null, status: "READY" }, { dispatchState: "OFFERED" });
    await redis.set(`offer:${offer._id}`, JSON.stringify({ orderId: String(order._id), riderId: String(rider._id) }), "EX", 40);
    return;
  }
  await Order.findByIdAndUpdate(orderId, { dispatchState: "EXHAUSTED" });
}
async function acceptOffer(offerId, riderUserId) {
  const rider = await Rider.findOne({ user: riderUserId });
  if (!rider) throw Object.assign(new Error("Rider profile not found"), { status: 404 });
  const offer = await Offer.findOne({ _id: offerId, rider: rider._id, status: "PENDING", expiresAt: { $gt: new Date() } });
  if (!offer) throw Object.assign(new Error("Offer expired or unavailable"), { status: 409, code: "OFFER_EXPIRED" });
  const order = await Order.findOneAndUpdate({ _id: offer.order, status: "READY", rider: null, paymentStatus: "PAID" }, { $set: { rider: rider._id, dispatchState: "ASSIGNED" } }, { new: true });
  if (!order) throw Object.assign(new Error("Order already assigned or no longer ready"), { status: 409, code: "ORDER_NOT_AVAILABLE" });
  offer.status = "ACCEPTED"; await offer.save();
  await Offer.updateMany({ order: order._id, _id: { $ne: offer._id }, status: "PENDING" }, { status: "EXPIRED" });
  await redis.del(`dispatch:lock:${order._id}`, `rider:slot:${rider._id}:${order._id}`);
  return order;
}
async function expireOffers() {
  const expired = await Offer.find({ status: "PENDING", expiresAt: { $lte: new Date() } });
  for (const offer of expired) {
    const changed = await Offer.findOneAndUpdate({ _id: offer._id, status: "PENDING" }, { status: "EXPIRED" });
    if (!changed) continue;
    await Rider.findByIdAndUpdate(offer.rider, { $inc: { activeOrders: -1 } });
    await redis.del(`rider:slot:${offer.rider}:${offer.order}`, `dispatch:lock:${offer.order}`);
    await enqueue(offer.order);
  }
}
module.exports = { enqueue, dispatch, acceptOffer, expireOffers };
