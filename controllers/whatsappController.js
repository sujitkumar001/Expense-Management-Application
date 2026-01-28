const User = require('../models/User');
const Expense = require('../models/Expense');
const ConversationSession = require('../models/ConversationSession');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const {
  sendWhatsAppMessage,
  extractPhoneNumber,
  validateWebhookSignature
} = require('../services/twilioWhatsAppService');
const { processBillImage, validateExpenseData } = require('../services/ocrService');
const { EXPENSE_CATEGORIES } = require('../utils/constants');
const logger = require('../utils/logger');
const axios = require('axios');
const fs = require('fs').promises;
const path = require('path');

/**
 * OPTIMIZED WhatsApp Bot Controller
 * Minimal messages = Lower Twilio costs
 * Single-message commands instead of conversation flows
 */

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Parse single-line expense command
 * Format: add 250 food lunch at cafe | 2025-01-20
 * Format: add 250 food lunch
 * Format: 250 food lunch
 */
function parseExpenseCommand(message) {
  const msg = message.trim();
  
  // Remove "add" prefix if present
  const cleanMsg = msg.replace(/^(add|expense)\s+/i, '');
  
  // Split by pipe for date (optional)
  const [mainPart, datePart] = cleanMsg.split('|').map(s => s.trim());
  
  // Parse main part: amount category description
  const parts = mainPart.split(/\s+/);
  
  if (parts.length < 2) {
    return { error: 'Invalid format. Use: amount category description' };
  }
  
  const amount = parseFloat(parts[0]);
  if (isNaN(amount) || amount <= 0) {
    return { error: 'Invalid amount' };
  }
  
  const categoryInput = parts[1].toLowerCase();
  const category = EXPENSE_CATEGORIES.find(cat => 
    cat.toLowerCase().startsWith(categoryInput)
  ) || 'other';
  
  const description = parts.slice(2).join(' ') || 'Expense';
  
  // Parse date if provided
  let date = new Date();
  if (datePart) {
    const parsedDate = new Date(datePart);
    if (!isNaN(parsedDate.getTime())) {
      date = parsedDate;
    }
  }
  
  return {
    amount,
    category,
    description,
    date,
    success: true
  };
}

/**
 * Download media from Twilio
 */
async function downloadMedia(mediaUrl, messageSid) {
  try {
    const response = await axios.get(mediaUrl, {
      responseType: 'arraybuffer',
      auth: {
        username: process.env.TWILIO_ACCOUNT_SID,
        password: process.env.TWILIO_AUTH_TOKEN
      }
    });

    const uploadsDir = path.join(__dirname, '../uploads');
    const filename = `whatsapp-${messageSid}-${Date.now()}.jpg`;
    const filepath = path.join(uploadsDir, filename);

    await fs.writeFile(filepath, response.data);
    logger.info(`Media downloaded: ${filepath}`);
    return filepath;
  } catch (error) {
    logger.error(`Media download error: ${error.message}`);
    throw new Error('Failed to download media');
  }
}

// ============================================================================
// WEBHOOK HANDLERS
// ============================================================================

/**
 * @desc    Webhook verification for Twilio
 * @route   GET /bot/webhook
 * @access  Public
 */
const verifyWebhook = asyncHandler(async (req, res) => {
  logger.info('GET /bot/webhook - Webhook verification');
  res.status(200).send('Webhook verified');
});

/**
 * @desc    Handle incoming WhatsApp messages - OPTIMIZED
 * @route   POST /bot/webhook
 * @access  Public
 */
