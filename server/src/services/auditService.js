const ActivityLog = require('../models/ActivityLog');
const Notification = require('../models/Notification');

/**
 * Records an activity log entry safely without sensitive fields.
 */
const logActivity = async ({
  user,
  action,
  module,
  resourceType = '',
  resourceId = '',
  resourceReference = '',
  changes = {},
  ipAddress = '',
  session = null,
}) => {
  try {
    const sanitizedChanges = { ...changes };
    delete sanitizedChanges.password;
    delete sanitizedChanges.passwordHash;
    delete sanitizedChanges.accessToken;
    delete sanitizedChanges.refreshToken;
    delete sanitizedChanges.tokenHash;

    const payload = {
      user: user?._id || null,
      userName: user?.name || 'System',
      userRole: user?.role || 'system',
      action,
      module,
      resourceType,
      resourceId: resourceId ? String(resourceId) : '',
      resourceReference,
      changes: sanitizedChanges,
      ipAddress,
    };

    if (session) {
      await ActivityLog.create([payload], { session });
    } else {
      await ActivityLog.create(payload);
    }
  } catch (err) {
    // Non-blocking audit log safety
    console.error('[ActivityLog] Error logging activity:', err.message);
  }
};

/**
 * Creates an in-app notification with deduplication for unresolved conditions.
 */
const createNotification = async ({
  targetAudience = 'ADMIN',
  recipientUser = null,
  type,
  severity = 'info',
  title,
  message,
  dedupeKey = null,
  resourceType = '',
  resourceId = null,
  session = null,
}) => {
  try {
    if (dedupeKey) {
      const existing = await Notification.findOne({
        dedupeKey,
        isResolved: false,
      }).session(session);

      if (existing) {
        existing.title = title;
        existing.message = message;
        existing.severity = severity;
        await existing.save({ session });
        return existing;
      }
    }

    const doc = {
      targetAudience,
      recipientUser,
      type,
      severity,
      title,
      message,
      dedupeKey,
      resourceType,
      resourceId,
      isResolved: false,
      isRead: false,
    };

    if (session) {
      const [created] = await Notification.create([doc], { session });
      return created;
    }
    return await Notification.create(doc);
  } catch (err) {
    console.error('[Notification] Error creating notification:', err.message);
    return null;
  }
};

/**
 * Resolves existing notifications by dedupeKey when stock is replenished or balance is paid.
 */
const resolveNotificationByKey = async (dedupeKey, session = null) => {
  if (!dedupeKey) return;
  try {
    await Notification.updateMany(
      { dedupeKey, isResolved: false },
      { $set: { isResolved: true, isRead: true, readAt: new Date() } },
      { session }
    );
  } catch (err) {
    console.error('[Notification] Error resolving notification:', err.message);
  }
};

module.exports = {
  logActivity,
  createNotification,
  resolveNotificationByKey,
};
