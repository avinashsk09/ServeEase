/**
 * Sliding-window rate limiter with standard X-RateLimit-* and Retry-After headers.
 * Uses an in-memory Map per instance (for multi-instance/distributed production scale,
 * swap the store with Upstash Redis / Redis sorted sets using the same interface).
 */
const DEFAULT_MAX_KEYS = 10000;

function createRateLimiter({ windowMs, max, message, keyPrefix = 'rl' }) {
  const buckets = new Map();

  // Periodic cleanup to avoid unbounded memory growth
  const cleanup = () => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) buckets.delete(key);
      else buckets.set(key, fresh);
    }
  };

  return function rateLimitMiddleware(req, res, next) {
    if (req.path === '/health') return next();

    const now = Date.now();
    const cutoff = now - windowMs;
    const clientIp = (req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
      .toString()
      .split(',')[0]
      .trim();
    const key = `${keyPrefix}:${clientIp}`;

    if (buckets.size > DEFAULT_MAX_KEYS) {
      cleanup();
    }

    const existing = buckets.get(key) || [];
    const recent = existing.filter((t) => t > cutoff);
    recent.push(now);
    buckets.set(key, recent);

    const remaining = Math.max(0, max - recent.length);
    const resetSeconds = Math.ceil(windowMs / 1000);

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil((cutoff + windowMs) / 1000)));

    if (recent.length > max) {
      res.setHeader('Retry-After', String(resetSeconds));
      const wantsJson = req.xhr || (req.get('Accept') || '').includes('application/json');
      if (wantsJson) {
        return res.status(429).json({
          error: message || 'Too many requests. Please slow down and try again shortly.',
          retryAfterSeconds: resetSeconds,
        });
      }
      const err = new Error(message || 'Too many requests. Please wait a moment and try again.');
      err.status = 429;
      return next(err);
    }

    return next();
  };
}

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 25,
  keyPrefix: 'auth',
  message: 'Too many authentication attempts. Please wait 15 minutes before trying again.',
});

const writeLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 60,
  keyPrefix: 'write',
  message: 'Too many requests submitted. Please wait a few minutes and try again.',
});

const globalLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: 180,
  keyPrefix: 'global',
  message: 'Rate limit exceeded. Please try again in a minute.',
});

module.exports = {
  createRateLimiter,
  authLimiter,
  writeLimiter,
  globalLimiter,
};
