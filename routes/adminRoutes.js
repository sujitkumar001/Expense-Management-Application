const express = require('express');
const router = express.Router();

// Admin Controllers
const {
  getDashboardStats,
  getUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
  toggleUserStatus,
  promoteToAdmin,
  demoteToUser,
  getAllExpenses,
  getExpenseAnalytics,
  bulkDeleteExpenses,
} = require('../controllers/adminController');

// Field Work Controllers
const {
  getAllFieldWorksAdmin,
  getFieldWorkAnalyticsAdmin,
  exportFieldWorksAdmin,
  deleteFieldWorkAdmin,
} = require('../controllers/fieldWorkController');

// Middleware
const { protect } = require('../middleware/auth');
const { isAdmin } = require('../middleware/adminAuth');

// Apply authentication and admin check to all routes
router.use(protect);
router.use(isAdmin);

// ============================================================================
// DASHBOARD ROUTES
// ============================================================================

/**
 * @route   GET /api/admin/dashboard/stats
 * @desc    Get dashboard statistics
 * @access  Private/Admin
 */
router.get('/dashboard/stats', getDashboardStats);

// ============================================================================
// USER MANAGEMENT ROUTES
// ============================================================================

/**
 * @route   GET /api/admin/users
 * @desc    Get all users with filtering and pagination
 * @access  Private/Admin
 */
router.get('/users', getUsers);

/**
 * @route   POST /api/admin/users
 * @desc    Create new user
 * @access  Private/Admin
 */
router.post('/users', createUser);

/**
 * @route   GET /api/admin/users/:id
 * @desc    Get single user by ID with stats
 * @access  Private/Admin
 */
router.get('/users/:id', getUserById);

/**
 * @route   PUT /api/admin/users/:id
 * @desc    Update user details
 * @access  Private/Admin
 */
router.put('/users/:id', updateUser);

/**
 * @route   DELETE /api/admin/users/:id
 * @desc    Delete user
 * @access  Private/Admin
 */
router.delete('/users/:id', deleteUser);

/**
 * @route   PATCH /api/admin/users/:id/toggle-status
 * @desc    Toggle user active/inactive status
 * @access  Private/Admin
 */
router.patch('/users/:id/toggle-status', toggleUserStatus);

/**
 * @route   PATCH /api/admin/users/:id/promote
 * @desc    Promote user to admin role
 * @access  Private/Admin
 */
router.patch('/users/:id/promote', promoteToAdmin);

/**
 * @route   PATCH /api/admin/users/:id/demote
 * @desc    Demote admin to user role
 * @access  Private/Admin
 */
router.patch('/users/:id/demote', demoteToUser);

// ============================================================================
// EXPENSE MANAGEMENT ROUTES
// ============================================================================

/**
 * @route   GET /api/admin/expenses
 * @desc    Get all expenses with advanced filtering
 * @access  Private/Admin
 */
router.get('/expenses', getAllExpenses);

/**
 * @route   GET /api/admin/expenses/analytics
 * @desc    Get expense analytics and insights
 * @access  Private/Admin
 */
router.get('/expenses/analytics', getExpenseAnalytics);

/**
 * @route   DELETE /api/admin/expenses/bulk
 * @desc    Bulk delete expenses
 * @access  Private/Admin
 */
router.delete('/expenses/bulk', bulkDeleteExpenses);

// ============================================================================
// FIELD WORK MANAGEMENT ROUTES
// ============================================================================

/**
 * @route   GET /api/admin/fieldwork
 * @desc    Get all field work reports (all users)
 * @access  Private/Admin
 */
router.get('/fieldwork', getAllFieldWorksAdmin);

/**
 * @route   GET /api/admin/fieldwork/analytics
 * @desc    Get field work analytics
 * @access  Private/Admin
 */
router.get('/fieldwork/analytics', getFieldWorkAnalyticsAdmin);

/**
 * @route   GET /api/admin/fieldwork/export/excel
 * @desc    Export field works to Excel
 * @access  Private/Admin
 */
router.get('/fieldwork/export/excel', exportFieldWorksAdmin);

/**
 * @route   DELETE /api/admin/fieldwork/:id 
 * @desc    Delete field work report
 * @access  Private/Admin
 */
router.delete('/fieldwork/:id', deleteFieldWorkAdmin);

module.exports = router;