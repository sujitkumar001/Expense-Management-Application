const User = require('../models/User');
const Expense = require('../models/Expense');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { hashPassword, sanitizeUser } = require('../utils/helpers');
const logger = require('../utils/logger');

// ============================================================================
// DASHBOARD STATS
// ============================================================================

/**
 * @desc    Get dashboard statistics
 * @route   GET /api/admin/dashboard/stats
 * @access  Private/Admin
 */
exports.getDashboardStats = asyncHandler(async (req, res) => {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);

  // Parallel queries for better performance
  const [
    totalUsers,
    activeUsers,
    totalExpenses,
    todayExpenses,
    monthExpenses,
    lastMonthExpenses,
    recentUsers,
    recentExpenses,
    categoryBreakdown,
    topSpenders,
  ] = await Promise.all([
    // Total users
    User.countDocuments(),
    
    // Active users
    User.countDocuments({ status: 'active', isActive: true }),
    
    // Total expenses
    Expense.countDocuments(),
    
    // Today's expenses
    Expense.aggregate([
      { $match: { date: { $gte: startOfToday } } },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    
    // This month's expenses
    Expense.aggregate([
      { $match: { date: { $gte: startOfMonth } } },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    
    // Last month's expenses
    Expense.aggregate([
      { $match: { date: { $gte: startOfLastMonth, $lte: endOfLastMonth } } },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    
    // Recent users (last 5)
    User.find()
      .select('name email role createdAt')
      .sort({ createdAt: -1 })
      .limit(5),
    
    // Recent expenses (last 10)
    Expense.find()
      .populate('userId', 'name email')
      .select('amount category description date location')
      .sort({ createdAt: -1 })
      .limit(10),
    
    // Category breakdown
    Expense.aggregate([
      { $group: { 
          _id: '$category', 
          total: { $sum: '$amount' }, 
          count: { $sum: 1 } 
        } 
      },
      { $sort: { total: -1 } },
    ]),
    
    // Top spenders (this month)
    Expense.aggregate([
      { $match: { date: { $gte: startOfMonth } } },
      { $group: { 
          _id: '$userId', 
          total: { $sum: '$amount' }, 
          count: { $sum: 1 } 
        } 
      },
      { $sort: { total: -1 } },
      { $limit: 5 },
      { $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' },
      { $project: {
          _id: 1,
          total: 1,
          count: 1,
          'user.name': 1,
          'user.email': 1
        }
      }
    ]),
  ]);

  // Calculate growth percentages
  const todayTotal = todayExpenses[0]?.total || 0;
  const monthTotal = monthExpenses[0]?.total || 0;
  const lastMonthTotal = lastMonthExpenses[0]?.total || 0;
  const monthGrowth = lastMonthTotal > 0 
    ? ((monthTotal - lastMonthTotal) / lastMonthTotal * 100).toFixed(2)
    : 0;

  res.json({
    success: true,
    data: {
      overview: {
        totalUsers,
        activeUsers,
        inactiveUsers: totalUsers - activeUsers,
        totalExpenses,
        todayExpenses: {
          amount: todayTotal,
          count: todayExpenses[0]?.count || 0,
        },
        monthExpenses: {
          amount: monthTotal,
          count: monthExpenses[0]?.count || 0,
          growth: parseFloat(monthGrowth),
        },
      },
      recentUsers,
      recentExpenses,
      categoryBreakdown,
      topSpenders,
    },
  });
});

// ============================================================================
// USER MANAGEMENT
// ============================================================================

/**
 * @desc    Get all users with filters
 * @route   GET /api/admin/users
 * @access  Private/Admin
 */
exports.getUsers = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 10,
    search = '',
    role = '',
    isActive = '',
    sortBy = 'createdAt',
    sortOrder = 'desc',
  } = req.query;

  // Build filter query
  const filter = {};
  
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { mobile: { $regex: search, $options: 'i' } },
    ];
  }

  if (role) {
    filter.role = role;
  }

  if (isActive !== '') {
    filter.isActive = isActive === 'true';
  }

  // Pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);
  const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

  // Execute queries
  const [users, total] = await Promise.all([
    User.find(filter)
      .select('-password -refreshToken')
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit)),
    User.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: {
      users,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    },
  });
});

/**
 * @desc    Get user by ID
 * @route   GET /api/admin/users/:id
 * @access  Private/Admin
 */
