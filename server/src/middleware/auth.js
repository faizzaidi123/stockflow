const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Verifies JWT access token from Authorization Bearer header or HTTP-only cookie.
 * Also enforces CSRF protection on cookie-authenticated state-changing requests.
 */
const authenticate = asyncHandler(async (req, res, next) => {
  let token = null;
  let authSource = 'header';

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
    authSource = 'header';
  } else if (req.cookies && req.cookies.sf_access_token) {
    token = req.cookies.sf_access_token;
    authSource = 'cookie';
  }

  if (!token) {
    throw new ApiError(401, 'Authentication required. Please log in to continue.', null, 'UNAUTHORIZED');
  }

  // Enforce CSRF double-submit or custom header check when using cookie auth for state-changing requests
  const unsafeMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
  if (authSource === 'cookie' && unsafeMethods.includes(req.method)) {
    const csrfCookie = req.cookies.sf_csrf_token;
    const csrfHeader = req.headers['x-csrf-token'];
    const requestedWith = req.headers['x-requested-with'];
    if ((!csrfCookie || csrfCookie !== csrfHeader) && requestedWith !== 'XMLHttpRequest') {
      throw new ApiError(403, 'CSRF validation failed for cookie-authenticated request.', null, 'CSRF_INVALID');
    }
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET || 'stockflow_access_secret_key_dev_secure_9928172');
    const user = await User.findById(decoded.sub).populate('assignedWarehouse', 'name code');

    if (!user) {
      throw new ApiError(401, 'User account associated with this token no longer exists.', null, 'USER_NOT_FOUND');
    }

    if (!user.isActive) {
      throw new ApiError(403, 'Your account has been deactivated. Contact an administrator.', null, 'ACCOUNT_DISABLED');
    }

    req.user = user;
    next();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err.name === 'TokenExpiredError') {
      throw new ApiError(401, 'Access token has expired.', null, 'TOKEN_EXPIRED');
    }
    throw new ApiError(401, 'Invalid authentication token.', null, 'INVALID_TOKEN');
  }
});

/**
 * Role-based authorization middleware.
 * @param  {...string} allowedRoles - e.g. 'admin', 'manager', 'staff'
 */
const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.', null, 'UNAUTHORIZED'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ApiError(
          403,
          `Access denied. Role '${req.user.role}' is not authorized to perform this action. Required: ${allowedRoles.join(' or ')}.`,
          null,
          'FORBIDDEN'
        )
      );
    }

    next();
  };
};

module.exports = {
  authenticate,
  authorize,
};
