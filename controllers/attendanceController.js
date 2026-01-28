const Attendance = require('../models/Attendance');
const User = require('../models/User');
const { asyncHandler } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const axios = require('axios');

const calculateDistanceKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371; // Earth radius in KM
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) *
    Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};


/**
 * Reverse geocode coordinates to address
 */
const reverseGeocode = async (latitude, longitude) => {
  try {
    const response = await axios.get(
      `https://nominatim.openstreetmap.org/reverse`,
      {
        params: {
          format: 'json',
          lat: latitude,
          lon: longitude,
          zoom: 18,
          addressdetails: 1
        },
        headers: {
          'User-Agent': 'ExpenseManagementSystem/1.0'
        }
      }
    );

    const data = response.data;
    
    if (data && data.address) {
      return {
        area: data.address.suburb || data.address.neighbourhood || data.address.quarter || null,
        city: data.address.city || data.address.town || data.address.village || 'Unknown',
        state: data.address.state || data.address.province || '',
        country: data.address.country || '',
        address: data.display_name || 'Address not found'
      };
    }
    
    return null;
  } catch (error) {
    logger.error('Reverse geocoding error:', error.message);
    return null;
  }
};

/**
 * @desc    Get current attendance status
 * @route   GET /api/attendance/status
 * @access  Private
 */
const getAttendanceStatus = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  // Find active session (not clocked out)
  const activeSession = await Attendance.findOne({
    userId,
    status: 'working',
    clockOutTime: null
  }).sort({ clockInTime: -1 });

  if (activeSession) {
    res.status(200).json({
      success: true,
      data: {
        isClockedIn: true,
        currentSession: {
          id: activeSession._id,
          clockInTime: activeSession.clockInTime,
          clockInLocation: activeSession.clockInLocation,
          locationUpdates: activeSession.locationUpdates,
          status: activeSession.status
        }
      }
    });
  } else {
    res.status(200).json({
      success: true,
      data: {
        isClockedIn: false,
        currentSession: null
      }
    });
  }
});

/**
 * @desc    Clock in
 * @route   POST /api/attendance/clock-in
 * @access  Private
 */
const clockIn = asyncHandler(async (req, res) => {
  const { latitude, longitude } = req.body;
  const userId = req.user._id;

  if (!latitude || !longitude) {
    return res.status(400).json({
      success: false,
      message: 'Location coordinates are required'
    });
  }

  // Check if already clocked in
  const existingSession = await Attendance.findOne({
    userId,
    status: 'working',
    clockOutTime: null
  });

  if (existingSession) {
    return res.status(400).json({
      success: false,
      message: 'Already clocked in'
    });
  }

  // Get address from coordinates
  const locationData = await reverseGeocode(latitude, longitude);

  // Create attendance record
  const attendance = await Attendance.create({
    userId,
    clockInTime: new Date(),
    status: 'working',
    clockInLocation: {
      latitude,
      longitude,
      address: locationData?.address || 'Address not found',
      area: locationData?.area || null,
      city: locationData?.city || 'Unknown',
      state: locationData?.state || '',
      country: locationData?.country || '',
      timestamp: new Date()
    },
    locationUpdates: [{
      latitude,
      longitude,
      address: locationData?.address || 'Address not found',
      area: locationData?.area || null,
      city: locationData?.city || 'Unknown',
      state: locationData?.state || '',
      country: locationData?.country || '',
      timestamp: new Date()
    }]
  });

  logger.info(`User ${userId} clocked in at ${locationData?.city || 'Unknown'}`);

  res.status(201).json({
    success: true,
    message: 'Clocked in successfully',
    data: {
      session: {
        id: attendance._id,
        clockInTime: attendance.clockInTime,
        status: attendance.status
      },
      location: attendance.clockInLocation
    }
  });
});

/**
 * @desc    Clock out
 * @route   POST /api/attendance/clock-out
 * @access  Private
 */
const clockOut = asyncHandler(async (req, res) => {
  const { latitude, longitude } = req.body;
  const userId = req.user._id;

  if (!latitude || !longitude) {
    return res.status(400).json({
      success: false,
      message: 'Location coordinates are required'
    });
  }

  // Find active session
  const activeSession = await Attendance.findOne({
    userId,
    status: 'working',
    clockOutTime: null
  }).sort({ clockInTime: -1 });

  if (!activeSession) {
    return res.status(400).json({
      success: false,
      message: 'No active clock-in session found'
    });
  }

  // Get address from coordinates
  const locationData = await reverseGeocode(latitude, longitude);

  // Update attendance record
  activeSession.clockOutTime = new Date();
  activeSession.status = 'completed';
  activeSession.clockOutLocation = {
    latitude,
    longitude,
    address: locationData?.address || 'Address not found',
    area: locationData?.area || null,
    city: locationData?.city || 'Unknown',
    state: locationData?.state || '',
    country: locationData?.country || '',
    timestamp: new Date()
  };

  // Calculate hours worked
  const diff = activeSession.clockOutTime - activeSession.clockInTime;
  activeSession.hoursWorked = (diff / (1000 * 60 * 60)).toFixed(2);

  await activeSession.save();

  logger.info(`User ${userId} clocked out. Hours worked: ${activeSession.hoursWorked}`);

  res.status(200).json({
    success: true,
    message: `Clocked out successfully. You worked ${activeSession.hoursWorked} hours.`,
    data: {
      session: {
        id: activeSession._id,
        clockInTime: activeSession.clockInTime,
        clockOutTime: activeSession.clockOutTime,
        hoursWorked: activeSession.hoursWorked,
        status: activeSession.status
      }
    }
  });
});

