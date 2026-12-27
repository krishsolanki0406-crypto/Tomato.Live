function notFound(req, res, next) { next(Object.assign(new Error(`Route not found: ${req.method} ${req.path}`), { status: 404, code: "NOT_FOUND" })); }
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  const status = err.status || (err.name === "ValidationError" || err.isJoi ? 400 : err.code === 11000 ? 409 : 500);
  res.status(status).json({ error: { code: err.code || (status === 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR"), message: status === 500 ? "Internal server error" : err.message, ...(err.details ? { details: err.details } : {}) } });
}
module.exports = { notFound, errorHandler };
