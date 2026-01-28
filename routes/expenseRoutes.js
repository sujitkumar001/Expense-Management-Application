const express = require('express');
const router = express.Router();
const {
  createExpense,
  getExpenses,
  getExpense,
  updateExpense,
  deleteExpense,
  getExpenseStats,
  getAnalytics,
} = require('../controllers/expenseController');
const { protect } = require('../middleware/auth');
const { upload, handleMulterError } = require('../middleware/upload');

// Analytics route (must come before /:id route to avoid conflicts)
router.get('/analytics', protect, getAnalytics);

// Statistics route (must come before /:id route to avoid conflicts)
router.get('/stats/summary', protect, getExpenseStats);

// Expense CRUD routes
router
  .route('/')
  .get(protect, getExpenses)
  .post(protect, upload.single('receipt'), handleMulterError, createExpense);

router
  .route('/:id')
  .get(protect, getExpense)
  .put(protect, upload.single('receipt'), handleMulterError, updateExpense)
  .delete(protect, deleteExpense);

module.exports = router;