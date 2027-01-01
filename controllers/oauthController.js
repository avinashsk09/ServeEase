const crypto = require('crypto');
const User = require('../models/User');
const { ROLES } = require('../utils/constants');
const { getDashboardRouteForRole } = require('../utils/helpers');

function isGoogleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

function getCallbackUrl(req) {
  const base = (process.env.APP_BASE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  return `${base}/auth/google/callback`;
}

/**
 * GET /auth/google — Start server-verified Google OAuth 2.0 flow
 */
exports.startGoogleAuth = (req, res) => {
  if (!isGoogleConfigured()) {
    req.flash('info', 'Google Sign-In is not configured on this server yet.');
    return res.redirect('/auth/login');
  }

  const state = crypto.randomBytes(24).toString('hex');
  req.session.googleOAuthState = state;
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: getCallbackUrl(req),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    access_type: 'online',
    prompt: 'select_account',
  });
  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
};

/**
 * GET /auth/google/callback — Exchange authorization code server-side & link account
 */
exports.googleCallback = async (req, res, next) => {
  try {
    if (!isGoogleConfigured()) {
      req.flash('error', 'Google Sign-In is not configured.');
      return res.redirect('/auth/login');
    }

    const { code, state } = req.query;
    const expectedState = req.session.googleOAuthState;
    delete req.session.googleOAuthState;

    if (!code || !state || !expectedState || state !== expectedState) {
      req.flash('error', 'Invalid OAuth state. Please try signing in again.');
      return res.redirect('/auth/login');
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: getCallbackUrl(req),
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      req.flash('error', 'Google authentication failed. Please try again.');
      return res.redirect('/auth/login');
    }

    const tokenData = await tokenRes.json();
    const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!profileRes.ok) {
      req.flash('error', 'Unable to verify Google profile.');
      return res.redirect('/auth/login');
    }

    const profile = await profileRes.json();
    if (!profile.email || !profile.email_verified) {
      req.flash('error', 'Your Google account email must be verified.');
      return res.redirect('/auth/login');
    }

    const email = profile.email.toLowerCase();
    let user = await User.findOne({ $or: [{ googleId: profile.sub }, { email }] });

    if (user) {
      if (!user.isActive) {
        req.flash('error', 'Your account has been deactivated by an administrator.');
        return res.redirect('/auth/login');
      }
      if (!user.googleId) {
        user.googleId = profile.sub;
        await user.save();
      }
    } else {
      user = await User.create({
        name: profile.name || email.split('@')[0],
        email,
        googleId: profile.sub,
        // Random high-entropy unusable password placeholder for OAuth-only accounts
        password: crypto.randomBytes(32).toString('base64url'),
        role: ROLES.CUSTOMER,
      });
    }

    return req.session.regenerate((regenErr) => {
      if (regenErr) return next(regenErr);
      req.session.userId = user._id.toString();
      req.session.userRole = user.role;
      req.flash('success', `Signed in with Google as ${user.name.split(' ')[0]}!`);
      return req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        return res.redirect(getDashboardRouteForRole(user.role));
      });
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /auth/passkey/challenge — Generate cryptographically secure WebAuthn challenge
 * (Full attestation verification requires RP_ID + ORIGIN + @simplewebauthn/server.)
 */
exports.issuePasskeyChallenge = async (req, res, next) => {
  try {
    const rpId = process.env.WEBAUTHN_RP_ID || req.hostname;
    const challenge = crypto.randomBytes(32).toString('base64url');
    req.session.webauthnChallenge = challenge;

    if (req.session.userId) {
      await User.findByIdAndUpdate(req.session.userId, { currentChallenge: challenge });
    }

    return res.json({
      challenge,
      rp: { name: 'ServeEase', id: rpId },
      timeout: 60000,
      userVerification: 'preferred',
      passkeysEnabled: Boolean(process.env.WEBAUTHN_ENABLED === 'true'),
    });
  } catch (err) {
    return next(err);
  }
};

exports.isGoogleConfigured = isGoogleConfigured;
