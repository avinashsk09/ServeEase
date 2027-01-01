/**
 * Lightweight pre-release smoke check verifying core ServeEase routes.
 * Usage: node scripts/smoke-check.js [baseUrl]
 */
const baseUrl = (process.argv[2] || process.env.APP_BASE_URL || 'http://localhost:3001').replace(/\/$/, '');

const checks = [
  { name: 'Health check', path: '/health', expect: 200 },
  { name: 'Landing page', path: '/', expect: 200 },
  { name: 'Service catalog (HTML)', path: '/services', expect: 200 },
  { name: 'Service catalog (JSON)', path: '/services?format=json', expect: 200 },
  { name: 'Login page', path: '/auth/login', expect: 200 },
  { name: 'Availability validation (bad params)', path: '/bookings/availability', expect: 400 },
  {
    name: 'Razorpay webhook rejects invalid signature',
    path: '/api/webhooks/razorpay',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'invalid' },
    body: '{}',
    expect: 401,
  },
];

(async () => {
  let failed = 0;
  for (const c of checks) {
    try {
      const res = await fetch(`${baseUrl}${c.path}`, {
        method: c.method || 'GET',
        headers: c.headers,
        body: c.body,
      });
      const ok = res.status === c.expect;
      console.log(`${ok ? 'PASS' : 'FAIL'} [${res.status}/${c.expect}] ${c.name}`);
      if (!ok) failed += 1;
    } catch (err) {
      console.log(`FAIL [ERR] ${c.name}: ${err.message}`);
      failed += 1;
    }
  }
  if (failed > 0) process.exit(1);
  console.log(`\nSmoke check complete: ${checks.length}/${checks.length} passed against ${baseUrl}`);
})();