exports.getUserById = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id)
    .select('-password -refreshToken');

  if (!user) {
    throw new AppError('User not found', 404);
  }

  // Get user's expense statistics
  const [expenseStats, recentExpenses] = await Promise.all([
    Expense.aggregate([
      { $match: { userId: user._id } },
      {
        $group: {
          _id: null,
          totalExpenses: { $sum: 1 },
          totalAmount: { $sum: '$amount' },
          avgAmount: { $avg: '$amount' },
        },
      },
    ]),
    Expense.find({ userId: user._id })
      .sort({ createdAt: -1 })
      .limit(10),
  ]);

  res.json({
    success: true,
    data: {
      user,
      stats: expenseStats[0] || {
        totalExpenses: 0,
        totalAmount: 0,
        avgAmount: 0,
      },
      recentExpenses,
    },
  });
});

/**
 * @desc    Create new user
 * @route   POST /api/admin/users
 * @access  Private/Admin
 */
exports.createUser = asyncHandler(async (req, res) => {
  const { name, email, mobile, password, role = 'user' } = req.body;

  // Validate required fields
  if (!name || !email || !mobile || !password) {
    throw new AppError('Please provide all required fields', 400);
  }

  // Check if user exists
  const userExists = await User.findOne({
    $or: [{ email }, { mobile }],
  });

  if (userExists) {
    throw new AppError('User with this email or mobile already exists', 400);
  }

  // Hash password
  const hashedPassword = await hashPassword(password);

  // Create user
  const user = await User.create({
    name,
    email,
    mobile,
    password: hashedPassword,
    role,
    isEmailVerified: true, // Admin-created users are auto-verified
    createdBy: req.user._id,
  });

  logger.info(`User created by admin: ${email} by ${req.user.email}`);

  res.status(201).json({
    success: true,
    message: 'User created successfully',
    data: { user: sanitizeUser(user) },
  });
});

/**
 * @desc    Update user
 * @route   PUT /api/admin/users/:id
 * @access  Private/Admin
 */
exports.updateUser = asyncHandler(async (req, res) => {
  const { name, email, mobile, role, isActive } = req.body;

  const user = await User.findById(req.params.id);

  if (!user) {
    throw new AppError('User not found', 404);
  }

  // Prevent admin from updating their own role
  if (user._id.toString() === req.user._id.toString() && role && role !== user.role) {
    throw new AppError('You cannot change your own role', 400);
  }

  // Check if email/mobile is already taken by another user
  if (email && email !== user.email) {
    const emailExists = await User.findOne({ email, _id: { $ne: user._id } });
    if (emailExists) {
      throw new AppError('Email already in use', 400);
    }
  }

  if (mobile && mobile !== user.mobile) {
    const mobileExists = await User.findOne({ mobile, _id: { $ne: user._id } });
    if (mobileExists) {
      throw new AppError('Mobile number already in use', 400);
    }
  }

  // Update fields
  if (name) user.name = name;
  if (email) user.email = email;
  if (mobile) user.mobile = mobile;
  if (role) user.role = role;
  if (typeof isActive === 'boolean') user.isActive = isActive;

  await user.save();

  logger.info(`User updated by admin: ${user.email} by ${req.user.email}`);

  res.json({
    success: true,
    message: 'User updated successfully',
    data: { user: sanitizeUser(user) },
  });
});

/**
 * @desc    Delete user
 * @route   DELETE /api/admin/users/:id
 * @access  Private/Admin
 */
exports.deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    throw new AppError('User not found', 404);
  }

  // Prevent admin from deleting themselves
  if (user._id.toString() === req.user._id.toString()) {
    throw new AppError('You cannot delete your own account', 400);
  }

  // Check if this is the last admin
  if (user.role === 'admin') {
    const adminCount = await User.countDocuments({ role: 'admin' });
    if (adminCount === 1) {
      throw new AppError('Cannot delete the last admin user', 400);
    }
  }

  // Delete user's expenses
  await Expense.deleteMany({ userId: user._id });

  // Delete user
  await user.deleteOne();

  logger.info(`User deleted by admin: ${user.email} by ${req.user.email}`);

  res.json({
    success: true,
    message: 'User and associated expenses deleted successfully',
  });
});

/**
 * @desc    Toggle user status (activate/deactivate)
 * @route   PATCH /api/admin/users/:id/toggle-status
 * @access  Private/Admin
 */
