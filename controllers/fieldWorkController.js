const FieldWork = require('../models/FieldWork');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const ExcelJS = require('exceljs');

/**
 * FieldWork Controller
 * Handles all field work report operations
 */

/**
 * @desc    Create new field work report
 * @route   POST /api/fieldwork
 * @access  Private
 */
const createFieldWork = asyncHandler(async (req, res, next) => {
  const {
    visitType,
    visitName,
    priority,
    reason,
    distance,
    duration,
    rating,
    visitDate,
    startTime,
    endTime,
    location,
    notes,
    expenseAmount
  } = req.body;

  // Create field work report
  const fieldWork = await FieldWork.create({
    userId: req.user._id,
    visitType,
    visitName,
    priority,
    reason,
    distance,
    duration,
    rating,
    visitDate,
    startTime,
    endTime,
    location,
    notes,
    expenseAmount,
    status: 'completed'
  });

  logger.info(`Field work report created: ${fieldWork._id} by ${req.user.email}`);

  res.status(201).json({
    success: true,
    message: 'Field work report created successfully',
    data: { fieldWork }
  });
});

/**
 * @desc    Get all field work reports for user
 * @route   GET /api/fieldwork
 * @access  Private
 */
const getFieldWorks = asyncHandler(async (req, res, next) => {
  const {
    page = 1,
    limit = 10,
    visitType,
    priority,
    status,
    startDate,
    endDate,
    sortBy = 'visitDate',
    sortOrder = 'desc'
  } = req.query;

  // Build query
  const query = { userId: req.user._id };

  if (visitType) query.visitType = visitType;
  if (priority) query.priority = priority;
  if (status) query.status = status;

  // Date range filter
  if (startDate || endDate) {
    query.visitDate = {};
    if (startDate) query.visitDate.$gte = new Date(startDate);
    if (endDate) query.visitDate.$lte = new Date(endDate);
  }

  // Pagination
  const skip = (parseInt(page) - 1) * parseInt(limit);
  const sort = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

  // Execute query
  const fieldWorks = await FieldWork.find(query)
    .sort(sort)
    .skip(skip)
    .limit(parseInt(limit))
    .lean();

  // Get total count
  const total = await FieldWork.countDocuments(query);

  res.status(200).json({
    success: true,
    data: {
      fieldWorks,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    }
  });
});

/**
 * @desc    Get single field work report
 * @route   GET /api/fieldwork/:id
 * @access  Private
 */
const getFieldWorkById = asyncHandler(async (req, res, next) => {
  const fieldWork = await FieldWork.findById(req.params.id);

  if (!fieldWork) {
    return next(new AppError('Field work report not found', 404));
  }

  // Check ownership
  if (fieldWork.userId.toString() !== req.user._id.toString()) {
    return next(new AppError('Not authorized to access this report', 403));
  }

  res.status(200).json({
    success: true,
    data: { fieldWork }
  });
});

/**
 * @desc    Update field work report
 * @route   PUT /api/fieldwork/:id
 * @access  Private
 */
const updateFieldWork = asyncHandler(async (req, res, next) => {
  let fieldWork = await FieldWork.findById(req.params.id);

  if (!fieldWork) {
    return next(new AppError('Field work report not found', 404));
  }

  // Check ownership
  if (fieldWork.userId.toString() !== req.user._id.toString()) {
    return next(new AppError('Not authorized to update this report', 403));
  }

  // Update fields
  fieldWork = await FieldWork.findByIdAndUpdate(
    req.params.id,
    req.body,
    { new: true, runValidators: true }
  );

  logger.info(`Field work report updated: ${fieldWork._id}`);

  res.status(200).json({
    success: true,
    message: 'Field work report updated successfully',
    data: { fieldWork }
  });
});

/**
 * @desc    Delete field work report
 * @route   DELETE /api/fieldwork/:id
 * @access  Private
 */
const deleteFieldWork = asyncHandler(async (req, res, next) => {
  const fieldWork = await FieldWork.findById(req.params.id);

  if (!fieldWork) {
    return next(new AppError('Field work report not found', 404));
  }

  // Check ownership
  if (fieldWork.userId.toString() !== req.user._id.toString()) {
    return next(new AppError('Not authorized to delete this report', 403));
  }

  await fieldWork.deleteOne();

  logger.info(`Field work report deleted: ${req.params.id}`);

  res.status(200).json({
    success: true,
    message: 'Field work report deleted successfully'
  });
});

/**
 * @desc    Get monthly analytics
 * @route   GET /api/fieldwork/analytics/monthly
 * @access  Private
 */
