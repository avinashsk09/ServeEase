/**
 * Automated README screenshot capture harness (1440x900 desktop viewport).
 * Requires Playwright installed locally (`npm i -D playwright && npx playwright install chromium`).
 * Requires demo accounts seeded via: ALLOW_DEMO_SEED=true npm run seed:demo
 *
 * Usage: node scripts/capture-readme-media.js [baseUrl]
 */
const fs = require('fs');
const path = require('path');

const baseUrl = (process.argv[2] || process.env.APP_BASE_URL || 'http://localhost:3001').replace(/\/$/, '');
const demoPassword = process.env.DEMO_PASSWORD || 'DemoPass123!';
const outDir = path.join(__dirname, '..', 'docs', 'screenshots');

(async () => {
  let chromium;
  try {
    ({ chromium } = require('playwright'));
  } catch {
    console.error('Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium');
    process.exit(1);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  async function loginAs(email) {
    await page.goto(`${baseUrl}/auth/login`, { waitUntil: 'networkidle' });
    await page.fill('#login-email', email);
    await page.fill('#login-password', demoPassword);
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle' }),
      page.click('#login-submit-btn'),
    ]);
  }

  async function logout() {
    const btn = page.locator('button.logout-btn');
    if ((await btn.count()) > 0) {
      await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle' }), btn.first().click()]);
    }
  }

  // 1. Landing & Catalog
  await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: path.join(outDir, '01-home.png'), fullPage: false });

  // 2. Customer Dashboard
  await loginAs('customer.demo@serveease.local');
  await page.screenshot({ path: path.join(outDir, '02-customer-dashboard.png'), fullPage: false });
  await page.goto(`${baseUrl}/services`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: path.join(outDir, '03-service-catalog.png'), fullPage: false });
  await logout();

  // 3. Provider Dashboard
  await loginAs('provider.demo@serveease.local');
  await page.screenshot({ path: path.join(outDir, '04-provider-dashboard.png'), fullPage: false });
  await logout();

  // 4. Admin Dashboard
  await loginAs('admin.demo@serveease.local');
  await page.screenshot({ path: path.join(outDir, '05-admin-dashboard.png'), fullPage: false });

  await browser.close();
  console.log(`Saved screenshots to ${outDir}`);
  console.log('To compile a looping demo GIF with ffmpeg:');
  console.log('  ffmpeg -framerate 0.5 -pattern_type glob -i "docs/screenshots/*.png" -vf "scale=1280:-1:flags=lanczos" docs/screenshots/demo.gif');
})();