exports.toggleUserStatus = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    throw new AppError('User not found', 404);
  }

  // Prevent admin from deactivating themselves
  if (user._id.toString() === req.user._id.toString()) {
    throw new AppError('You cannot change your own status', 400);
  }

  user.isActive = !user.isActive;
  await user.save();

  logger.info(
    `User ${user.isActive ? 'activated' : 'deactivated'} by admin: ${user.email} by ${req.user.email}`
  );

  res.json({
    success: true,
    message: `User ${user.isActive ? 'activated' : 'deactivated'} successfully`,
    data: { user: sanitizeUser(user) },
  });
});

/**
 * @desc    Promote user to admin
 * @route   PATCH /api/admin/users/:id/promote
 * @access  Private/Admin
 */
exports.promoteToAdmin = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    throw new AppError('User not found', 404);
  }

  if (user.role === 'admin') {
    throw new AppError('User is already an admin', 400);
  }

  user.role = 'admin';
  await user.save();

  logger.info(`User promoted to admin: ${user.email} by ${req.user.email}`);

  res.json({
    success: true,
    message: 'User promoted to admin successfully',
    data: { user: sanitizeUser(user) },
  });
});

/**
 * @desc    Demote admin to user
 * @route   PATCH /api/admin/users/:id/demote
 * @access  Private/Admin
 */
exports.demoteToUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    throw new AppError('User not found', 404);
  }

  if (user.role !== 'admin') {
    throw new AppError('User is not an admin', 400);
  }

  // Prevent self-demotion
  if (user._id.toString() === req.user._id.toString()) {
    throw new AppError('You cannot demote yourself', 400);
  }

  // Check if this is the last admin
  const adminCount = await User.countDocuments({ role: 'admin' });
  if (adminCount === 1) {
    throw new AppError('Cannot demote the last admin user', 400);
  }

  user.role = 'user';
  await user.save();

  logger.info(`Admin demoted to user: ${user.email} by ${req.user.email}`);

  res.json({
    success: true,
    message: 'Admin demoted to user successfully',
    data: { user: sanitizeUser(user) },
  });
});

// ============================================================================
// EXPENSE MANAGEMENT
// ============================================================================

/**
 * @desc    Get all expenses with advanced filters
 * @route   GET /api/admin/expenses
 * @access  Private/Admin
 */
exports.getAllExpenses = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 10,
    userId = '',
    category = '',
    startDate = '',
    endDate = '',
    minAmount = '',
    maxAmount = '',
    search = '',
    sortBy = 'date',
    sortOrder = 'desc',
  } = req.query;

  // Build filter query
  const filter = {};

  if (userId) filter.userId = userId;
  if (category) filter.category = category;
  
  if (startDate || endDate) {
    filter.date = {};
    if (startDate) filter.date.$gte = new Date(startDate);
    if (endDate) filter.date.$lte = new Date(endDate);
  }

  if (minAmount || maxAmount) {
    filter.amount = {};
    if (minAmount) filter.amount.$gte = parseFloat(minAmount);
    if (maxAmount) filter.amount.$lte = parseFloat(maxAmount);
  }

  if (search) {
    filter.$or = [
      { description: { $regex: search, $options: 'i' } },
      { category: { $regex: search, $options: 'i' } },
    ];
  }

  // Pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);
  const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

  // Execute queries
  const [expenses, total, summary] = await Promise.all([
    Expense.find(filter)
      .populate('userId', 'name email mobile')
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit)),
    Expense.countDocuments(filter),
    Expense.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalAmount: { $sum: '$amount' },
          avgAmount: { $avg: '$amount' },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  res.json({
    success: true,
    data: {
      expenses,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
      summary: summary[0] || { totalAmount: 0, avgAmount: 0, count: 0 },
    },
  });
});

/**
 * @desc    Get expense analytics
 * @route   GET /api/admin/expenses/analytics
 * @access  Private/Admin
 */
