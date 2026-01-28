const express = require('express');
const router = express.Router();

const {
  getAttendanceStatus,
  clockIn,
  clockOut,
  updateLocation,
  getLiveTracking,
  getTodaySummary,
  getEmployeeRoute  // ADDED
} = require('../controllers/attendanceController');

// Use same middleware style as admin routes
const { protect } = require('../middleware/auth');
const { isAdmin } = require('../middleware/adminAuth');

// ================= USER ROUTES =================
router.get('/status', protect, getAttendanceStatus);
router.post('/clock-in', protect, clockIn);
router.post('/clock-out', protect, clockOut);
router.post('/update-location', protect, updateLocation);
router.get('/today', protect, getTodaySummary);

// ================= ADMIN ROUTES =================
router.get('/live', protect, isAdmin, getLiveTracking);
router.get('/route/:userId/:date', protect, isAdmin, getEmployeeRoute); // ADDED

module.exports = router;