const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');
const rateLimit = require('express-rate-limit');
const apiRoutes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const {
  hppProtection,
  xssAndPrototypeGuard,
  enterpriseSecurityHeaders,
} = require('./middleware/security');
const { uploadDir } = require('./middleware/upload');

const app = express();

// Trust Vercel / reverse proxy headers for accurate client IP rate-limiting and secure cookies
app.set('trust proxy', 1);
app.disable('x-powered-by');

// 1. Strict HTTP Security Headers (CSP, HSTS, Frameguard, Referrer-Policy)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com'],
        connectSrc: ["'self'", 'https://*.vercel.app', 'http://localhost:5000', 'http://localhost:5173'],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
      },
    },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
  })
);

app.use(enterpriseSecurityHeaders);

// 2. Restricted CORS Policy (Supports Localhost, Configured CLIENT_URL, and Vercel Deployment URLs)
const getAllowedOrigins = () => {
  const list = [
    process.env.CLIENT_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
    process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : null,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
    'http://localhost:5000',
  ].filter(Boolean);

  if (process.env.ALLOWED_ORIGINS) {
    process.env.ALLOWED_ORIGINS.split(',').forEach((o) => list.push(o.trim()));
  }
  return list;
};

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow same-origin requests, server-to-server, Postman, or Vercel preview/production domains
      if (!origin) return callback(null, true);
      const allowed = getAllowedOrigins();
      const isVercelDomain = /^https:\/\/[a-zA-Z0-9-]+\.vercel\.app$/.test(origin);
      if (allowed.includes(origin) || isVercelDomain) {
        return callback(null, true);
      }
      const corsErr = new Error(`CORS Policy Blocked Origin: ${origin}`);
      corsErr.statusCode = 403;
      corsErr.code = 'CORS_ORIGIN_FORBIDDEN';
      return callback(corsErr, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-CSRF-Token',
      'X-Requested-With',
      'X-Idempotency-Key',
      'X-Request-Id',
    ],
    exposedHeaders: ['X-Request-Id'],
  })
);

// 3. Tiered Rate Limiting (Strict Auth Brute-Force Limiter + General API Limiter)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'test' ? 10000 : 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'AUTH_RATE_LIMITED',
    message: 'Too many authentication attempts from this IP. Please wait 15 minutes before retrying.',
  },
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 10000 : 800,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'RATE_LIMITED',
    message: 'Too many API requests from this IP, please try again shortly.',
  },
});

app.use('/api/v1/auth/login', authLimiter);
app.use('/api/v1/auth/forgot-password', authLimiter);
app.use('/api/v1/auth/reset-password', authLimiter);
app.use('/api', apiLimiter);

// 4. Body Parsers & Cookie Parser (Strict payload size limit to prevent DoS)
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());

// 5. NoSQL Injection, HTTP Parameter Pollution (HPP), and Deep XSS / Prototype Pollution Guards
app.use(mongoSanitize({ replaceWith: '_' }));
app.use(hppProtection);
app.use(xssAndPrototypeGuard);

// Request logger
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Static uploads directory
app.use('/uploads', express.static(uploadDir));

// Mount Versioned REST API
app.use('/api/v1', apiRoutes);

// Error handlers
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