const getMonthlyAnalytics = asyncHandler(async (req, res, next) => {
  const { year, month } = req.query;
  
  const currentDate = new Date();
  const targetYear = year ? parseInt(year) : currentDate.getFullYear();
  const targetMonth = month ? parseInt(month) : currentDate.getMonth() + 1;

  const startDate = new Date(targetYear, targetMonth - 1, 1);
  const endDate = new Date(targetYear, targetMonth, 0, 23, 59, 59);

  // Get all field works for the month
  const fieldWorks = await FieldWork.find({
    userId: req.user._id,
    visitDate: { $gte: startDate, $lte: endDate }
  });

  // Calculate statistics
  const stats = {
    totalVisits: fieldWorks.length,
    totalDistance: fieldWorks.reduce((sum, fw) => sum + fw.distance, 0),
    averageRating: fieldWorks.length > 0 
      ? (fieldWorks.reduce((sum, fw) => sum + fw.rating, 0) / fieldWorks.length).toFixed(2)
      : 0,
    totalExpenses: fieldWorks.reduce((sum, fw) => sum + (fw.expenseAmount || 0), 0),
    
    // Visit type breakdown
    visitTypeBreakdown: fieldWorks.reduce((acc, fw) => {
      acc[fw.visitType] = (acc[fw.visitType] || 0) + 1;
      return acc;
    }, {}),
    
    // Priority breakdown
    priorityBreakdown: fieldWorks.reduce((acc, fw) => {
      acc[fw.priority] = (acc[fw.priority] || 0) + 1;
      return acc;
    }, {}),
    
    // Rating distribution
    ratingDistribution: fieldWorks.reduce((acc, fw) => {
      const rating = fw.rating.toString();
      acc[rating] = (acc[rating] || 0) + 1;
      return acc;
    }, {}),
    
    // Daily breakdown
    dailyBreakdown: fieldWorks.reduce((acc, fw) => {
      const date = new Date(fw.visitDate).toISOString().split('T')[0];
      if (!acc[date]) {
        acc[date] = { visits: 0, distance: 0 };
      }
      acc[date].visits += 1;
      acc[date].distance += fw.distance;
      return acc;
    }, {})
  };

  res.status(200).json({
    success: true,
    data: {
      month: targetMonth,
      year: targetYear,
      stats
    }
  });
});

/**
 * @desc    Export field work reports to Excel
 * @route   GET /api/fieldwork/export/excel
 * @access  Private
 */