const handleIncomingMessage = asyncHandler(async (req, res) => {
  // Validate Twilio signature in production
  if (process.env.NODE_ENV === 'production') {
    const signature = req.headers['x-twilio-signature'];
    const url = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
    const isValid = validateWebhookSignature(signature, url, req.body);
    
    if (!isValid) {
      logger.warn('Invalid Twilio signature');
      return res.sendStatus(403);
    }
  }

  const {
    From: from,
    Body: body,
    NumMedia: numMedia,
    MediaUrl0: mediaUrl,
    MediaContentType0: mediaType,
    MessageSid: messageSid
  } = req.body;

  logger.info(`Message from ${from}: ${body || '[Media]'}`);

  // Send immediate acknowledgment
  res.sendStatus(200);

  try {
    // Extract phone number
    const fullPhoneNumber = extractPhoneNumber(from);
    const localNumber = fullPhoneNumber.slice(-10);

    // Find user
    const user = await User.findOne({ 
      mobile: { $regex: new RegExp(localNumber + '$') } 
    });

    if (!user) {
      await sendWhatsAppMessage(
        from,
        `❌ Not registered. Sign up: ${process.env.CLIENT_URL || 'https://your-app.com'}\nUse: +${fullPhoneNumber}`
      );
      return;
    }

    // Handle IMAGE (OCR)
    if (numMedia && parseInt(numMedia) > 0 && mediaUrl) {
      await handleBillImageOptimized(from, mediaUrl, mediaType, user, messageSid);
      return;
    }

    // Handle TEXT COMMANDS
    if (body) {
      await handleOptimizedCommands(from, body.trim(), user, messageSid);
      return;
    }

    await sendWhatsAppMessage(from, '❓ Send text or image');

  } catch (error) {
    logger.error(`WhatsApp error: ${error.message}`);
    await sendWhatsAppMessage(from, '⚠️ Error. Type help');
  }
});

// ============================================================================
// OPTIMIZED COMMAND HANDLERS (Single Message Per Action)
// ============================================================================

async function handleOptimizedCommands(from, message, user, messageSid) {

  console.log('🟢 OPTIMIZED CONTROLLER RUNNING'); // ADD THIS LINE
  console.log('Message received:', message);
  const msgLower = message.toLowerCase().trim();

  // ========================================
  // MENU / HELP - Show all formats in ONE message
  // ========================================
  if (['hi', 'hello', 'start', 'menu', 'help'].includes(msgLower)) {
    await sendWhatsAppMessage(
      from,
      `👋 *Hi ${user.name}!*

*Quick Commands:*

➕ *Add Expense*
Format: \`amount category description\`
Example: \`250 food lunch at cafe\`
With date: \`250 food lunch | 2025-01-20\`

Categories: food, transport, shopping, bills, entertainment, health, education, travel, other

📊 *View Expenses*
\`view today\` - Today's expenses
\`view week\` - This week
\`view month\` - This month
\`view all\` - All expenses

📈 *Report*
\`report\` - Monthly summary

🗑️ *Delete Last*
\`delete last\` - Delete last expense

📸 *Bill Scan*
Send image (auto-extracts details)

_All data syncs with dashboard_`
    );
    return;
  }

  // ========================================
  // ADD EXPENSE - Single command
  // ========================================
  if (msgLower.startsWith('add ') || /^\d+\s+\w+/.test(msgLower)) {
    const parsed = parseExpenseCommand(message);
    
    if (parsed.error) {
      await sendWhatsAppMessage(
        from,
        `❌ ${parsed.error}

*Correct format:*
\`amount category description\`

*Examples:*
\`250 food lunch\`
\`500 transport uber\`
\`1200 shopping new shoes\`

Categories: food, transport, shopping, bills, entertainment, health, education, travel, other`
      );
      return;
    }

    // Create expense
    const expense = await Expense.create({
      userId: user._id,
      amount: parsed.amount,
      category: parsed.category,
      description: parsed.description,
      date: parsed.date,
      paymentMethod: 'cash',
      createdVia: 'whatsapp',
      source: 'whatsapp',
      whatsappMetadata: {
        messageId: messageSid,
        phoneNumber: extractPhoneNumber(from),
        timestamp: new Date()
      }
    });

    logger.info(`Expense created: ${expense._id}`);

    // Single confirmation message
    await sendWhatsAppMessage(
      from,
      `✅ Saved: ₹${parsed.amount} | ${parsed.category} | ${parsed.description} | ${parsed.date.toLocaleDateString()}`
    );
    return;
  }

  // ========================================
  // VIEW EXPENSES - Single command with period
  // ========================================
  if (msgLower.startsWith('view ') || msgLower === 'list') {
    const period = msgLower.replace('view ', '').trim();
    await handleViewExpensesOptimized(from, period, user);
    return;
  }

  // ========================================
  // MONTHLY REPORT - Single command
  // ========================================
  if (msgLower === 'report' || msgLower === 'summary') {
    await handleMonthlyReportOptimized(from, user);
    return;
  }

  // ========================================
  // DELETE LAST - Single command
  // ========================================
  if (msgLower === 'delete last' || msgLower === 'del last') {
    await handleDeleteLastExpense(from, user);
    return;
  }

  // ========================================
  // DELETE BY ID - Single command
  // Format: delete <expense_id>
  // ========================================
  if (msgLower.startsWith('delete ') || msgLower.startsWith('del ')) {
    const expenseId = message.split(/\s+/)[1];
    await handleDeleteById(from, user, expenseId);
    return;
  }

  // ========================================
  // UNKNOWN COMMAND
  // ========================================
  await sendWhatsAppMessage(
    from,
    `❓ Unknown command

Type *help* for commands

*Quick add:*
\`250 food lunch\``
  );
}

