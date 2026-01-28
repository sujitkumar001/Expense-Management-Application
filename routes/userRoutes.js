const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');

// Import controllers
const {
  getProfile,
  updateProfile,
  uploadProfilePicture,
  updateLocationPermission,
  updateLocation,
  revokeLocationPermission,
  deleteAccount
} = require('../controllers/userController');

// Import middleware
const { protect } = require('../middleware/auth');
const {
  validateProfileUpdate,
  validateLocationPermission
} = require('../middleware/validator');

/**
 * Multer Configuration for File Upload
 */
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'profile-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only JPEG, JPG, PNG and WEBP are allowed'), false);
  }
};

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB
  },
  fileFilter: fileFilter
});

/**
 * User Routes
 * All routes require authentication
 */

/**
 * @route   GET /api/users/profile
 * @desc    Get user profile
 * @access  Private
 */
router.get('/profile', protect, getProfile);

/**
 * @route   PUT /api/users/profile
 * @desc    Update user profile
 * @access  Private
 */
router.put('/profile', protect, validateProfileUpdate, updateProfile);

/**
 * @route   POST /api/users/profile-picture
 * @desc    Upload profile picture
 * @access  Private
 */
router.post('/profile-picture', protect, upload.single('image'), uploadProfilePicture);

/**
 * @route   PUT /api/users/location-permission
 * @desc    Grant location permission and save initial location
 * @access  Private
 */
router.put('/location-permission', protect, validateLocationPermission, updateLocationPermission);

/**
 * @route   PUT /api/users/location
 * @desc    Update user location
 * @access  Private
 */
router.put('/location', protect, validateLocationPermission, updateLocation);

/**
 * @route   DELETE /api/users/location-permission
 * @desc    Revoke location permission
 * @access  Private
 */
router.delete('/location-permission', protect, revokeLocationPermission);

/**
 * @route   DELETE /api/users/account
 * @desc    Delete user account
 * @access  Private
 */
router.delete('/account', protect, deleteAccount);

module.exports = router;