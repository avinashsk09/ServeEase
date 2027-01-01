# ServeEase `v1.0.0` Release Runbook

Follow these exact steps in order to finalize the repository rename, metadata, Vercel check, and `v1.0.0` GitHub release.

## 1. Rename Repository (`ServeEase-` → `ServeEase`)
1. Open **https://github.com/avinashsk09/ServeEase-/settings**
2. Under **General → Repository name**, rename `ServeEase-` to **`ServeEase`** and click **Rename**.
3. Update your local remote URL:
   ```bash
   git remote set-url origin https://github.com/avinashsk09/ServeEase.git
   git remote -v
   ```

## 2. Add Repository Topics (About → Gear Icon)
Add these exact topics on the GitHub repo home page:
```
nodejs express mongodb razorpay ejs booking-system rbac webauthn
```

## 3. Verify Vercel Deployment & Environment Variables
1. Confirm **https://online-service-booking-system.vercel.app/** loads cleanly.
2. Run the automated smoke check against production:
   ```bash
   node scripts/smoke-check.js https://online-service-booking-system.vercel.app
   ```
3. Confirm `MONGODB_URI`, `SESSION_SECRET`, `NODE_ENV=production`, and `FORCE_SECURE_COOKIE=true` remain set in **Vercel → Project Settings → Environment Variables**.
4. *(Optional)* Connect the renamed GitHub repo under **Vercel → Settings → Git** so pushes to `main` auto-deploy.

## 4. Tag & Publish `v1.0.0` Release
```bash
git tag -a v1.0.0 -m "ServeEase v1.0.0: production-hardened booking platform"
git push origin v1.0.0
```

If using GitHub CLI (`gh`):
```bash
gh release create v1.0.0 --title "ServeEase v1.0.0" --notes "Initial portfolio-grade release featuring atomic slot locking, scrypt auth, RBAC, Razorpay Test Mode & webhook HMAC verification, GST invoices, live AbortController search, idempotent notification dispatch, analytics APIs, and contract tests."
```
*(Otherwise create the release directly at https://github.com/avinashsk09/ServeEase/releases/new by picking tag `v1.0.0`.)*