// ============================================================================
// OPTIMIZED FEATURE HANDLERS
// ============================================================================

/**
 * View expenses - Single message response
 */
async function handleViewExpensesOptimized(from, period, user) {
  let startDate, label;

  if (period === 'today' || period === '1') {
    startDate = new Date();
    startDate.setHours(0, 0, 0, 0);
    label = 'Today';
  } else if (period === 'week' || period === '2') {
    startDate = new Date();
    startDate.setDate(startDate.getDate() - 7);
    label = 'This Week';
  } else if (period === 'month' || period === '3') {
    startDate = new Date();
    startDate.setMonth(startDate.getMonth() - 1);
    label = 'This Month';
  } else if (period === 'all' || period === '4') {
    startDate = new Date('2000-01-01');
    label = 'All Time';
  } else {
    // Default to today if unclear
    startDate = new Date();
    startDate.setHours(0, 0, 0, 0);
    label = 'Today';
  }

  const expenses = await Expense.find({
    userId: user._id,
    isDeleted: false,
    date: { $gte: startDate }
  }).sort({ date: -1 }).limit(15);

  if (expenses.length === 0) {
    await sendWhatsAppMessage(from, `📭 No expenses for ${label}`);
    return;
  }

  const total = expenses.reduce((sum, exp) => sum + exp.amount, 0);
  
  // Compact format - one line per expense
  let response = `📊 *${label}*\n\n`;
  
  expenses.slice(0, 10).forEach((exp, i) => {
    const date = new Date(exp.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    response += `${i + 1}. ₹${exp.amount} | ${exp.category} | ${exp.description.substring(0, 20)}\n`;
  });
  
  response += `\n💰 Total: ₹${total.toFixed(2)}`;
  
  if (expenses.length > 10) {
    response += `\nShowing 10/${expenses.length}`;
  }

  await sendWhatsAppMessage(from, response);
}

/**
 * Monthly report - Single comprehensive message
 */
async function handleMonthlyReportOptimized(from, user) {
  const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const endOfMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0);

  const expenses = await Expense.find({
    userId: user._id,
    isDeleted: false,
    date: { $gte: startOfMonth, $lte: endOfMonth }
  });

  if (expenses.length === 0) {
    await sendWhatsAppMessage(from, '📭 No expenses this month');
    return;
  }

  const total = expenses.reduce((sum, exp) => sum + exp.amount, 0);
  
  // Category breakdown
  const categoryMap = {};
  expenses.forEach(exp => {
    categoryMap[exp.category] = (categoryMap[exp.category] || 0) + exp.amount;
  });

  // Build compact report
  let report = `📊 *Monthly Report*\n`;
  report += `${startOfMonth.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}\n\n`;
  report += `💰 ₹${total.toFixed(2)} | ${expenses.length} transactions\n\n`;
  
  // Top 5 categories
  const topCategories = Object.entries(categoryMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  
  topCategories.forEach(([cat, amt]) => {
    const pct = ((amt / total) * 100).toFixed(0);
    report += `${cat}: ₹${amt.toFixed(0)} (${pct}%)\n`;
  });

  await sendWhatsAppMessage(from, report);
}

/**
 * Delete last expense - Single confirmation message
 */
async function handleDeleteLastExpense(from, user) {
  const lastExpense = await Expense.findOne({
    userId: user._id,
    isDeleted: false
  }).sort({ createdAt: -1 });

  if (!lastExpense) {
    await sendWhatsAppMessage(from, '📭 No expenses to delete');
    return;
  }

  // Soft delete
  await Expense.findByIdAndUpdate(lastExpense._id, {
    isDeleted: true,
    deletedAt: new Date()
  });

  logger.info(`Deleted expense: ${lastExpense._id}`);

  await sendWhatsAppMessage(
    from,
    `🗑️ Deleted: ₹${lastExpense.amount} | ${lastExpense.category} | ${lastExpense.description}`
  );
}

/**
 * Delete by ID - Single command
 */
async function handleDeleteById(from, user, expenseId) {
  if (!expenseId) {
    await sendWhatsAppMessage(from, '❌ Provide expense ID\nUse: delete <id>');
    return;
  }

  try {
    const expense = await Expense.findOne({
      _id: expenseId,
      userId: user._id,
      isDeleted: false
    });

    if (!expense) {
      await sendWhatsAppMessage(from, '❌ Expense not found');
      return;
    }

    await Expense.findByIdAndUpdate(expenseId, {
      isDeleted: true,
      deletedAt: new Date()
    });

    await sendWhatsAppMessage(
      from,
      `🗑️ Deleted: ₹${expense.amount} | ${expense.category}`
    );
  } catch (error) {
    await sendWhatsAppMessage(from, '❌ Invalid ID format');
  }
}

// ============================================================================
// OCR IMAGE PROCESSING - Optimized with single confirmation
// ============================================================================

async function handleBillImageOptimized(from, mediaUrl, mediaType, user, messageSid) {
  try {
    if (!mediaType || !mediaType.startsWith('image/')) {
      await sendWhatsAppMessage(from, '❌ Send image (JPEG/PNG)');
      return;
    }

    // Download and process
    const imagePath = await downloadMedia(mediaUrl, messageSid);
    const expenseData = await processBillImage(imagePath);
    const validatedData = validateExpenseData(expenseData);

    // Clean up
    await fs.unlink(imagePath).catch(() => {});

    if (!validatedData.amount || validatedData.amount <= 0) {
      await sendWhatsAppMessage(
        from,
        `❌ Could not extract amount

*Use text format:*
\`250 food lunch\``
      );
      return;
    }

    // Auto-save with high confidence, ask confirmation for low confidence
    const threshold = 80;
    
    if (expenseData.confidence >= threshold) {
      // HIGH CONFIDENCE - Auto-save with single confirmation
      const expense = await Expense.create({
        userId: user._id,
        amount: validatedData.amount,
        category: validatedData.category || 'other',
        description: validatedData.merchant || 'Bill scan',
        date: validatedData.date || new Date(),
        paymentMethod: 'cash',
        createdVia: 'whatsapp',
        source: 'whatsapp',
        whatsappMetadata: {
          messageId: messageSid,
          phoneNumber: extractPhoneNumber(from),
          timestamp: new Date(),
          ocrConfidence: expenseData.confidence
        }
      });

      await sendWhatsAppMessage(
        from,
        `✅ Auto-saved (${expenseData.confidence}% confidence)

₹${validatedData.amount} | ${validatedData.category} | ${validatedData.merchant || 'Bill'}

Wrong? Use: delete last`
      );
    } else {
      // LOW CONFIDENCE - Show extracted data, let user add manually
      await sendWhatsAppMessage(
        from,
        `📸 Extracted (${expenseData.confidence}% confidence):
₹${validatedData.amount} | ${validatedData.category} | ${validatedData.merchant || 'Bill'}

*To save, use:*
\`${validatedData.amount} ${validatedData.category} ${validatedData.merchant || 'Bill'}\`

*Or type to correct*`
      );
    }
  } catch (error) {
    logger.error(`OCR error: ${error.message}`);
    await sendWhatsAppMessage(from, '⚠️ Failed to process image');
  }
}

/**
 * @desc    Send test WhatsApp message
 * @route   POST /bot/test
 * @access  Private (Admin)
 */
const sendTestMessage = asyncHandler(async (req, res) => {
  const { phoneNumber, message } = req.body;

  if (!phoneNumber || !message) {
    throw new AppError('Phone number and message required', 400);
  }

  const result = await sendWhatsAppMessage(`whatsapp:+${phoneNumber}`, message);

  res.status(200).json({
    success: true,
    message: 'Test message sent',
    data: result
  });
});

module.exports = {
  verifyWebhook,
  handleIncomingMessage,
  sendTestMessage
};