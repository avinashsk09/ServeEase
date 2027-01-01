require('dotenv').config();

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const methodOverride = require('method-override');
const helmet = require('helmet');

const connectDB = require('./config/db');
const User = require('./models/User');
const Notification = require('./models/Notification');
const flashMiddleware = require('./middleware/flash');
const csrfProtection = require('./middleware/csrf');
const telemetryMiddleware = require('./middleware/telemetry');
const publicEtag = require('./middleware/etag');
const { globalLimiter, authLimiter, writeLimiter } = require('./middleware/rateLimit');
const helpers = require('./utils/helpers');
const serviceController = require('./controllers/serviceController');

const authRoutes = require('./routes/authRoutes');
const serviceRoutes = require('./routes/serviceRoutes');
const customerRoutes = require('./routes/customerRoutes');
const providerRoutes = require('./routes/providerRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const adminRoutes = require('./routes/adminRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const apiRoutes = require('./routes/apiRoutes');
const oauthController = require('./controllers/oauthController');
const razorpayService = require('./services/razorpayService');

const app = express();
const PORT = process.env.PORT || 3001;
const MONGO_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/online_service_booking';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        upgradeInsecureRequests: null,
      },
    },
  })
);

app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      if (req.originalUrl && req.originalUrl.startsWith('/api/webhooks/razorpay')) {
        req.rawBody = buf.toString('utf8');
      }
    },
  })
);
app.use(methodOverride('_method'));
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1d' }));
app.use(telemetryMiddleware);
app.use(globalLimiter);

if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
  app.set('trust proxy', 1);
}

// Ensure MongoDB connection is ready before handling requests (especially in serverless environments)
app.use(async (req, res, next) => {
  if (req.path === '/health') return next();
  try {
    await connectDB();
    return next();
  } catch (err) {
    return next(err);
  }
});

app.use(
  session({
    name: 'serveease.sid',
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: MONGO_URI,
      collectionName: 'sessions',
      ttl: 60 * 60 * 24 * 7,
      autoRemove: 'native',
    }),
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production' && process.env.FORCE_SECURE_COOKIE === 'true',
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  })
);

app.use(flashMiddleware);
// Exempt server-to-server Razorpay webhook from session CSRF (it uses HMAC-SHA256 signature verification)
app.use((req, res, next) => {
  if (req.path === '/api/webhooks/razorpay') return next();
  return csrfProtection(req, res, next);
});

app.use(async (req, res, next) => {
  res.locals.helpers = helpers;
  res.locals.currentPath = req.path;
  res.locals.googleOAuthEnabled = oauthController.isGoogleConfigured();
  res.locals.razorpayEnabled = razorpayService.isRazorpayConfigured();
  res.locals.demoMode = process.env.DEMO_MODE === 'true';
  res.locals.currentUser = null;
  res.locals.unreadNotifications = 0;
  res.locals.activePage = '';

  if (req.session && req.session.userId) {
    try {
      const [user, unreadCount] = await Promise.all([
        User.findById(req.session.userId)
          .select('name email role phone city address isActive providerProfile')
          .lean(),
        Notification.countDocuments({ recipient: req.session.userId, isRead: false }),
      ]);
      if (user && user.isActive) {
        res.locals.currentUser = user;
        res.locals.unreadNotifications = unreadCount;
        req.session.userRole = user.role;
      } else {
        req.session.userId = null;
        req.session.userRole = null;
      }
    } catch (err) {
      return next(err);
    }
  }
  return next();
});

// Public Routes (with weak ETag / 304 caching)
app.get('/', publicEtag, serviceController.showHome);
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'online-service-booking-system', timestamp: new Date().toISOString() });
});

app.use('/auth', authLimiter, authRoutes);
app.use('/services', publicEtag, serviceRoutes);
app.use('/customer', customerRoutes);
app.use('/provider', providerRoutes);
app.use('/bookings', writeLimiter, bookingRoutes);
app.use('/admin', adminRoutes);
app.use('/notifications', notificationRoutes);
app.use('/api', apiRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).render('errors/error', {
    title: 'Page Not Found',
    status: 404,
    message: 'The page or resource you requested does not exist.',
  });
});

// Global Error Handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error('[Server Error]', err);
  res.status(status).render('errors/error', {
    title: status === 403 ? 'Access Denied' : status === 404 ? 'Not Found' : 'Server Error',
    status,
    message: status < 500 ? err.message : 'Something went wrong on our side. Please try again.',
  });
});

const startServer = async () => {
  try {
    await connectDB();
  } catch (err) {
    process.exit(1);
  }
  const server = app.listen(PORT, () => {
    console.log(`[Server] ServeEase running at http://localhost:${PORT}`);
  });
  const shutdown = (signal) => {
    console.log(`\n[Server] Received ${signal}. Closing server...`);
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

if (require.main === module) {
  startServer();
}

module.exports = app;
