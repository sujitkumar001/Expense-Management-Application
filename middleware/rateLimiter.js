const rateLimit = require('express-rate-limit');
const { RATE_LIMIT } = require('../utils/constants');

/**
 * General API Rate Limiter
 * Limits requests to prevent abuse
 */
const generalLimiter = rateLimit({
  windowMs: RATE_LIMIT.WINDOW_MS,
  max: RATE_LIMIT.MAX_REQUESTS,
  message: 'Too many requests from this IP, please try again later',
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      error: 'Too many requests. Please try again after 15 minutes.'
    });
  }
});

/**
 * Authentication Rate Limiter
 * Stricter limit for login/register endpoints
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: RATE_LIMIT.AUTH_MAX_REQUESTS,
  skipSuccessfulRequests: true,
  message: 'Too many authentication attempts, please try again later',
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      error: 'Too many login attempts. Please try again after 15 minutes.'
    });
  }
});

/**
 * OTP Rate Limiter
 * Prevents OTP spam
 */
const otpLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 3,
  message: 'Too many OTP requests',
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      error: 'Too many OTP requests. Please wait 5 minutes before requesting again.'
    });
  }
});

/**
 * WhatsApp Webhook Rate Limiter
 * Protects webhook endpoints
 */
const webhookLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 30, // 30 requests per minute
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // Skip rate limiting in development
    return process.env.NODE_ENV === 'development';
  }
});

module.exports = {
  generalLimiter,
  authLimiter,
  otpLimiter,
  webhookLimiter
};