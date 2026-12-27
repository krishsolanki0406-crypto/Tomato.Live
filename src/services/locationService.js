const redis = require("../config/redis");
const Rider = require("../models/Rider");
const OFFLINE = Number(process.env.RIDER_OFFLINE_SECONDS || 60);
async function updateLocation(riderId, lat, lng) {
  const now = Date.now();
  await redis.geoadd("riders:geo", lng, lat, String(riderId));
  await redis.hset(`rider:${riderId}`, { lat, lng, lastPingAt: now });
  await redis.expire(`rider:${riderId}`, OFFLINE * 3);
  await Rider.findByIdAndUpdate(riderId, { location: { lat, lng }, lastPingAt: new Date(now), online: true });
  return { lat, lng, timestamp: now };
}
async function nearby(lat, lng, radiusKm) {
  const rows = await redis.geosearch("riders:geo", "FROMLONLAT", lng, lat, "BYRADIUS", radiusKm, "km", "ASC", "WITHDIST");
  const ids = rows.map(r => r[0]);
  if (!ids.length) return [];
  const riders = await Rider.find({ _id: { $in: ids }, online: true, $expr: { $lt: ["$activeOrders", "$capacity"] } });
  const byId = new Map(riders.map(r => [String(r._id), r]));
  return rows.map(r => byId.get(r[0])).filter(Boolean);
}
async function markOfflineRiders() {
  const cutoff = new Date(Date.now() - OFFLINE * 1000);
  const stale = await Rider.find({ online: true, lastPingAt: { $lt: cutoff } }).select("_id");
  if (stale.length) {
    await Rider.updateMany({ _id: { $in: stale.map(x => x._id) } }, { online: false });
    await redis.zrem("riders:geo", ...stale.map(x => String(x._id)));
  }
}
module.exports = { updateLocation, nearby, markOfflineRiders };
