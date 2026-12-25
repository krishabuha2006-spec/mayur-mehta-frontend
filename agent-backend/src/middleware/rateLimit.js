/**
 * Lightweight per-user rate limiter to protect the standalone agent server.
 */
const buckets = new Map();

export function createRateLimiter({ maxPerMinute = 45 } = {}) {
  return (req, res, next) => {
    const userKey = String(req.headers['x-user-id'] || req.ip || 'anon');
    const now = Date.now();
    const windowMs = 60_000;

    let entry = buckets.get(userKey);
    if (!entry || now - entry.windowStart > windowMs) {
      entry = { windowStart: now, count: 0 };
    }
    entry.count += 1;
    buckets.set(userKey, entry);

    if (entry.count > maxPerMinute) {
      return res.status(429).json({
        type: 'error',
        message: 'Too many agent requests. Please wait a moment and try again.'
      });
    }
    return next();
  };
}
