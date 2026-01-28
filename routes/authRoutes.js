const express = require('express');
const router = express.Router();

// Import controllers
const {
  register,
  verifyOTPAndActivate,
  login,
  verifyLoginOTP,
  resendOTPHandler,
  getCurrentUser,
  logout,
  changePassword,
  refreshToken,
  checkAdminExists
} = require('../controllers/authController');

// Import middleware
const { protect } = require('../middleware/auth');
const {
  validateRegistration,
  validateLogin,
  validateOTP,
  validateResendOTP,
  validatePasswordChange
} = require('../middleware/validator');
const { authLimiter, otpLimiter } = require('../middleware/rateLimiter');

/**
 * Authentication Routes
 * Handles user registration, login, OTP verification, and session management
 */

/**
 * @route   GET /api/auth/check-admin
 * @desc    Check if any admin exists
 * @access  Public
 */
router.get('/check-admin', checkAdminExists);

/**
 * @route   POST /api/auth/register
 * @desc    Register new user
 * @access  Public
 */
router.post('/register', authLimiter, validateRegistration, register);

/**
 * @route   POST /api/auth/verify-otp
 * @desc    Verify OTP and activate account
 * @access  Public
 */
router.post('/verify-otp', authLimiter, validateOTP, verifyOTPAndActivate);

/**
 * @route   POST /api/auth/login
 * @desc    Login user (sends OTP to email)
 * @access  Public
 */
router.post('/login', authLimiter, validateLogin, login);

/**
 * @route   POST /api/auth/verify-login-otp
 * @desc    Verify login OTP and complete login
 * @access  Public
 */
router.post('/verify-login-otp', authLimiter, validateOTP, verifyLoginOTP);

/**
 * @route   POST /api/auth/resend-otp
 * @desc    Resend OTP to email
 * @access  Public
 */
router.post('/resend-otp', otpLimiter, validateResendOTP, resendOTPHandler);

/**
 * @route   POST /api/auth/refresh-token
 * @desc    Refresh access token
 * @access  Public
 */
router.post('/refresh-token', refreshToken);

/**
 * @route   GET /api/auth/me
 * @desc    Get current logged in user
 * @access  Private
 */
router.get('/me', protect, getCurrentUser);

/**
 * @route   POST /api/auth/logout
 * @desc    Logout user
 * @access  Private
 */
router.post('/logout', protect, logout);

/**
 * @route   PUT /api/auth/change-password
 * @desc    Change password
 * @access  Private
 */
router.put('/change-password', protect, validatePasswordChange, changePassword);

module.exports = router;