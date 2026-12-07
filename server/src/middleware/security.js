const crypto = require('crypto');

/**
 * Advanced Security Middleware Suite:
 * 1. Request ID Correlation (`X-Request-Id`) for audit tracing
 * 2. Deep Recursive XSS & HTML Tag Sanitizer (strips `<script>`, `javascript:`, `onerror=`, etc.)
 * 3. HTTP Parameter Pollution (HPP) Protection (flattens duplicate query array attacks)
 * 4. Strict Security Response Headers (`X-Content-Type-Options`, `X-Frame-Options`, `Permissions-Policy`, `Cache-Control`)
 */

const DANGEROUS_PATTERNS = [
  /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
  /javascript\s*:/gi,
  /vbscript\s*:/gi,
  /data\s*:\s*text\/html/gi,
  /on\w+\s*=\s*["'][^"']*["']/gi,
  /on\w+\s*=\s*[^\s>]+/gi,
  /<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi,
  /<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi,
  /<embed\b[^>]*>/gi,
];

const sanitizeString = (val) => {
  if (typeof val !== 'string') return val;
  let cleaned = val;
  for (const pattern of DANGEROUS_PATTERNS) {
    cleaned = cleaned.replace(pattern, '');
  }
  // Strip raw <script> or HTML tags if injected into text fields
  cleaned = cleaned.replace(/<\/?(?:script|iframe|object|embed|svg|meta|link|style)\b[^>]*>/gi, '');
  return cleaned;
};

const sanitizeObjectDeep = (obj, depth = 0) => {
  if (depth > 8 || obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') return sanitizeString(obj);
  if (Array.isArray(obj)) {
    return obj.map((item) => sanitizeObjectDeep(item, depth + 1));
  }
  if (typeof obj === 'object' && !(obj instanceof Date) && !Buffer.isBuffer(obj)) {
    const cleanedObj = {};
    for (const [key, value] of Object.entries(obj)) {
      // Prototype pollution & NoSQL operator guard
      if (key === '__proto__' || key === 'constructor' || key === 'prototype' || key.startsWith('$')) {
        continue;
      }
      cleanedObj[key] = sanitizeObjectDeep(value, depth + 1);
    }
    return cleanedObj;
  }
  return obj;
};

/**
 * Prevents HTTP Parameter Pollution (e.g. ?sortBy=name&sortBy=$where)
 * by collapsing unexpected array query parameters to their last scalar string value.
 */
const hppProtection = (req, res, next) => {
  if (req.query && typeof req.query === 'object') {
    for (const [key, value] of Object.entries(req.query)) {
      if (Array.isArray(value)) {
        req.query[key] = value[value.length - 1];
      }
    }
  }
  next();
};

/**
 * Sanitizes req.body, req.query, and req.params against XSS, HTML injection, and prototype pollution.
 */
const xssAndPrototypeGuard = (req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObjectDeep(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeObjectDeep(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeObjectDeep(req.params);
  }
  next();
};

/**
 * Adds correlation ID and strict enterprise security headers to all API responses.
 */
const enterpriseSecurityHeaders = (req, res, next) => {
  const requestId = req.headers['x-request-id'] || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  next();
};

module.exports = {
  hppProtection,
  xssAndPrototypeGuard,
  enterpriseSecurityHeaders,
  sanitizeString,
};
