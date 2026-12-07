const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { logActivity } = require('../services/auditService');
const { ROLES } = require('../constants');

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const generateAccessToken = (user) => {
  return jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      name: user.name,
    },
    process.env.JWT_ACCESS_SECRET || 'stockflow_access_secret_key_dev_secure_9928172',
    { expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '1h' }
  );
};

const createRefreshTokenRecord = async ({ user, familyId = null, ipAddress = '', userAgent = '' }) => {
  const rawToken = crypto.randomBytes(48).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  await RefreshToken.create({
    user: user._id,
    tokenHash,
    familyId: familyId || crypto.randomBytes(16).toString('hex'),
    expiresAt,
    ipAddress,
    userAgent,
  });

  return { rawToken, tokenHash, expiresAt };
};

const setAuthCookies = (res, accessToken, refreshToken) => {
  const isProd = process.env.NODE_ENV === 'production';
  const csrfToken = crypto.randomBytes(24).toString('hex');

  res.cookie('sf_access_token', accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 60 * 60 * 1000, // 1h
  });

  res.cookie('sf_refresh_token', refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7d
    path: '/api/v1/auth',
  });

  res.cookie('sf_csrf_token', csrfToken, {
    httpOnly: false,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  return csrfToken;
};

const formatUserResponse = (user) => ({
  id: user._id,
  _id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
  department: user.department,
  assignedWarehouse: user.assignedWarehouse,
  isActive: user.isActive,
  lastLoginAt: user.lastLoginAt,
  notificationPreferences: user.notificationPreferences,
  createdAt: user.createdAt,
});

// POST /api/v1/auth/register
// Public registration never creates privileged admin accounts (always staff)
const register = asyncHandler(async (req, res) => {
  const { name, email, password, phone, department } = req.body;

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.', null, 'EMAIL_EXISTS');
  }

  const passwordHash = await User.hashPassword(password);
  const user = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    phone: phone || '',
    department: department || 'Customer',
    role: ROLES.CUSTOMER, // Public registration strictly creates Customer accounts
    isActive: true,
    lastLoginAt: new Date(),
  });

  const accessToken = generateAccessToken(user);
  const { rawToken: refreshToken } = await createRefreshTokenRecord({
    user,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'] || '',
  });

  const csrfToken = setAuthCookies(res, accessToken, refreshToken);

  await logActivity({
    user,
    action: 'USER_REGISTER',
    module: 'Auth',
    resourceType: 'User',
    resourceId: user._id,
    resourceReference: user.email,
    changes: { role: user.role, name: user.name },
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Registration successful',
    data: {
      user: formatUserResponse(user),
      accessToken,
      refreshToken,
      csrfToken,
    },
  });
});

// POST /api/v1/auth/login
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email: email.toLowerCase() })
    .select('+passwordHash +failedLoginAttempts +lockUntil')
    .populate('assignedWarehouse', 'name code');

  if (!user) {
    throw new ApiError(401, 'Invalid email or password.', null, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Your account has been deactivated. Please contact the administrator.', null, 'ACCOUNT_DISABLED');
  }

  // Brute-force account lockout check
  if (user.lockUntil && user.lockUntil > new Date()) {
    const minutesLeft = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    throw new ApiError(
      423,
      `Account temporarily locked due to multiple failed login attempts. Try again in ${minutesLeft} minute(s).`,
      null,
      'ACCOUNT_LOCKED'
    );
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    if (user.failedLoginAttempts >= 5) {
      user.lockUntil = new Date(Date.now() + 15 * 60 * 1000); // Lock for 15 minutes
    }
    await user.save();
    throw new ApiError(401, 'Invalid email or password.', null, 'INVALID_CREDENTIALS');
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.lastLoginAt = new Date();
  await user.save();

  const accessToken = generateAccessToken(user);
  const { rawToken: refreshToken } = await createRefreshTokenRecord({
    user,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'] || '',
  });

  const csrfToken = setAuthCookies(res, accessToken, refreshToken);

  await logActivity({
    user,
    action: 'USER_LOGIN',
    module: 'Auth',
    resourceType: 'User',
    resourceId: user._id,
    resourceReference: user.email,
    changes: { loginTime: user.lastLoginAt },
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      user: formatUserResponse(user),
      accessToken,
      refreshToken,
      csrfToken,
    },
  });
});

