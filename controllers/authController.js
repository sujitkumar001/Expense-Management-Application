const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { generateToken, generateRefreshToken, hashPassword, comparePassword, sanitizeUser } = require('../utils/helpers');
const { generateAndSendOTP, verifyOTP, resendOTP } = require('../services/otpService');
const { sendWelcomeEmail } = require('../services/emailService');
const { sendWelcomeMessage, sendWelcomeTemplate, formatWhatsAppNumber } = require('../services/twilioWhatsAppService');
const { MESSAGES, ROLES, OTP_TYPES } = require('../utils/constants');
const logger = require('../utils/logger');

/**
 * Authentication Controller with WhatsApp Integration
 */

/**
 * @desc    Register new user
 * @route   POST /api/auth/register
 * @access  Public
 */
const register = asyncHandler(async (req, res, next) => {
  const { name, email, mobile, password, role } = req.body;

  // ✅ CHECK IF USER ALREADY EXISTS (EMAIL OR MOBILE)
  const existingUser = await User.findOne({ $or: [{ email }, { mobile }] });
  
  if (existingUser) {
    if (existingUser.email === email) {
      return next(new AppError('Email already registered. Please use a different email or login.', 400));
    }
    if (existingUser.mobile === mobile) {
      return next(new AppError('Mobile number already registered. Please use a different number or login.', 400));
    }
  }

  // ✅ CHECK IF ADMIN ROLE IS REQUESTED
  if (role === ROLES.ADMIN) {
    const adminExists = await User.findOne({ role: ROLES.ADMIN });
    if (adminExists) {
      return next(new AppError(MESSAGES.ERROR.ADMIN_EXISTS, 403));
    }
  }

  // Hash password
  const hashedPassword = await hashPassword(password);

  // Create user (not activated yet)
  const user = await User.create({
    name,
    email,
    mobile,
    password: hashedPassword,
    role: role || ROLES.USER,
    isEmailVerified: false,
    whatsappEnabled: false // ✅ Track WhatsApp status
  });

  logger.info(`New user registered: ${email} (Mobile: ${mobile})`);

  // Generate and send OTP to email
  const otpResult = await generateAndSendOTP(email, name, OTP_TYPES.REGISTRATION);

  res.status(201).json({
    success: true,
    message: MESSAGES.SUCCESS.REGISTRATION,
    data: {
      userId: user._id,
      email: user.email,
      name: user.name,
      otpExpiresIn: otpResult.expiresIn,
      ...(process.env.NODE_ENV === 'development' && { otp: otpResult.otp })
    }
  });
});

/**
 * @desc    Verify OTP and activate account
 * @route   POST /api/auth/verify-otp
 * @access  Public
 */
const verifyOTPAndActivate = asyncHandler(async (req, res, next) => {
  const { email, otp, type } = req.body;

  // Verify OTP
  const verifyResult = await verifyOTP(email, otp, type || OTP_TYPES.REGISTRATION);

  if (!verifyResult.success) {
    return next(new AppError(verifyResult.message, 400));
  }

  // Find user and activate
  const user = await User.findOne({ email });

  if (!user) {
    return next(new AppError(MESSAGES.ERROR.USER_NOT_FOUND, 404));
  }

  // Activate account
  user.isEmailVerified = true;
  user.status = 'active';
  await user.save();

  logger.info(`User account activated: ${email}`);

  // Send welcome email
  try {
    await sendWelcomeEmail(email, user.name);
  } catch (error) {
    logger.error(`Failed to send welcome email: ${error.message}`);
  }

  // ✅ PRODUCTION READY: Send WhatsApp Welcome Message
  if (user.mobile) {
    try {
      // Format mobile number for WhatsApp
      let whatsappNumber = user.mobile.replace(/\D/g, ''); // Remove non-digits
      
      // Add country code if not present (10 digits = no country code)
      if (whatsappNumber.length === 10) {
        // Default to India (+91) - CHANGE THIS FOR YOUR COUNTRY
        whatsappNumber = `91${whatsappNumber}`;
      }
      
      // Format with whatsapp: prefix
      const formattedNumber = formatWhatsAppNumber(`+${whatsappNumber}`);
      
      // ✅ PRODUCTION: Send welcome using approved template
      await sendWelcomeTemplate(formattedNumber, user.name);
      
      // ✅ Mark WhatsApp as enabled
      user.whatsappEnabled = true;
      await user.save();
      
      logger.info(`✅ WhatsApp welcome sent to: ${formattedNumber}`);
    } catch (whatsappError) {
      // Don't fail registration if WhatsApp fails
      logger.error(`❌ WhatsApp welcome failed: ${whatsappError.message}`);
      // User can still use the app, just without WhatsApp
    }
  }

  // Generate tokens
  const accessToken = generateToken(user._id, user.role);
  const refreshToken = generateRefreshToken(user._id);

  // Save refresh token
  user.refreshToken = refreshToken;
  await user.save();

  // Set cookie
  res.cookie('token', accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  });

  res.status(200).json({
    success: true,
    message: MESSAGES.SUCCESS.OTP_VERIFIED,
    data: {
      user: sanitizeUser(user),
      accessToken,
      refreshToken,
      whatsappEnabled: user.whatsappEnabled // ✅ Return WhatsApp status
    }
  });
});

