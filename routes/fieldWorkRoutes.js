const express = require('express');
const router = express.Router();

// Import controller
const {
  createFieldWork,
  getFieldWorks,
  getFieldWorkById,
  updateFieldWork,
  deleteFieldWork,
  getMonthlyAnalytics,
  exportToExcel
} = require('../controllers/fieldWorkController');

// Import middleware
const { protect } = require('../middleware/auth');

/**
 * Field Work Routes
 * All routes require authentication
 */

// Apply authentication middleware to all routes
router.use(protect);

/**
 * @route   GET /api/fieldwork/analytics/monthly
 * @desc    Get monthly analytics
 * @access  Private
 */
router.get('/analytics/monthly', getMonthlyAnalytics);

/**
 * @route   GET /api/fieldwork/export/excel
 * @desc    Export field work reports to Excel
 * @access  Private
 */
router.get('/export/excel', exportToExcel);

/**
 * @route   POST /api/fieldwork
 * @desc    Create new field work report
 * @access  Private
 */
router.post('/', createFieldWork);

/**
 * @route   GET /api/fieldwork
 * @desc    Get all field work reports for user
 * @access  Private
 */
router.get('/', getFieldWorks);

/**
 * @route   GET /api/fieldwork/:id
 * @desc    Get single field work report
 * @access  Private
 */
router.get('/:id', getFieldWorkById);

/**
 * @route   PUT /api/fieldwork/:id
 * @desc    Update field work report
 * @access  Private
 */
router.put('/:id', updateFieldWork);

/**
 * @route   DELETE /api/fieldwork/:id
 * @desc    Delete field work report
 * @access  Private
 */
router.delete('/:id', deleteFieldWork);

module.exports = router;