const { AppError } = require('./errorHandler');
const logger = require('../utils/logger');

/**
 * Middleware to check if user is admin
 */
exports.isAdmin = (req, res, next) => {
  if (!req.user) {
    logger.warn('Admin check failed: No user in request');
    return next(new AppError('Authentication required', 401));
  }

  if (req.user.role !== 'admin') {
    logger.warn(`Unauthorized admin access attempt by user: ${req.user.email}`);
    return next(new AppError('Access denied. Admin privileges required.', 403));
  }

  next();
};

/**
 * Middleware to check if user is admin or owner of resource
 * @param {string} resourceUserIdField - Field name containing user ID (e.g., 'userId')
 */
exports.isAdminOrOwner = (resourceUserIdField = 'userId') => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401));
    }

    const resourceUserId = req[resourceUserIdField] || 
                          req.body[resourceUserIdField] || 
                          req.params[resourceUserIdField];

    const isOwner = resourceUserId && 
                    resourceUserId.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      logger.warn(
        `Unauthorized access attempt by ${req.user.email} to resource owned by ${resourceUserId}`
      );
      return next(new AppError('Access denied', 403));
    }

    next();
  };
};