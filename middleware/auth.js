const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AppError } = require('./errorHandler');
const { MESSAGES, ROLES } = require('../utils/constants');
const logger = require('../utils/logger');

/**
 * Authentication Middleware
 * Protects routes and verifies JWT tokens
 */

/**
 * Protect Routes - Verify JWT Token
 * Attaches user object to request
 */
const protect = async (req, res, next) => {
  try {
    let token;

    // Check for token in Authorization header
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }
    // Check for token in cookies
    else if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    // Check if token exists
    if (!token) {
      logger.warn('Access attempt without token');
      return next(new AppError(MESSAGES.ERROR.UNAUTHORIZED, 401));
    }

    try {
      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Get user from token
      const user = await User.findById(decoded.id).select('-password');

      if (!user) {
        logger.warn(`Token valid but user not found: ${decoded.id}`);
        return next(new AppError(MESSAGES.ERROR.USER_NOT_FOUND, 404));
      }

      // Check if user is active
      if (!user.isActive) {
        logger.warn(`Inactive user access attempt: ${user.email}`);
        return next(new AppError('Your account has been deactivated', 403));
      }

      // Attach user to request
      req.user = user;
      next();
    } catch (error) {
      logger.error(`Token verification failed: ${error.message}`);
      
      if (error.name === 'TokenExpiredError') {
        return next(new AppError('Token has expired. Please login again.', 401));
      }
      
      return next(new AppError(MESSAGES.ERROR.INVALID_TOKEN, 401));
    }
  } catch (error) {
    next(error);
  }
};

/**
 * Authorize Roles - Check if user has required role
 * @param  {...String} roles - Allowed roles
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError(MESSAGES.ERROR.UNAUTHORIZED, 401));
    }

    if (!roles.includes(req.user.role)) {
      logger.warn(`Unauthorized role access attempt by ${req.user.email}: ${req.user.role}`);
      return next(new AppError(MESSAGES.ERROR.FORBIDDEN, 403));
    }

    next();
  };
};

/**
 * Admin Only - Shortcut for admin authorization
 * ✅ FIXED - Single definition only
 */
const adminOnly = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required'
    });
  }

  if (req.user.role !== 'admin') {
    logger.warn(`Non-admin access attempt by ${req.user.email}`);
    return res.status(403).json({
      success: false,
      message: 'Admin access required'
    });
  }

  next();
};

/**
 * Optional Authentication
 * Attaches user if token is valid, but doesn't require authentication
 */
const optionalAuth = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.id).select('-password');
        if (user && user.isActive) {
          req.user = user;
        }
      } catch (error) {
        // Token invalid, but we don't throw error for optional auth
        logger.debug('Optional auth: Invalid or expired token');
      }
    }

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Check if user owns the resource
 * Compares req.user.id with req.params.id or req.params.userId
 */
const checkOwnership = (req, res, next) => {
  const resourceUserId = req.params.userId || req.params.id;
  
  if (!req.user) {
    return next(new AppError(MESSAGES.ERROR.UNAUTHORIZED, 401));
  }

  // Admin can access all resources
  if (req.user.role === ROLES.ADMIN) {
    return next();
  }

  // Check if user owns the resource
  if (req.user._id.toString() !== resourceUserId) {
    logger.warn(`Ownership check failed: ${req.user.email} trying to access user ${resourceUserId}`);
    return next(new AppError('You can only access your own resources', 403));
  }

  next();
};

/**
 * Refresh Token Handler
 * Generates new access token from refresh token
 */
const refreshAccessToken = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return next(new AppError('Refresh token is required', 400));
    }

    try {
      // Verify refresh token
      const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

      // Get user
      const user = await User.findById(decoded.id).select('+refreshToken');

      if (!user || user.refreshToken !== refreshToken) {
        return next(new AppError('Invalid refresh token', 401));
      }

      // Generate new access token
      const newAccessToken = jwt.sign(
        { id: user._id, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRE }
      );

      logger.info(`Access token refreshed for: ${user.email}`);

      res.status(200).json({
        success: true,
        accessToken: newAccessToken
      });
    } catch (error) {
      logger.error(`Refresh token verification failed: ${error.message}`);
      return next(new AppError('Invalid or expired refresh token', 401));
    }
  } catch (error) {
    next(error);
  }
};

module.exports = {
  protect,
  authorize,
  adminOnly,
  optionalAuth,
  checkOwnership,
  refreshAccessToken
};