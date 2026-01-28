/**
 * Backend Constants
 * All constant values used throughout the backend
 */

// ============================================================================
// User Roles
// ============================================================================

const ROLES = {
  USER: 'user',
  ADMIN: 'admin'
};

// ============================================================================
// User Status
// ============================================================================

const USER_STATUS = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  BLOCKED: 'blocked',
  PENDING: 'pending'
};

// ============================================================================
// OTP Types
// ============================================================================

const OTP_TYPES = {
  REGISTRATION: 'registration',
  LOGIN: 'login',
  PASSWORD_RESET: 'password_reset'
};

// ============================================================================
// Messages
// ============================================================================

const MESSAGES = {
  SUCCESS: {
    REGISTRATION: 'Registration successful. Please verify your email with OTP.',
    LOGIN: 'OTP sent to your email. Please verify to login.',
    OTP_VERIFIED: 'OTP verified successfully.',
    OTP_SENT: 'OTP sent successfully.',
    LOGOUT: 'Logged out successfully.',
    PASSWORD_CHANGED: 'Password changed successfully.',
    PROFILE_UPDATED: 'Profile updated successfully.',
    EXPENSE_CREATED: 'Expense created successfully.',
    EXPENSE_UPDATED: 'Expense updated successfully.',
    EXPENSE_DELETED: 'Expense deleted successfully.'
  },
  ERROR: {
    USER_NOT_FOUND: 'User not found.',
    INVALID_CREDENTIALS: 'Invalid email or password.',
    INVALID_OTP: 'Invalid or expired OTP.',
    EMAIL_EXISTS: 'Email already registered.',
    MOBILE_EXISTS: 'Mobile number already registered.',
    ADMIN_EXISTS: 'Admin user already exists. Only one admin can be registered.',
    UNAUTHORIZED: 'Unauthorized access.',
    FORBIDDEN: 'Access forbidden.',
    VALIDATION_ERROR: 'Validation error.',
    SERVER_ERROR: 'Internal server error.',
    TOKEN_EXPIRED: 'Token expired. Please login again.',
    INVALID_TOKEN: 'Invalid token.',
    OTP_LIMIT_EXCEEDED: 'Too many OTP requests. Please try again later.'
  }
};

// ============================================================================
// Regex Patterns
// ============================================================================

const REGEX = {
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  MOBILE: /^[6-9]\d{9}$/,
  PASSWORD: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/,
  NAME: /^[a-zA-Z\s]{2,50}$/,
  OTP: /^\d{6}$/
};

// ============================================================================
// Pagination
// ============================================================================

const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 10,
  MAX_LIMIT: 100
};

// ============================================================================
// OTP Configuration
// ============================================================================

const OTP_CONFIG = {
  LENGTH: 6,
  EXPIRY: 10 * 60 * 1000, // 10 minutes
  MAX_ATTEMPTS: 5,
  RESEND_COOLDOWN: 60 * 1000 // 1 minute
};

// ============================================================================
// Rate Limiting Configuration
// ============================================================================

const RATE_LIMIT = {
  WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  MAX_REQUESTS: 100, // 100 requests per window
  AUTH_WINDOW_MS: 15 * 60 * 1000, // 15 minutes for auth routes
  AUTH_MAX_REQUESTS: 5, // 5 authentication attempts per window
  OTP_WINDOW_MS: 60 * 1000, // 1 minute for OTP
  OTP_MAX_REQUESTS: 3 // 3 OTP requests per minute
};

// ============================================================================
// Expense Categories
// ============================================================================

const EXPENSE_CATEGORIES = [
  'food',
  'transport',
  'shopping',
  'entertainment',
  'bills',
  'healthcare',
  'education',
  'other'
];

// ============================================================================
// Payment Methods
// ============================================================================

const PAYMENT_METHODS = [
  'cash',
  'card',
  'upi',
  'netbanking',
  'other'
];

// ============================================================================
// File Upload Configuration
// ============================================================================

const FILE_UPLOAD = {
  MAX_SIZE: 5 * 1024 * 1024, // 5MB
  ALLOWED_TYPES: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'],
  UPLOAD_PATH: 'uploads/'
};

// ============================================================================
// JWT Configuration
// ============================================================================

const JWT = {
  COOKIE_EXPIRES: 7 * 24 * 60 * 60 * 1000 // 7 days
};

// // ============================================================================
// // Export All Constants
// // ============================================================================

// module.exports = {
//   ROLES,
//   USER_STATUS,
//   OTP_TYPES,
//   MESSAGES,
//   REGEX,
//   PAGINATION,
//   OTP_CONFIG,
//   RATE_LIMIT, // ADDED - This was missing
//   EXPENSE_CATEGORIES,
//   PAYMENT_METHODS,
//   FILE_UPLOAD,
//   JWT
// };

// ... your existing constants ...

// ============================================================================
// WhatsApp Commands
// ============================================================================

const WHATSAPP_COMMANDS = {
  ADD: '/add',
  LIST: '/list',
  REPORT: '/report',
  DELETE: '/delete',
  EDIT: '/edit',
  HELP: '/help'
};

// ============================================================================
// OCR Configuration
// ============================================================================

const OCR_CONFIG = {
  MIN_CONFIDENCE: 60,
  SUPPORTED_LANGUAGES: ['eng'],
  MAX_IMAGE_SIZE: 5 * 1024 * 1024, // 5MB
  SUPPORTED_FORMATS: ['jpg', 'jpeg', 'png', 'webp']
};

// ============================================================================
// Export All Constants (UPDATE THIS)
// ============================================================================

// Update export at the bottom
module.exports = {
  ROLES,
  USER_STATUS,
  OTP_TYPES,
  MESSAGES,
  REGEX,
  PAGINATION,
  OTP_CONFIG,
  RATE_LIMIT,
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  FILE_UPLOAD,
  JWT,
  WHATSAPP_COMMANDS  // ADD THIS
};