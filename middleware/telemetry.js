const crypto = require('crypto');

/**
 * Structured request telemetry & SLO latency tracking middleware.
 * Attaches X-Request-Id and X-Response-Time headers and emits structured JSON
 * logs for slow requests (>800ms) and 5xx errors.
 */
const SLOW_REQUEST_THRESHOLD_MS = Number(process.env.SLO_SLOW_MS) || 800;

function telemetryMiddleware(req, res, next) {
  const startNs = process.hrtime.bigint();
  const requestId = req.get('x-request-id') || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const origEnd = res.end;
  res.end = function wrappedEnd(...args) {
    const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    if (!res.headersSent) {
      res.setHeader('X-Response-Time', `${durationMs.toFixed(1)}ms`);
    }

    if (res.statusCode >= 500 || durationMs >= SLOW_REQUEST_THRESHOLD_MS) {
      const logEntry = {
        level: res.statusCode >= 500 ? 'error' : 'warn',
        event: res.statusCode >= 500 ? 'http_5xx' : 'slo_slow_request',
        requestId,
        method: req.method,
        path: req.originalUrl || req.path,
        status: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
        timestamp: new Date().toISOString(),
      };
      console.warn(JSON.stringify(logEntry));
    }

    return origEnd.apply(this, args);
  };

  return next();
}

module.exports = telemetryMiddleware;
