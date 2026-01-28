const mongoose = require('mongoose');
const { OTP_TYPES } = require('../utils/constants');

/**
 * OTP Schema
 * Stores OTP codes with expiration
 * Note: 'mobile' field is used for both mobile numbers and email addresses
 */
const otpSchema = new mongoose.Schema({
  mobile: {
    type: String,
    required: [true, 'Email/Mobile is required'],
    trim: true
  },
  otp: {
    type: String,
    required: [true, 'OTP is required']
  },
  type: {
    type: String,
    enum: Object.values(OTP_TYPES),
    required: [true, 'OTP type is required']
  },
  expiresAt: {
    type: Date,
    required: true,
    index: { expires: 0 } // TTL index - automatically delete document after expiration
  },
  isUsed: {
    type: Boolean,
    default: false
  },
  attempts: {
    type: Number,
    default: 0
  },
  maxAttempts: {
    type: Number,
    default: 3
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Index for quick lookups
otpSchema.index({ mobile: 1, type: 1, isUsed: 1 });
// Removed duplicate: otpSchema.index({ expiresAt: 1 }); 
// Already created by the TTL index above

// Method to check if OTP is expired
otpSchema.methods.isExpired = function() {
  return new Date() > this.expiresAt;
};

// Method to check if max attempts exceeded
otpSchema.methods.attemptsExceeded = function() {
  return this.attempts >= this.maxAttempts;
};

// Method to increment attempts
otpSchema.methods.incrementAttempts = async function() {
  this.attempts += 1;
  await this.save();
};

// Static method to create new OTP
otpSchema.statics.createOTP = async function(emailOrMobile, otp, type, expiryMinutes = 10) {
  // Delete any existing unused OTPs for this email/mobile and type
  await this.deleteMany({ mobile: emailOrMobile, type, isUsed: false });

  // Create new OTP
  const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);
  
  return await this.create({
    mobile: emailOrMobile,
    otp,
    type,
    expiresAt
  });
};

// Static method to verify OTP
otpSchema.statics.verifyOTP = async function(emailOrMobile, otp, type) {
  const otpDoc = await this.findOne({
    mobile: emailOrMobile,
    otp,
    type,
    isUsed: false
  });

  if (!otpDoc) {
    return { success: false, message: 'Invalid OTP' };
  }

  if (otpDoc.isExpired()) {
    return { success: false, message: 'OTP has expired' };
  }

  if (otpDoc.attemptsExceeded()) {
    return { success: false, message: 'Maximum verification attempts exceeded' };
  }

  // Mark as used
  otpDoc.isUsed = true;
  await otpDoc.save();

  return { success: true, message: 'OTP verified successfully' };
};

const OTP = mongoose.model('OTP', otpSchema);

module.exports = OTP;