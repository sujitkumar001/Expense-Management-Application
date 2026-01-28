const User = require('../models/User');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { sanitizeUser } = require('../utils/helpers');
const { MESSAGES } = require('../utils/constants');
const { uploadToCloudinary, deleteFromCloudinary } = require('../config/cloudinary');
const logger = require('../utils/logger');

/**
 * User Controller
 * Handles user profile management and settings
 */

/**
 * @desc    Get user profile
 * @route   GET /api/users/profile
 * @access  Private
 */
const getProfile = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user._id);

  res.status(200).json({
    success: true,
    data: {
      user: sanitizeUser(user)
    }
  });
});

/**
 * @desc    Update user profile
 * @route   PUT /api/users/profile
 * @access  Private
 */
const updateProfile = asyncHandler(async (req, res, next) => {
  const { name, mobile } = req.body;

  const user = await User.findById(req.user._id);

  if (!user) {
    return next(new AppError(MESSAGES.ERROR.USER_NOT_FOUND, 404));
  }

  // Update fields
  if (name) user.name = name;
  if (mobile) {
    // Check if mobile is already taken by another user
    const existingUser = await User.findOne({ mobile, _id: { $ne: user._id } });
    if (existingUser) {
      return next(new AppError('Mobile number already in use', 400));
    }
    user.mobile = mobile;
  }

  await user.save();

  logger.info(`Profile updated for user: ${user.email}`);

  res.status(200).json({
    success: true,
    message: MESSAGES.SUCCESS.PROFILE_UPDATED,
    data: {
      user: sanitizeUser(user)
    }
  });
});

/**
 * @desc    Upload profile picture
 * @route   POST /api/users/profile-picture
 * @access  Private
 */
const uploadProfilePicture = asyncHandler(async (req, res, next) => {
  if (!req.file) {
    return next(new AppError('Please upload an image', 400));
  }

  const user = await User.findById(req.user._id);

  // Delete old profile picture from Cloudinary if exists
  if (user.profilePicture) {
    try {
      const publicId = user.profilePicture.split('/').pop().split('.')[0];
      await deleteFromCloudinary(`profile-pictures/${publicId}`);
    } catch (error) {
      logger.warn(`Failed to delete old profile picture: ${error.message}`);
    }
  }

  // Upload new image to Cloudinary
  const uploadResult = await uploadToCloudinary(req.file.path, 'profile-pictures');

  user.profilePicture = uploadResult.url;
  await user.save();

  logger.info(`Profile picture updated for user: ${user.email}`);

  res.status(200).json({
    success: true,
    message: 'Profile picture updated successfully',
    data: {
      profilePicture: uploadResult.url
    }
  });
});

/**
 * @desc    Update location permission
 * @route   PUT /api/users/location-permission
 * @access  Private
 */
const updateLocationPermission = asyncHandler(async (req, res, next) => {
  const { latitude, longitude } = req.body;

  const user = await User.findById(req.user._id);

  user.locationPermission = {
    granted: true,
    grantedAt: new Date(),
    lastLocation: {
      latitude,
      longitude,
      timestamp: new Date()
    }
  };

  await user.save();

  logger.info(`Location permission granted for user: ${user.email}`);

  res.status(200).json({
    success: true,
    message: 'Location permission updated successfully',
    data: {
      locationPermission: user.locationPermission
    }
  });
});

/**
 * @desc    Update user location
 * @route   PUT /api/users/location
 * @access  Private
 */
const updateLocation = asyncHandler(async (req, res, next) => {
  const { latitude, longitude } = req.body;

  const user = await User.findById(req.user._id);

  if (!user.locationPermission.granted) {
    return next(new AppError('Location permission not granted', 403));
  }

  user.locationPermission.lastLocation = {
    latitude,
    longitude,
    timestamp: new Date()
  };

  await user.save();

  res.status(200).json({
    success: true,
    message: 'Location updated successfully',
    data: {
      location: user.locationPermission.lastLocation
    }
  });
});

/**
 * @desc    Revoke location permission
 * @route   DELETE /api/users/location-permission
 * @access  Private
 */
const revokeLocationPermission = asyncHandler(async (req, res, next) => {
  const user = await User.findById(req.user._id);

  user.locationPermission = {
    granted: false,
    grantedAt: null,
    lastLocation: {
      latitude: null,
      longitude: null,
      timestamp: null
    }
  };

  await user.save();

  logger.info(`Location permission revoked for user: ${user.email}`);

  res.status(200).json({
    success: true,
    message: 'Location permission revoked successfully'
  });
});

/**
 * @desc    Delete user account
 * @route   DELETE /api/users/account
 * @access  Private
 */
const deleteAccount = asyncHandler(async (req, res, next) => {
  const { password } = req.body;

  if (!password) {
    return next(new AppError('Password is required to delete account', 400));
  }

  // Get user with password
  const user = await User.findById(req.user._id).select('+password');

  // Verify password
  const isValid = await comparePassword(password, user.password);

  if (!isValid) {
    return next(new AppError('Incorrect password', 400));
  }

  // Delete user
  await User.findByIdAndDelete(req.user._id);

  logger.info(`User account deleted: ${user.email}`);

  // Clear cookie
  res.cookie('token', '', {
    httpOnly: true,
    expires: new Date(0)
  });

  res.status(200).json({
    success: true,
    message: 'Account deleted successfully'
  });
});

module.exports = {
  getProfile,
  updateProfile,
  uploadProfilePicture,
  updateLocationPermission,
  updateLocation,
  revokeLocationPermission,
  deleteAccount
};