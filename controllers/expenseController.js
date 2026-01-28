const Expense = require('../models/Expense');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const path = require('path');
const fs = require('fs');

/**
 * Get location details from coordinates using reverse geocoding
 */
const getLocationDetails = async (latitude, longitude) => {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&addressdetails=1`,
      {
        headers: {
          'User-Agent': 'ExpenseManagementSystem/1.0'
        }
      }
    );
    
    if (!response.ok) {
      throw new Error('Geocoding API request failed');
    }

    const data = await response.json();
    
    return {
      area: data.address?.suburb || 
            data.address?.neighbourhood || 
            data.address?.quarter || 
            data.address?.hamlet || 
            null,
      city: data.address?.city || 
            data.address?.town || 
            data.address?.village || 
            data.address?.municipality || 
            null,
      state: data.address?.state || 
             data.address?.province || 
             null,
      country: data.address?.country || null,
      fullAddress: data.display_name || null,
    };
  } catch (error) {
    logger.error('Reverse geocoding error:', error);
    return {
      area: null,
      city: null,
      state: null,
      country: null,
      fullAddress: null,
    };
  }
};

/**
 * @desc    Create new expense
 * @route   POST /api/expenses
 * @access  Private
 */
exports.createExpense = asyncHandler(async (req, res) => {
  const { amount, category, date, description, notes, paymentMethod, tags } = req.body;

  // Validate required fields
  if (!amount || !category) {
    throw new AppError('Amount and category are required', 400);
  }

  // Create expense data
  const expenseData = {
    userId: req.user._id,
    amount: parseFloat(amount),
    category: category.toLowerCase(),
    date: date || new Date(),
    description: description || 'No description',
    notes,
    paymentMethod: paymentMethod ? paymentMethod.toLowerCase() : 'cash',
    tags: tags ? (Array.isArray(tags) ? tags : tags.split(',').map(tag => tag.trim())) : [],
    createdVia: 'web',
  };

  // Add location if provided
  if (req.body.location) {
    try {
      const location = typeof req.body.location === 'string' 
        ? JSON.parse(req.body.location) 
        : req.body.location;

      if (location && location.latitude && location.longitude) {
        const lat = parseFloat(location.latitude);
        const lon = parseFloat(location.longitude);

        // Get detailed location information from coordinates
        const geoData = await getLocationDetails(lat, lon);

        // Match the Expense model structure with enhanced location data
        expenseData.location = {
          latitude: lat,
          longitude: lon,
          address: geoData.fullAddress || location.address || 'Location captured',
          area: geoData.area,
          city: geoData.city,
          state: geoData.state,
          country: geoData.country,
        };

        logger.info(`Location captured: ${geoData.area || 'Unknown area'}, ${geoData.city || 'Unknown city'} (${lat}, ${lon})`);
      }
    } catch (error) {
      logger.error('Location parsing error:', error);
      // Don't fail the request if location parsing fails
    }
  }

  // Handle file upload if present
  if (req.file) {
    const fileUrl = `/uploads/${req.file.filename}`;
    expenseData.receiptImage = {
      url: fileUrl,
      publicId: req.file.filename,
      uploadedAt: new Date(),
    };
  }

  // Create expense
  const expense = await Expense.create(expenseData);

  // Populate user data
  await expense.populate('userId', 'name email');

  logger.info(`Expense created: ${expense._id} by user ${req.user._id}`);

  res.status(201).json({
    success: true,
    message: 'Expense created successfully',
    data: { expense },
  });
});

/**
 * @desc    Get all expenses for logged-in user
 * @route   GET /api/expenses
 * @access  Private
 */
exports.getExpenses = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 10,
    category,
    startDate,
    endDate,
    search,
    sortBy = 'date',
    sortOrder = 'desc',
  } = req.query;

  // Build filter
 const filter = { 
    userId: req.user._id,
    isDeleted: false  // ✅ ADD THIS LINE
  };

  if (category) {
    filter.category = category.toLowerCase();
  }

  if (startDate || endDate) {
    filter.date = {};
    if (startDate) filter.date.$gte = new Date(startDate);
    if (endDate) filter.date.$lte = new Date(endDate);
  }

  if (search) {
    filter.$or = [
      { description: { $regex: search, $options: 'i' } },
      { notes: { $regex: search, $options: 'i' } },
      { tags: { $in: [new RegExp(search, 'i')] } },
    ];
  }

  // Calculate pagination
  const skip = (page - 1) * limit;
  const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

  // Get expenses
  const expenses = await Expense.find(filter)
    .sort(sort)
    .skip(skip)
    .limit(parseInt(limit))
    .populate('userId', 'name email');

  // Get total count
  const total = await Expense.countDocuments(filter);

  res.json({
    success: true,
    data: {
      expenses,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / limit),
        limit: parseInt(limit),
      },
    },
  });
});

/**
 * @desc    Get single expense
 * @route   GET /api/expenses/:id
 * @access  Private
 */
exports.getExpense = asyncHandler(async (req, res) => {
  const expense = await Expense.findById(req.params.id).populate('userId', 'name email');

  if (!expense) {
    throw new AppError('Expense not found', 404);
  }

  // Check ownership
  if (expense.userId._id.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    throw new AppError('Not authorized to access this expense', 403);
  }

  res.json({
    success: true,
    data: { expense },
  });
});

/**
 * @desc    Update expense
 * @route   PUT /api/expenses/:id
 * @access  Private
 */
exports.updateExpense = asyncHandler(async (req, res) => {
  let expense = await Expense.findById(req.params.id);

  if (!expense) {
    throw new AppError('Expense not found', 404);
  }

  // Check ownership
  if (expense.userId.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    throw new AppError('Not authorized to update this expense', 403);
  }

  const { amount, category, date, description, notes, paymentMethod, tags } = req.body;

  // Update fields
  if (amount !== undefined) expense.amount = parseFloat(amount);
  if (category) expense.category = category.toLowerCase();
  if (date) expense.date = date;
  if (description !== undefined) expense.description = description;
  if (notes !== undefined) expense.notes = notes;
  if (paymentMethod) expense.paymentMethod = paymentMethod.toLowerCase();
  if (tags) {
    expense.tags = Array.isArray(tags) ? tags : tags.split(',').map(tag => tag.trim());
  }

  // Update location
  if (req.body.location) {
    try {
      const location = typeof req.body.location === 'string' 
        ? JSON.parse(req.body.location) 
        : req.body.location;

      if (location && location.latitude && location.longitude) {
        const lat = parseFloat(location.latitude);
        const lon = parseFloat(location.longitude);

        // Get detailed location information from coordinates
        const geoData = await getLocationDetails(lat, lon);

        // Match the Expense model structure with enhanced location data
        expense.location = {
          latitude: lat,
          longitude: lon,
          address: geoData.fullAddress || location.address || 'Location captured',
          area: geoData.area,
          city: geoData.city,
          state: geoData.state,
          country: geoData.country,
        };

        logger.info(`Location updated: ${geoData.area || 'Unknown area'}, ${geoData.city || 'Unknown city'} (${lat}, ${lon})`);
      }
    } catch (error) {
      logger.error('Location parsing error:', error);
      // Don't fail the request if location parsing fails
    }
  }

  // Handle new file upload
  if (req.file) {
    // Delete old file if exists
    if (expense.receiptImage?.publicId) {
      const oldFilePath = path.join(__dirname, '../uploads', expense.receiptImage.publicId);
      if (fs.existsSync(oldFilePath)) {
        fs.unlinkSync(oldFilePath);
      }
    }

    // Save new file
    const fileUrl = `/uploads/${req.file.filename}`;
    expense.receiptImage = {
      url: fileUrl,
      publicId: req.file.filename,
      uploadedAt: new Date(),
    };
  }

  await expense.save();
  await expense.populate('userId', 'name email');

  logger.info(`Expense updated: ${expense._id} by user ${req.user._id}`);

  res.json({
    success: true,
    message: 'Expense updated successfully',
    data: { expense },
  });
});

/**
 * @desc    Delete expense
 * @route   DELETE /api/expenses/:id
 * @access  Private
 */
exports.deleteExpense = asyncHandler(async (req, res) => {
  const expense = await Expense.findById(req.params.id);

  if (!expense) {
    throw new AppError('Expense not found', 404);
  }

  // Check ownership
  if (expense.userId.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    throw new AppError('Not authorized to delete this expense', 403);
  }

  // Delete receipt file if exists
  if (expense.receiptImage?.publicId) {
    const filePath = path.join(__dirname, '../uploads', expense.receiptImage.publicId);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  await expense.deleteOne();

  logger.info(`Expense deleted: ${req.params.id} by user ${req.user._id}`);

  res.json({
    success: true,
    message: 'Expense deleted successfully',
  });
});

/**
 * @desc    Get expense statistics
 * @route   GET /api/expenses/stats/summary
 * @access  Private
 */
exports.getExpenseStats = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  const matchStage = { 
  userId: req.user._id,
  isDeleted: false  // ✅ ADD THIS
};

  if (startDate || endDate) {
    matchStage.date = {};
    if (startDate) matchStage.date.$gte = new Date(startDate);
    if (endDate) matchStage.date.$lte = new Date(endDate);
  }

  const stats = await Expense.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalExpenses: { $sum: '$amount' },
        count: { $sum: 1 },
        avgExpense: { $avg: '$amount' },
        maxExpense: { $max: '$amount' },
        minExpense: { $min: '$amount' },
      },
    },
  ]);

  const categoryStats = await Expense.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: '$category',
        total: { $sum: '$amount' },
        count: { $sum: 1 },
      },
    },
    { $sort: { total: -1 } },
  ]);

  res.json({
    success: true,
    data: {
      summary: stats[0] || {
        totalExpenses: 0,
        count: 0,
        avgExpense: 0,
        maxExpense: 0,
        minExpense: 0,
      },
      byCategory: categoryStats,
    },
  });
});

/**
 * @desc    Get analytics data
 * @route   GET /api/expenses/analytics
 * @access  Private
 */
exports.getAnalytics = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { range = 'month', startDate, endDate } = req.query;

  const ranges = {
    week: 7,
    month: 30,
    quarter: 90,
    year: 365,
  };

  // Calculate date range
  let dateFilter = {};
  const now = new Date();

  if (range === 'custom' && startDate && endDate) {
    dateFilter = {
      date: {
        $gte: new Date(startDate),
        $lte: new Date(endDate),
      },
    };
  } else {
    const days = ranges[range] || 30;
    const calculatedStartDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    dateFilter = { date: { $gte: calculatedStartDate } };
  }

  // Get all expenses in range
const expenses = await Expense.find({
  userId: userId,
  isDeleted: false,  // ✅ ADD THIS
  ...dateFilter,
}).sort({ date: -1 });

  // Calculate summary
  const totalAmount = expenses.reduce((sum, exp) => sum + exp.amount, 0);
  const totalExpenses = expenses.length;
  const averageAmount = totalExpenses > 0 ? totalAmount / totalExpenses : 0;
  
  const dateRange = range === 'custom' ? 
    Math.ceil((new Date(endDate) - new Date(startDate)) / (1000 * 60 * 60 * 24)) :
    (ranges[range] || 30);
  const dailyAverage = dateRange > 0 ? totalAmount / dateRange : 0;

  // Category breakdown
  const categoryMap = {};
  expenses.forEach((exp) => {
    if (!categoryMap[exp.category]) {
      categoryMap[exp.category] = 0;
    }
    categoryMap[exp.category] += exp.amount;
  });

  const categoryBreakdown = Object.entries(categoryMap).map(([category, amount]) => ({
    category,
    amount,
    count: expenses.filter((e) => e.category === category).length,
  })).sort((a, b) => b.amount - a.amount);

  const topCategory = categoryBreakdown[0]?.category || null;
  const topCategoryAmount = categoryBreakdown[0]?.amount || 0;

  // Daily trend
  const dailyMap = {};
  expenses.forEach((exp) => {
    const dateKey = exp.date.toISOString().split('T')[0];
    if (!dailyMap[dateKey]) {
      dailyMap[dateKey] = 0;
    }
    dailyMap[dateKey] += exp.amount;
  });

  const dailyTrend = Object.entries(dailyMap)
    .map(([date, amount]) => ({ date, amount }))
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const recentExpenses = expenses.slice(0, 10);

  res.json({
    success: true,
    data: {
      summary: {
        totalAmount,
        totalExpenses,
        averageAmount,
        dailyAverage,
        topCategory,
        topCategoryAmount,
      },
      categoryBreakdown,
      dailyTrend,
      recentExpenses,
    },
  });
});