// POST /api/v1/auth/refresh
const refreshAccessToken = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.sf_refresh_token || req.body?.refreshToken;
  if (!incomingToken) {
    throw new ApiError(401, 'Refresh token is missing.', null, 'REFRESH_TOKEN_MISSING');
  }

  const incomingHash = hashToken(incomingToken);
  const storedToken = await RefreshToken.findOne({ tokenHash: incomingHash });

  if (!storedToken) {
    throw new ApiError(401, 'Invalid refresh token.', null, 'INVALID_REFRESH_TOKEN');
  }

  // Reuse detection: if token was already revoked, revoke entire family
  if (storedToken.revokedAt) {
    await RefreshToken.updateMany({ familyId: storedToken.familyId }, { $set: { revokedAt: new Date() } });
    throw new ApiError(401, 'Refresh token reuse detected. Session terminated for security.', null, 'TOKEN_REUSE');
  }

  if (storedToken.expiresAt < new Date()) {
    throw new ApiError(401, 'Refresh token has expired. Please log in again.', null, 'REFRESH_EXPIRED');
  }

  const user = await User.findById(storedToken.user).populate('assignedWarehouse', 'name code');
  if (!user || !user.isActive) {
    throw new ApiError(401, 'User account is unavailable or inactive.', null, 'USER_INACTIVE');
  }

  // Rotate refresh token
  const { rawToken: newRefreshToken, tokenHash: newHash } = await createRefreshTokenRecord({
    user,
    familyId: storedToken.familyId,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'] || '',
  });

  storedToken.revokedAt = new Date();
  storedToken.replacedByTokenHash = newHash;
  await storedToken.save();

  const newAccessToken = generateAccessToken(user);
  const csrfToken = setAuthCookies(res, newAccessToken, newRefreshToken);

  res.status(200).json({
    success: true,
    message: 'Token refreshed',
    data: {
      user: formatUserResponse(user),
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      csrfToken,
    },
  });
});

// POST /api/v1/auth/logout
const logout = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.sf_refresh_token || req.body?.refreshToken;
  if (incomingToken) {
    const incomingHash = hashToken(incomingToken);
    await RefreshToken.findOneAndUpdate({ tokenHash: incomingHash }, { $set: { revokedAt: new Date() } });
  }

  res.clearCookie('sf_access_token');
  res.clearCookie('sf_refresh_token', { path: '/api/v1/auth' });
  res.clearCookie('sf_csrf_token');

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
});

// GET /api/v1/auth/me
const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      user: formatUserResponse(req.user),
    },
  });
});

// POST /api/v1/auth/change-password
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash');

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw new ApiError(400, 'Current password is incorrect.', null, 'INVALID_PASSWORD');
  }

  user.passwordHash = await User.hashPassword(newPassword);
  await user.save();

  // Revoke existing refresh tokens
  await RefreshToken.updateMany({ user: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });

  await logActivity({
    user,
    action: 'PASSWORD_CHANGE',
    module: 'Auth',
    resourceType: 'User',
    resourceId: user._id,
    resourceReference: user.email,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Password updated successfully.',
  });
});

// POST /api/v1/auth/forgot-password
const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() });

  let demoResetToken = null;
  if (user) {
    demoResetToken = crypto.randomBytes(24).toString('hex');
    user.resetPasswordTokenHash = hashToken(demoResetToken);
    user.resetPasswordExpiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
    await user.save();
  }

  res.status(200).json({
    success: true,
    message: 'If an account with that email exists, a password reset link has been generated.',
    data: {
      // Returned in development/demo environment so portfolio reviewers can test password reset immediately
      ...(process.env.NODE_ENV !== 'production' && demoResetToken ? { resetToken: demoResetToken } : {}),
    },
  });
});

// POST /api/v1/auth/reset-password
const resetPassword = asyncHandler(async (req, res) => {
  const { token, newPassword } = req.body;
  const tokenHash = hashToken(token);

  const user = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpiresAt: { $gt: new Date() },
  }).select('+resetPasswordTokenHash +resetPasswordExpiresAt');

  if (!user) {
    throw new ApiError(400, 'Password reset token is invalid or has expired.', null, 'INVALID_RESET_TOKEN');
  }

  user.passwordHash = await User.hashPassword(newPassword);
  user.resetPasswordTokenHash = null;
  user.resetPasswordExpiresAt = null;
  await user.save();

  await RefreshToken.updateMany({ user: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });

  res.status(200).json({
    success: true,
    message: 'Password has been reset successfully. You can now sign in.',
  });
});

module.exports = {
  register,
  login,
  refreshAccessToken,
  logout,
  getMe,
  changePassword,
  forgotPassword,
  resetPassword,
};
