const jwt = require("jsonwebtoken");
const User = require("../models/User");
async function auth(req, res, next) {
  try {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!token) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Bearer token required" } });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.id);
    if (!user || !user.active) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Invalid user" } });
    req.user = user;
    next();
  } catch (e) { next(e.name === "JsonWebTokenError" || e.name === "TokenExpiredError" ? Object.assign(new Error("Invalid or expired token"), { status: 401, code: "UNAUTHORIZED" }) : e); }
}
const allow = (...roles) => (req, res, next) => roles.includes(req.user.role) ? next() : next(Object.assign(new Error("Insufficient role"), { status: 403, code: "FORBIDDEN" }));
module.exports = { auth, allow };
