const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { REGEX } = require('./constants');

/**
 * Helper Functions
 * Utility functions used across the application
 */

/**
 * Generate JWT Token
 * @param {String} userId - User ID
 * @param {String} role - User role
 * @returns {String} - JWT token
 */
const generateToken = (userId, role) => {
  return jwt.sign(
    { id: userId, role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE }
  );
};

/**
 * Generate Refresh Token
 * @param {String} userId - User ID
 * @returns {String} - Refresh token
 */
const generateRefreshToken = (userId) => {
  return jwt.sign(
    { id: userId },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRE }
  );
};

/**
 * Verify JWT Token
 * @param {String} token - JWT token
 * @returns {Object} - Decoded token payload
 */
const verifyToken = (token) => {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    throw new Error('Invalid token');
  }
};

/**
 * Hash Password
 * @param {String} password - Plain text password
 * @returns {String} - Hashed password
 */
const hashPassword = async (password) => {
  const salt = await bcrypt.genSalt(10);
  return await bcrypt.hash(password, salt);
};

/**
 * Compare Password
 * @param {String} password - Plain text password
 * @param {String} hashedPassword - Hashed password
 * @returns {Boolean} - Match result
 */
const comparePassword = async (password, hashedPassword) => {
  return await bcrypt.compare(password, hashedPassword);
};

/**
 * Generate Random OTP
 * @param {Number} length - OTP length (default: 6)
 * @returns {String} - OTP
 */
const generateOTP = (length = 6) => {
  const digits = '0123456789';
  let otp = '';
  for (let i = 0; i < length; i++) {
    otp += digits[Math.floor(Math.random() * digits.length)];
  }
  return otp;
};

/**
 * Validate Email
 * @param {String} email - Email address
 * @returns {Boolean} - Validation result
 */
const isValidEmail = (email) => {
  return REGEX.EMAIL.test(email);
};

/**
 * Validate Mobile Number
 * @param {String} mobile - Mobile number
 * @returns {Boolean} - Validation result
 */
const isValidMobile = (mobile) => {
  return REGEX.MOBILE.test(mobile);
};

/**
 * Validate Password Strength
 * @param {String} password - Password
 * @returns {Boolean} - Validation result
 */
const isStrongPassword = (password) => {
  return REGEX.PASSWORD.test(password);
};

/**
 * Format Date
 * @param {Date} date - Date object
 * @returns {String} - Formatted date string
 */
const formatDate = (date) => {
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
};

/**
 * Format Currency
 * @param {Number} amount - Amount
 * @param {String} currency - Currency code (default: USD)
 * @returns {String} - Formatted currency string
 */
const formatCurrency = (amount, currency = 'USD') => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency
  }).format(amount);
};

/**
 * Sanitize User Data (Remove sensitive fields)
 * @param {Object} user - User object
 * @returns {Object} - Sanitized user object
 */
const sanitizeUser = (user) => {
  const userObject = user.toObject ? user.toObject() : user;
  const { password, refreshToken, ...sanitizedUser } = userObject;
  return sanitizedUser;
};

/**
 * Generate Pagination Metadata
 * @param {Number} page - Current page
 * @param {Number} limit - Items per page
 * @param {Number} total - Total items
 * @returns {Object} - Pagination metadata
 */
const getPaginationMetadata = (page, limit, total) => {
  const totalPages = Math.ceil(total / limit);
  return {
    currentPage: page,
    totalPages,
    totalItems: total,
    itemsPerPage: limit,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1
  };
};

/**
 * Calculate Distance Between Two Coordinates (Haversine Formula)
 * @param {Object} coord1 - {latitude, longitude}
 * @param {Object} coord2 - {latitude, longitude}
 * @returns {Number} - Distance in kilometers
 */
const calculateDistance = (coord1, coord2) => {
  const R = 6371; // Earth's radius in km
  const dLat = toRad(coord2.latitude - coord1.latitude);
  const dLon = toRad(coord2.longitude - coord1.longitude);
  
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(coord1.latitude)) * Math.cos(toRad(coord2.latitude)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const toRad = (value) => {
  return (value * Math.PI) / 180;
};

/**
 * Extract File Extension
 * @param {String} filename - Filename
 * @returns {String} - File extension
 */
const getFileExtension = (filename) => {
  return filename.slice(((filename.lastIndexOf('.') - 1) >>> 0) + 2);
};

/**
 * Generate Unique Filename
 * @param {String} originalName - Original filename
 * @returns {String} - Unique filename
 */
const generateUniqueFilename = (originalName) => {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 1000);
  const extension = getFileExtension(originalName);
  return `${timestamp}-${random}.${extension}`;
};

module.exports = {
  generateToken,
  generateRefreshToken,
  verifyToken,
  hashPassword,
  comparePassword,
  generateOTP,
  isValidEmail,
  isValidMobile,
  isStrongPassword,
  formatDate,
  formatCurrency,
  sanitizeUser,
  getPaginationMetadata,
  calculateDistance,
  getFileExtension,
  generateUniqueFilename
};