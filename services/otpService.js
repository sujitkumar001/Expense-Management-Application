const OTP = require('../models/OTP');
const logger = require('../utils/logger');
const { generateOTP } = require('../utils/helpers');
const { OTP_TYPES } = require('../utils/constants');
const { sendOTPEmail } = require('./emailService');

/**
 * OTP Service using Email (100% FREE)
 * Handles OTP generation, sending via email, and verification
 */

/**
 * Generate and Send OTP via Email
 * @param {String} email - User's email address
 * @param {String} userName - User's name
 * @param {String} type - OTP type (registration, login, password_reset)
 * @returns {Object} - Result with OTP details
 */
const generateAndSendOTP = async (email, userName, type = OTP_TYPES.REGISTRATION) => {
  try {
    // Generate 6-digit OTP
    const otpCode = generateOTP(6);
    
    // Save OTP to database (using email as identifier)
    const expiryMinutes = parseInt(process.env.OTP_EXPIRY_MINUTES) || 10;
    await OTP.createOTP(email, otpCode, type, expiryMinutes);

    // Send OTP via Email
    await sendOTPEmail(email, otpCode, userName, type);

    logger.info(`OTP generated and sent to ${email} for ${type}`);

    return {
      success: true,
      message: 'OTP sent to your email successfully',
      expiresIn: expiryMinutes,
      // Only return OTP in development mode for testing
      ...(process.env.NODE_ENV === 'development' && { otp: otpCode })
    };
  } catch (error) {
    logger.error(`Generate and send OTP failed: ${error.message}`);
    throw error;
  }
};

const cleanupExpiredOTPs = async () => {
  try {
    const now = new Date();

    await OTP.deleteMany({
      expiresAt: { $lt: now }
    });

    console.log('Expired OTPs cleaned');
  } catch (error) {
    console.error('OTP cleanup error:', error);
  }
};


/**
 * Verify OTP
 * @param {String} email - User's email address
 * @param {String} otp - OTP code to verify
 * @param {String} type - OTP type
 * @returns {Object} - Verification result
 */
const verifyOTP = async (email, otp, type = OTP_TYPES.REGISTRATION) => {
  try {
    // Find the OTP (using email instead of mobile)
    const otpDoc = await OTP.findOne({
      mobile: email, // Field name is 'mobile' in schema but we use it for email
      type,
      isUsed: false
    }).sort({ createdAt: -1 });

    if (!otpDoc) {
      logger.warn(`No OTP found for ${email} and type ${type}`);
      return {
        success: false,
        message: 'Invalid OTP or OTP expired'
      };
    }

    // Check if expired
    if (otpDoc.isExpired()) {
      logger.warn(`OTP expired for ${email}`);
      return {
        success: false,
        message: 'OTP has expired. Please request a new one.'
      };
    }

    // Check attempts
    if (otpDoc.attemptsExceeded()) {
      logger.warn(`Max OTP attempts exceeded for ${email}`);
      return {
        success: false,
        message: 'Maximum verification attempts exceeded. Please request a new OTP.'
      };
    }

    // Verify OTP
    if (otpDoc.otp !== otp) {
      await otpDoc.incrementAttempts();
      const remainingAttempts = otpDoc.maxAttempts - otpDoc.attempts;
      
      logger.warn(`Invalid OTP attempt for ${email}. Remaining: ${remainingAttempts}`);
      
      return {
        success: false,
        message: `Invalid OTP. ${remainingAttempts} attempts remaining.`
      };
    }

    // Mark OTP as used
    otpDoc.isUsed = true;
    await otpDoc.save();

    logger.info(`OTP verified successfully for ${email}`);

    return {
      success: true,
      message: 'OTP verified successfully'
    };
  } catch (error) {
    logger.error(`OTP verification failed: ${error.message}`);
    throw error;
  }
};

/**
 * Resend OTP
 * @param {String} email - User's email address
 * @param {String} userName - User's name
 * @param {String} type - OTP type
 * @returns {Object} - Result
 */
const resendOTP = async (email, userName, type = OTP_TYPES.REGISTRATION) => {
  try {
    // Check if recent OTP exists (within last 2 minutes)
    const recentOTP = await OTP.findOne({
      mobile: email, // Using mobile field for email
      type,
      createdAt: { $gte: new Date(Date.now() - 2 * 60 * 1000) }
    });

    if (recentOTP && !recentOTP.isExpired()) {
      return {
        success: false,
        message: 'Please wait before requesting a new OTP',
        retryAfter: 120 // seconds
      };
    }

    // Generate and send new OTP
    return await generateAndSendOTP(email, userName, type);
  } catch (error) {
    logger.error(`Resend OTP failed: ${error.message}`);
    throw error;
  }
};

module.exports = {
  generateAndSendOTP,
  verifyOTP,
  resendOTP,
  cleanupExpiredOTPs
};