/**
 * @desc    Login user
 * @route   POST /api/auth/login
 * @access  Public
 */
const login = asyncHandler(async (req, res, next) => {
  const { email, password } = req.body;

  // Find user and include password
  const user = await User.findOne({ email }).select('+password');

  if (!user) {
    return next(new AppError(MESSAGES.ERROR.INVALID_CREDENTIALS, 401));
  }

  // Check password
  const isPasswordValid = await comparePassword(password, user.password);

  if (!isPasswordValid) {
    logger.warn(`Failed login attempt for: ${email}`);
    return next(new AppError(MESSAGES.ERROR.INVALID_CREDENTIALS, 401));
  }

  // Check if user status is active
  if (user.status !== 'active') {
    return next(new AppError('Your account is inactive. Please contact support.', 403));
  }

  // Check if email is verified
  if (!user.isEmailVerified) {
    try {
      await generateAndSendOTP(email, user.name, OTP_TYPES.REGISTRATION);
      return next(new AppError('Email not verified. OTP sent to your email.', 403));
    } catch (otpError) {
      logger.error(`Failed to send OTP: ${otpError.message}`);
      return next(new AppError('Email not verified. Please contact support.', 403));
    }
  }

  logger.info(`Login credentials verified for: ${email}`);

  // Generate and send OTP for login verification
  try {
    const otpResult = await generateAndSendOTP(email, user.name, OTP_TYPES.LOGIN);

    res.status(200).json({
      success: true,
      message: MESSAGES.SUCCESS.LOGIN,
      data: {
        userId: user._id,
        email: user.email,
        name: user.name,
        requiresOTP: true,
        otpExpiresIn: otpResult.expiresIn,
        ...(process.env.NODE_ENV === 'development' && { otp: otpResult.otp })
      }
    });
  } catch (otpError) {
    logger.error(`Failed to send login OTP: ${otpError.message}`);
    return next(new AppError('Failed to send verification code. Please try again.', 500));
  }
});

/**
 * @desc    Verify login OTP and complete login
 * @route   POST /api/auth/verify-login-otp
 * @access  Public
 */
const verifyLoginOTP = asyncHandler(async (req, res, next) => {
  const { email, otp } = req.body;

  // Verify OTP
  const verifyResult = await verifyOTP(email, otp, OTP_TYPES.LOGIN);

  if (!verifyResult.success) {
    return next(new AppError(verifyResult.message, 400));
  }

  // Find user
  const user = await User.findOne({ email });

  if (!user) {
    return next(new AppError(MESSAGES.ERROR.USER_NOT_FOUND, 404));
  }

  // Update last login
  user.lastLogin = new Date();
  
  // Generate tokens
  const accessToken = generateToken(user._id, user.role);
  const refreshToken = generateRefreshToken(user._id);

  // Save refresh token and last login
  user.refreshToken = refreshToken;
  await user.save();

  logger.info(`User logged in successfully: ${email}`);

  // Set cookie
  res.cookie('token', accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  });

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      user: sanitizeUser(user),
      accessToken,
      refreshToken
    }
  });
});