/**
 * @desc    Update location (for tracking)
 * @route   POST /api/attendance/update-location
 * @access  Private
 */
const updateLocation = asyncHandler(async (req, res) => {
  const { latitude, longitude } = req.body;
  const userId = req.user._id;

  if (!latitude || !longitude) {
    return res.status(400).json({
      success: false,
      message: 'Location coordinates are required'
    });
  }

  // Find active session
  const activeSession = await Attendance.findOne({
    userId,
    status: 'working',
    clockOutTime: null
  }).sort({ clockInTime: -1 });

  if (!activeSession) {
    return res.status(400).json({
      success: false,
      message: 'No active session found'
    });
  }

  // Get the last location point
  const lastPoint = activeSession.locationUpdates.length > 0 
    ? activeSession.locationUpdates[activeSession.locationUpdates.length - 1]
    : activeSession.clockInLocation;

  // Calculate distance from last point
  let distanceIncrement = 0;
  if (lastPoint && lastPoint.latitude && lastPoint.longitude) {
    distanceIncrement = calculateDistanceKm(
      lastPoint.latitude,
      lastPoint.longitude,
      latitude,
      longitude
    );
  }

  // Update total distance
  activeSession.totalDistanceKm = (activeSession.totalDistanceKm || 0) + distanceIncrement;

  // Get address (optional - can skip for performance)
  const locationData = await reverseGeocode(latitude, longitude);

  // Add location update
  activeSession.locationUpdates.push({
    latitude,
    longitude,
    address: locationData?.address || 'Address not found',
    area: locationData?.area || null,
    city: locationData?.city || 'Unknown',
    state: locationData?.state || '',
    country: locationData?.country || '',
    timestamp: new Date()
  });

  await activeSession.save();

  logger.info(`User ${userId} location updated. Distance added: ${distanceIncrement.toFixed(3)} km`);

  res.status(200).json({
    success: true,
    message: 'Location updated',
    data: {
      location: {
        latitude,
        longitude,
        address: locationData?.address || 'Address not found',
        area: locationData?.area || null,
        city: locationData?.city || 'Unknown',
        state: locationData?.state || '',
        country: locationData?.country || '',
        timestamp: new Date()
      },
      distanceAdded: distanceIncrement.toFixed(3),
      totalDistance: activeSession.totalDistanceKm.toFixed(2)
    }
  });
});

/**
 * @desc    Get all active employees (Admin)
 * @route   GET /api/attendance/live
 * @access  Private/Admin
 */
const getLiveTracking = asyncHandler(async (req, res) => {
  try {
    const activeSessions = await Attendance.find({
      status: 'working',
      clockOutTime: null
    })
      .populate('userId', 'name email')
      .sort({ clockInTime: -1 });

    const totalUsers = await User.countDocuments({ role: 'user' });

    res.status(200).json({
      success: true,
      data: {
        activeSessions: activeSessions.map(session => ({
          _id: session._id,
          userId: {
            name: session.userId?.name || 'Unknown',
            email: session.userId?.email || ''
          },
          clockInTime: session.clockInTime,
          clockInLocation: session.clockInLocation,
          locationUpdates: session.locationUpdates,
          totalDistanceKm: session.totalDistanceKm || 0, // ADDED
          status: session.status
        })),
        stats: {
          total: totalUsers,
          working: activeSessions.length,
          notClockedIn: totalUsers - activeSessions.length
        }
      }
    });
  } catch (error) {
    console.error('Live tracking error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * @desc    Get today's attendance summary
 * @route   GET /api/attendance/today
 * @access  Private
 */
const getTodaySummary = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const todaySessions = await Attendance.find({
    userId,
    clockInTime: { $gte: startOfDay }
  }).sort({ clockInTime: -1 });

  const totalHours = todaySessions.reduce((sum, session) => {
    return sum + (parseFloat(session.hoursWorked) || 0);
  }, 0);

  res.status(200).json({
    success: true,
    data: {
      sessions: todaySessions,
      totalHours: totalHours.toFixed(2),
      sessionCount: todaySessions.length
    }
  });
});


/**
 * @desc    Get employee route for a specific date
 * @route   GET /api/attendance/route/:userId/:date
 * @access  Private/Admin
 */
const getEmployeeRoute = asyncHandler(async (req, res) => {
  const { userId, date } = req.params;

  // Parse date
  const targetDate = new Date(date);
  const startOfDay = new Date(targetDate);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(targetDate);
  endOfDay.setHours(23, 59, 59, 999);

  // Find session for that day
  const session = await Attendance.findOne({
    userId,
    clockInTime: { $gte: startOfDay, $lte: endOfDay }
  }).populate('userId', 'name email');

  if (!session) {
    return res.status(404).json({
      success: false,
      message: 'No attendance data found for this date'
    });
  }

  res.status(200).json({
    success: true,
    data: {
      employee: {
        id: session.userId._id,
        name: session.userId.name,
        email: session.userId.email
      },
      clockIn: session.clockInLocation,
      clockOut: session.clockOutLocation,
      route: session.locationUpdates,
      totalDistanceKm: session.totalDistanceKm || 0,
      hoursWorked: session.hoursWorked || 0,
      status: session.status,
      clockInTime: session.clockInTime,
      clockOutTime: session.clockOutTime
    }
  });
});

module.exports = {
  getAttendanceStatus,
  clockIn,
  clockOut,
  updateLocation,
  getLiveTracking,
  getTodaySummary,
  getEmployeeRoute
};