const exportToExcel = asyncHandler(async (req, res, next) => {
  const { startDate, endDate, month, year } = req.query;

  // Build query
  const query = { userId: req.user._id };

  if (month && year) {
    const start = new Date(parseInt(year), parseInt(month) - 1, 1);
    const end = new Date(parseInt(year), parseInt(month), 0, 23, 59, 59);
    query.visitDate = { $gte: start, $lte: end };
  } else if (startDate || endDate) {
    query.visitDate = {};
    if (startDate) query.visitDate.$gte = new Date(startDate);
    if (endDate) query.visitDate.$lte = new Date(endDate);
  }

  // Get field works
  const fieldWorks = await FieldWork.find(query)
    .sort({ visitDate: -1 })
    .lean();

  // Create workbook
  const workbook = new ExcelJS.Workbook();
  
  // Sheet 1: Field Work Reports
  const worksheet = workbook.addWorksheet('Field Work Reports');

  // Define columns
  worksheet.columns = [
    { header: 'Date', key: 'visitDate', width: 15 },
    { header: 'Visit Type', key: 'visitType', width: 15 },
    { header: 'Visit Name', key: 'visitName', width: 25 },
    { header: 'Priority', key: 'priority', width: 12 },
    { header: 'Distance (km)', key: 'distance', width: 15 },
    { header: 'Duration (hrs)', key: 'duration', width: 15 },
    { header: 'Rating', key: 'rating', width: 10 },
    { header: 'Reason', key: 'reason', width: 35 },
    { header: 'Start Time', key: 'startTime', width: 12 },
    { header: 'End Time', key: 'endTime', width: 12 },
    { header: 'City', key: 'city', width: 20 },
    { header: 'Expense (₹)', key: 'expenseAmount', width: 15 },
    { header: 'Notes', key: 'notes', width: 35 },
  ];

  // Style header row
  worksheet.getRow(1).font = { bold: true, size: 12 };
  worksheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF4472C4' }
  };
  worksheet.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };

  // Add data
  fieldWorks.forEach(fw => {
    worksheet.addRow({
      visitDate: new Date(fw.visitDate).toLocaleDateString('en-IN'),
      visitType: fw.visitType.toUpperCase(),
      visitName: fw.visitName,
      priority: fw.priority.toUpperCase(),
      distance: fw.distance,
      duration: fw.duration || 0,
      rating: fw.rating,
      reason: fw.reason,
      startTime: fw.startTime || '-',
      endTime: fw.endTime || '-',
      city: fw.location?.city || '-',
      expenseAmount: fw.expenseAmount || 0,
      notes: fw.notes || '-'
    });
  });

  // Sheet 2: Summary Statistics
  const summarySheet = workbook.addWorksheet('Summary');
  
  const totalVisits = fieldWorks.length;
  const totalDistance = fieldWorks.reduce((sum, fw) => sum + fw.distance, 0);
  const avgRating = totalVisits > 0 
    ? (fieldWorks.reduce((sum, fw) => sum + fw.rating, 0) / totalVisits).toFixed(2)
    : 0;
  const totalExpenses = fieldWorks.reduce((sum, fw) => sum + (fw.expenseAmount || 0), 0);

  summarySheet.addRow(['Field Work Summary Report']);
  summarySheet.addRow([]);
  summarySheet.addRow(['Metric', 'Value']);
  summarySheet.addRow(['Total Visits', totalVisits]);
  summarySheet.addRow(['Total Distance (km)', totalDistance]);
  summarySheet.addRow(['Average Rating', avgRating]);
  summarySheet.addRow(['Total Expenses (₹)', totalExpenses]);
  summarySheet.addRow([]);
  summarySheet.addRow(['Visit Type Breakdown']);
  
  const visitTypes = fieldWorks.reduce((acc, fw) => {
    acc[fw.visitType] = (acc[fw.visitType] || 0) + 1;
    return acc;
  }, {});
  
  Object.entries(visitTypes).forEach(([type, count]) => {
    summarySheet.addRow([type.toUpperCase(), count]);
  });

  // Style summary sheet
  summarySheet.getCell('A1').font = { bold: true, size: 16 };
  summarySheet.getCell('A3').font = { bold: true };
  summarySheet.getCell('B3').font = { bold: true };

  // Generate Excel file
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename=fieldwork-report-${Date.now()}.xlsx`
  );

  await workbook.xlsx.write(res);
  res.end();
});
// ============================================================================
// ADMIN METHODS - Add these to the end of your fieldWorkController.js file
// ============================================================================

/**
 * @desc    Get all field works for admin (all users)
 * @route   GET /api/admin/fieldwork
 * @access  Private/Admin
 */
const getAllFieldWorksAdmin = asyncHandler(async (req, res, next) => {
  try {
    const { year, month, user, page = 1, limit = 50 } = req.query;

    // Build query
    let query = {};

    // Filter by date if provided
    if (year && month) {
      const y = parseInt(year);
      const m = parseInt(month);
      const startDate = new Date(y, m - 1, 1);
      const endDate = new Date(y, m, 0, 23, 59, 59);
      query.visitDate = { $gte: startDate, $lte: endDate };
    }

    // Filter by user if provided
    if (user) {
      query.userId = user;
    }

    // Execute query with pagination
    const fieldWorks = await FieldWork.find(query)
      .populate('userId', 'name email')
      .sort({ visitDate: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .lean();

    // Transform userId to user for frontend compatibility
    const transformedFieldWorks = fieldWorks.map(fw => ({
      ...fw,
      user: fw.userId || { name: 'Deleted User', email: 'N/A' },
      userId: fw.userId?._id || null
    }));


    const count = await FieldWork.countDocuments(query);

    res.status(200).json({
      success: true,
      data: {
        fieldWorks: transformedFieldWorks,
        totalPages: Math.ceil(count / limit),
        currentPage: page,
        total: count,
      },
    });
  } catch (error) {
    logger.error('Error in getAllFieldWorksAdmin:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * @desc    Get field work analytics for admin
 * @route   GET /api/admin/fieldwork/analytics
 * @access  Private/Admin
 */
const getFieldWorkAnalyticsAdmin = asyncHandler(async (req, res, next) => {
  try {
    const { year, month } = req.query;

    let query = {};
    if (year && month) {
      const startDate = new Date(year, month - 1, 1);
      const endDate = new Date(year, month, 0, 23, 59, 59);
      query.visitDate = { $gte: startDate, $lte: endDate };
    }

    const fieldWorks = await FieldWork.find(query)
      .populate('userId', 'name email')
      .lean();

    // Calculate analytics
    const stats = {
      totalVisits: fieldWorks.length,
      totalDistance: fieldWorks.reduce((sum, fw) => sum + fw.distance, 0),
      averageRating: fieldWorks.length > 0
        ? (fieldWorks.reduce((sum, fw) => sum + fw.rating, 0) / fieldWorks.length).toFixed(1)
        : 0,
      
      // Visit type breakdown
      visitTypeBreakdown: fieldWorks.reduce((acc, fw) => {
        acc[fw.visitType] = (acc[fw.visitType] || 0) + 1;
        return acc;
      }, {}),
      
      // Priority breakdown
      priorityBreakdown: fieldWorks.reduce((acc, fw) => {
        acc[fw.priority] = (acc[fw.priority] || 0) + 1;
        return acc;
      }, {}),
      
      // User stats
      userStats: Object.values(
        fieldWorks.reduce((acc, fw) => {
          const userId = fw.userId._id.toString();
          if (!acc[userId]) {
            acc[userId] = {
              user: fw.userId,
              totalVisits: 0,
              totalDistance: 0,
              ratings: [],
            };
          }
          acc[userId].totalVisits++;
          acc[userId].totalDistance += fw.distance;
          acc[userId].ratings.push(fw.rating);
          return acc;
        }, {})
      ).map(stat => ({
        ...stat,
        avgRating: (stat.ratings.reduce((a, b) => a + b, 0) / stat.ratings.length).toFixed(1),
      })),
    };

    res.status(200).json({
      success: true,
      data: { stats },
    });
  } catch (error) {
    logger.error('Error in getFieldWorkAnalyticsAdmin:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * @desc    Export field works to Excel (Admin)
 * @route   GET /api/admin/fieldwork/export/excel
 * @access  Private/Admin
 */
const exportFieldWorksAdmin = asyncHandler(async (req, res, next) => {
  try {
    const { year, month } = req.query;

    let query = {};
    if (year && month) {
      const startDate = new Date(year, month - 1, 1);
      const endDate = new Date(year, month, 0, 23, 59, 59);
      query.visitDate = { $gte: startDate, $lte: endDate };
    }

    const fieldWorks = await FieldWork.find(query)
      .populate('userId', 'name email')
      .sort({ visitDate: -1 })
      .lean();

    // Create Excel workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Field Work Reports');

    // Add headers
    worksheet.columns = [
      { header: 'Employee Name', key: 'userName', width: 20 },
      { header: 'Employee Email', key: 'userEmail', width: 25 },
      { header: 'Date', key: 'visitDate', width: 15 },
      { header: 'Visit Name', key: 'visitName', width: 25 },
      { header: 'Visit Type', key: 'visitType', width: 15 },
      { header: 'Priority', key: 'priority', width: 12 },
      { header: 'Reason', key: 'reason', width: 40 },
      { header: 'Distance (km)', key: 'distance', width: 15 },
      { header: 'Duration (hrs)', key: 'duration', width: 15 },
      { header: 'Rating', key: 'rating', width: 10 },
      { header: 'Expense (₹)', key: 'expenseAmount', width: 15 },
      { header: 'Start Time', key: 'startTime', width: 12 },
      { header: 'End Time', key: 'endTime', width: 12 },
      { header: 'Notes', key: 'notes', width: 40 },
    ];

    // Add data
    fieldWorks.forEach(fw => {
      worksheet.addRow({
        userName: fw.userId.name,
        userEmail: fw.userId.email,
        visitDate: new Date(fw.visitDate).toLocaleDateString('en-IN'),
        visitName: fw.visitName,
        visitType: fw.visitType,
        priority: fw.priority,
        reason: fw.reason,
        distance: fw.distance,
        duration: fw.duration || 0,
        rating: fw.rating,
        expenseAmount: fw.expenseAmount || 0,
        startTime: fw.startTime || '',
        endTime: fw.endTime || '',
        notes: fw.notes || '',
      });
    });

    // Style header row
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF4F46E5' },
    };
    worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

    // Generate Excel file
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=fieldwork-admin-${year}-${month}.xlsx`
    );

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    logger.error('Error in exportFieldWorksAdmin:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * @desc    Delete field work (Admin)
 * @route   DELETE /api/admin/fieldwork/:id
 * @access  Private/Admin
 */
const deleteFieldWorkAdmin = asyncHandler(async (req, res, next) => {
  try {
    const fieldWork = await FieldWork.findById(req.params.id);

    if (!fieldWork) {
      return res.status(404).json({
        success: false,
        error: 'Field work not found',
      });
    }

    await fieldWork.deleteOne();

    logger.info(`Field work deleted by admin: ${req.params.id}`);

    res.status(200).json({
      success: true,
      message: 'Field work deleted successfully',
    });
  } catch (error) {
    logger.error('Error in deleteFieldWorkAdmin:', error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

// ============================================================================
// UPDATE MODULE EXPORTS - Replace your existing module.exports with this:
// ============================================================================

module.exports = {
  // Existing exports
  createFieldWork,
  getFieldWorks,
  getFieldWorkById,
  updateFieldWork,
  deleteFieldWork,
  getMonthlyAnalytics,
  exportToExcel,
  
  // Admin exports
  getAllFieldWorksAdmin,
  getFieldWorkAnalyticsAdmin,
  exportFieldWorksAdmin,
  deleteFieldWorkAdmin,
};