exports.getExpenseAnalytics = asyncHandler(async (req, res) => {
  const { startDate, endDate, groupBy = 'day' } = req.query;

  const matchStage = {};
  if (startDate || endDate) {
    matchStage.date = {};
    if (startDate) matchStage.date.$gte = new Date(startDate);
    if (endDate) matchStage.date.$lte = new Date(endDate);
  }

  // Date grouping format based on groupBy parameter
  let dateFormat;
  switch (groupBy) {
    case 'month':
      dateFormat = { $dateToString: { format: '%Y-%m', date: '$date' } };
      break;
    case 'week':
      dateFormat = { $dateToString: { format: '%Y-W%U', date: '$date' } };
      break;
    case 'day':
    default:
      dateFormat = { $dateToString: { format: '%Y-%m-%d', date: '$date' } };
      break;
  }

  const [
    categoryAnalytics,
    userAnalytics,
    timeSeriesData,
    locationAnalytics,
  ] = await Promise.all([
    // Category-wise analytics
    Expense.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$category',
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 },
          avgAmount: { $avg: '$amount' },
        },
      },
      { $sort: { totalAmount: -1 } },
    ]),

    // User-wise analytics
    Expense.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$userId',
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 },
          avgAmount: { $avg: '$amount' },
        },
      },
      { $sort: { totalAmount: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user',
        },
      },
      { $unwind: '$user' },
      {
        $project: {
          _id: 1,
          totalAmount: 1,
          count: 1,
          avgAmount: 1,
          'user.name': 1,
          'user.email': 1,
        },
      },
    ]),

    // Time series data
    Expense.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: dateFormat,
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    // Location analytics (if location data exists)
    Expense.aggregate([
      { $match: { ...matchStage, 'location.city': { $exists: true, $ne: null } } },
      {
        $group: {
          _id: '$location.city',
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { totalAmount: -1 } },
      { $limit: 10 },
    ]),
  ]);

  res.json({
    success: true,
    data: {
      categoryAnalytics,
      userAnalytics,
      timeSeriesData,
      locationAnalytics,
    },
  });
});

/**
 * @desc    Bulk delete expenses
 * @route   DELETE /api/admin/expenses/bulk
 * @access  Private/Admin
 */
exports.bulkDeleteExpenses = asyncHandler(async (req, res) => {
  console.log('🗑️ Bulk delete request received');
  console.log('📦 Request body:', JSON.stringify(req.body, null, 2));
  console.log('👤 Requested by:', req.user?.email);
  
  const { expenseIds } = req.body;

  // Validate input
  if (!expenseIds) {
    console.error('❌ No expenseIds provided');
    throw new AppError('Please provide expense IDs to delete', 400);
  }

  if (!Array.isArray(expenseIds)) {
    console.error('❌ expenseIds is not an array:', typeof expenseIds);
    throw new AppError('Expense IDs must be an array', 400);
  }

  if (expenseIds.length === 0) {
    console.error('❌ expenseIds array is empty');
    throw new AppError('Please select at least one expense to delete', 400);
  }

  console.log(`🎯 Attempting to delete ${expenseIds.length} expenses`);
  console.log('📋 IDs:', expenseIds);

  try {
    // Delete expenses
    const result = await Expense.deleteMany({
      _id: { $in: expenseIds },
    });

    console.log(`✅ Delete operation completed`);
    console.log(`📊 Deleted count: ${result.deletedCount}`);
    console.log(`📊 Requested count: ${expenseIds.length}`);

    // Log the action
    logger.info(
      `Bulk delete: ${result.deletedCount} expenses deleted by admin ${req.user.email} (${req.user._id})`
    );

    // If no expenses were deleted, it might mean the IDs were invalid
    if (result.deletedCount === 0) {
      console.warn('⚠️ No expenses were deleted. IDs might be invalid.');
      return res.json({
        success: false,
        message: 'No expenses found with the provided IDs',
        data: { deletedCount: 0 },
      });
    }

    res.json({
      success: true,
      message: `${result.deletedCount} expense(s) deleted successfully`,
      data: { 
        deletedCount: result.deletedCount,
        requestedCount: expenseIds.length,
      },
    });
  } catch (error) {
    console.error('❌ Error during bulk delete:', error);
    throw new AppError(`Failed to delete expenses: ${error.message}`, 500);
  }
});
// ============================================================================
// EXPORTS
// ============================================================================

module.exports = {
  getDashboardStats: exports.getDashboardStats,
  getUsers: exports.getUsers,
  getUserById: exports.getUserById,
  createUser: exports.createUser,
  updateUser: exports.updateUser,
  deleteUser: exports.deleteUser,
  toggleUserStatus: exports.toggleUserStatus,
  promoteToAdmin: exports.promoteToAdmin,
  demoteToUser: exports.demoteToUser,
  getAllExpenses: exports.getAllExpenses,
  getExpenseAnalytics: exports.getExpenseAnalytics,
  bulkDeleteExpenses: exports.bulkDeleteExpenses,
};