/**
 * @desc    Resend OTP
 * @route   POST /api/auth/resend-otp
 * @access  Public
 */
const resendOTPHandler = asyncHandler(async (req, res, next) => {
  const { email, type } = req.body;

  // Find user
  const user = await User.findOne({ email });

  if (!user) {
    return next(new AppError(MESSAGES.ERROR.USER_NOT_FOUND, 404));
  }

  // Resend OTP
  const result = await resendOTP(email, user.name, type);

  if (!result.success) {
    return next(new AppError(result.message, 400));
  }

  res.status(200).json({
    success: true,
    message: MESSAGES.SUCCESS.OTP_SENT,
    data: {
      expiresIn: result.expiresIn,
      ...(process.env.NODE_ENV === 'development' && { otp: result.otp })
    }
  });
});

/**
 * @desc    Get current logged in user
 * @route   GET /api/auth/me
 * @access  Private
 */
const getCurrentUser = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user._id);

  if (!user) {
    return next(new AppError(MESSAGES.ERROR.USER_NOT_FOUND, 404));
  }

  res.status(200).json({
    success: true,
    data: {
      user: sanitizeUser(user)
    }
  });
});

/**
 * @desc    Logout user
 * @route   POST /api/auth/logout
 * @access  Private
 */
const logout = asyncHandler(async (req, res, next) => {
  // Clear refresh token from database
  await User.findByIdAndUpdate(req.user._id, {
    refreshToken: null
  });

  // Clear cookie
  res.cookie('token', '', {
    httpOnly: true,
    expires: new Date(0)
  });

  logger.info(`User logged out: ${req.user.email}`);

  res.status(200).json({
    success: true,
    message: MESSAGES.SUCCESS.LOGOUT
  });
});

/**
 * @desc    Change password
 * @route   PUT /api/auth/change-password
 * @access  Private
 */
const changePassword = asyncHandler(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;

  // Get user with password
  const user = await User.findById(req.user._id).select('+password');

  if (!user) {
    return next(new AppError(MESSAGES.ERROR.USER_NOT_FOUND, 404));
  }

  // Verify current password
  const isValid = await comparePassword(currentPassword, user.password);

  if (!isValid) {
    return next(new AppError('Current password is incorrect', 400));
  }

  // Hash new password
  user.password = await hashPassword(newPassword);
  await user.save();

  logger.info(`Password changed for user: ${user.email}`);

  res.status(200).json({
    success: true,
    message: MESSAGES.SUCCESS.PASSWORD_CHANGED
  });
});

/**
 * @desc    Refresh access token
 * @route   POST /api/auth/refresh-token
 * @access  Public
 */
const refreshToken = asyncHandler(async (req, res, next) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return next(new AppError('Refresh token is required', 400));
  }

  try {
    // Verify refresh token
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

    // Get user with refreshToken field
    const user = await User.findById(decoded.id).select('+refreshToken');

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    // Check if refresh token matches
    if (user.refreshToken !== refreshToken) {
      return next(new AppError('Invalid refresh token', 401));
    }

    // Generate new access token
    const newAccessToken = generateToken(user._id, user.role);

    logger.info(`Access token refreshed for: ${user.email}`);

    res.status(200).json({
      success: true,
      data: {
        accessToken: newAccessToken
      }
    });
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return next(new AppError('Invalid refresh token', 401));
    }
    if (error.name === 'TokenExpiredError') {
      return next(new AppError('Refresh token expired', 401));
    }
    return next(error);
  }
});

/**
 * @desc    Check if any admin exists
 * @route   GET /api/auth/check-admin
 * @access  Public
 */
const checkAdminExists = asyncHandler(async (req, res, next) => {
  const adminExists = await User.findOne({ role: ROLES.ADMIN });
  
  res.status(200).json({
    success: true,
    data: {
      adminExists: !!adminExists,
      message: adminExists 
        ? 'Admin user already exists' 
        : 'No admin user found - first user can register as admin'
    }
  });
});

module.exports = {
  register,
  verifyOTPAndActivate,
  login,
  verifyLoginOTP,
  resendOTPHandler,
  getCurrentUser,
  logout,
  changePassword,
  refreshToken,
  checkAdminExists,
};