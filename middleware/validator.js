const { body, param, query, validationResult } = require('express-validator');
const { REGEX, EXPENSE_CATEGORIES } = require('../utils/constants');
const { AppError } = require('./errorHandler');

/**
 * Validation Middleware
 * Validates request data using express-validator
 */

/**
 * Handle Validation Errors
 */
const validate = (req, res, next) => {
  const errors = validationResult(req);
  
  if (!errors.isEmpty()) {
    const errorMessages = errors.array().map(err => err.msg);
    return next(new AppError(errorMessages.join(', '), 400));
  }
  
  next();
};

/**
 * Registration Validation Rules
 */
const validateRegistration = [
  body('name')
    .trim()
    .notEmpty().withMessage('Name is required')
    .isLength({ min: 2, max: 50 }).withMessage('Name must be between 2 and 50 characters'),
  
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email')
    .normalizeEmail(),
  
  body('mobile')
    .trim()
    .notEmpty().withMessage('Mobile number is required')
    .matches(REGEX.MOBILE).withMessage('Please provide a valid mobile number'),
  
  body('password')
    .notEmpty().withMessage('Password is required')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(REGEX.PASSWORD).withMessage('Password must contain at least one uppercase letter, one lowercase letter, one number and one special character'),
  
  body('role')
    .optional()
    .isIn(['user', 'admin']).withMessage('Role must be either user or admin'),
  
  validate
];

/**
 * Login Validation Rules
 */
const validateLogin = [
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email')
    .normalizeEmail(),
  
  body('password')
    .notEmpty().withMessage('Password is required'),
  
  validate
];

/**
 * OTP Verification Validation Rules
 */
const validateOTP = [
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email')
    .normalizeEmail(),
  
  body('otp')
    .trim()
    .notEmpty().withMessage('OTP is required')
    .matches(REGEX.OTP).withMessage('OTP must be a 6-digit number'),
  
  body('type')
    .optional()
    .isIn(['registration', 'login', 'password_reset']).withMessage('Invalid OTP type'),
  
  validate
];

/**
 * Resend OTP Validation Rules
 */
const validateResendOTP = [
  body('email')
    .trim()
    .notEmpty().withMessage('Email is required')
    .isEmail().withMessage('Please provide a valid email')
    .normalizeEmail(),
  
  body('type')
    .notEmpty().withMessage('OTP type is required')
    .isIn(['registration', 'login', 'password_reset']).withMessage('Invalid OTP type'),
  
  validate
];

/**
 * Password Change Validation Rules
 */
const validatePasswordChange = [
  body('currentPassword')
    .notEmpty().withMessage('Current password is required'),
  
  body('newPassword')
    .notEmpty().withMessage('New password is required')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
    .matches(REGEX.PASSWORD).withMessage('Password must contain at least one uppercase letter, one lowercase letter, one number and one special character'),
  
  body('confirmPassword')
    .notEmpty().withMessage('Confirm password is required')
    .custom((value, { req }) => {
      if (value !== req.body.newPassword) {
        throw new Error('Passwords do not match');
      }
      return true;
    }),
  
  validate
];

/**
 * Profile Update Validation Rules
 */
const validateProfileUpdate = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 }).withMessage('Name must be between 2 and 50 characters'),
  
  body('mobile')
    .optional()
    .trim()
    .matches(REGEX.MOBILE).withMessage('Please provide a valid mobile number'),
  
  body('email')
    .optional()
    .trim()
    .isEmail().withMessage('Please provide a valid email')
    .normalizeEmail(),
  
  validate
];

/**
 * Expense Validation Rules
 */
const validateExpense = [
  body('amount')
    .notEmpty().withMessage('Amount is required')
    .isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0'),
  
  body('category')
    .notEmpty().withMessage('Category is required')
    .isIn(EXPENSE_CATEGORIES).withMessage('Invalid category'),
  
  body('date')
    .optional()
    .isISO8601().withMessage('Invalid date format'),
  
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 }).withMessage('Description cannot exceed 500 characters'),
  
  body('notes')
    .optional()
    .trim()
    .isLength({ max: 1000 }).withMessage('Notes cannot exceed 1000 characters'),
  
  body('location.latitude')
    .optional()
    .isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude'),
  
  body('location.longitude')
    .optional()
    .isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude'),
  
  validate
];

/**
 * Expense Update Validation Rules
 */
const validateExpenseUpdate = [
  body('amount')
    .optional()
    .isFloat({ min: 0.01 }).withMessage('Amount must be greater than 0'),
  
  body('category')
    .optional()
    .isIn(EXPENSE_CATEGORIES).withMessage('Invalid category'),
  
  body('date')
    .optional()
    .isISO8601().withMessage('Invalid date format'),
  
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 }).withMessage('Description cannot exceed 500 characters'),
  
  body('notes')
    .optional()
    .trim()
    .isLength({ max: 1000 }).withMessage('Notes cannot exceed 1000 characters'),
  
  validate
];

/**
 * ID Parameter Validation
 */
const validateId = [
  param('id')
    .isMongoId().withMessage('Invalid ID format'),
  
  validate
];

/**
 * Pagination Validation
 */
const validatePagination = [
  query('page')
    .optional()
    .isInt({ min: 1 }).withMessage('Page must be a positive integer'),
  
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  
  validate
];

/**
 * Date Range Validation
 */
const validateDateRange = [
  query('startDate')
    .optional()
    .isISO8601().withMessage('Invalid start date format'),
  
  query('endDate')
    .optional()
    .isISO8601().withMessage('Invalid end date format')
    .custom((endDate, { req }) => {
      if (req.query.startDate && endDate) {
        if (new Date(endDate) < new Date(req.query.startDate)) {
          throw new Error('End date must be after start date');
        }
      }
      return true;
    }),
  
  validate
];

/**
 * Location Permission Validation
 */
const validateLocationPermission = [
  body('latitude')
    .notEmpty().withMessage('Latitude is required')
    .isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude'),
  
  body('longitude')
    .notEmpty().withMessage('Longitude is required')
    .isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude'),
  
  validate
];

module.exports = {
  validate,
  validateRegistration,
  validateLogin,
  validateOTP,
  validateResendOTP,
  validatePasswordChange,
  validateProfileUpdate,
  validateExpense,
  validateExpenseUpdate,
  validateId,
  validatePagination,
  validateDateRange,
  validateLocationPermission
};