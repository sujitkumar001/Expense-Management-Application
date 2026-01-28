// const twilio = require('twilio');
// const logger = require('../utils/logger');

// /**
//  * Twilio WhatsApp Service
//  * Handles all WhatsApp messaging through Twilio API
//  */

// // Initialize Twilio client
// const client = twilio(
//   process.env.TWILIO_ACCOUNT_SID,
//   process.env.TWILIO_AUTH_TOKEN
// );

// /**
//  * Send WhatsApp Message
//  * @param {String} to - Recipient's WhatsApp number (format: whatsapp:+1234567890)
//  * @param {String} body - Message body text
//  * @returns {Object} - Message response from Twilio
//  */
// const sendWhatsAppMessage = async (to, body) => {
//   try {
//     // Ensure 'to' number has whatsapp: prefix
//     const toNumber = to.startsWith('whatsapp:') ? to : `whatsapp:${to}`;
    
//     const message = await client.messages.create({
//       from: process.env.TWILIO_WHATSAPP_NUMBER,
//       to: toNumber,
//       body: body
//     });

//     logger.info(`WhatsApp message sent to ${toNumber}: ${message.sid}`);
    
//     return {
//       success: true,
//       messageId: message.sid,
//       status: message.status,
//       to: toNumber
//     };
//   } catch (error) {
//     logger.error(`WhatsApp message failed: ${error.message}`);
//     throw new Error(`Failed to send WhatsApp message: ${error.message}`);
//   }
// };

// /**
//  * Send WhatsApp Message with Media (Image)
//  * @param {String} to - Recipient's WhatsApp number
//  * @param {String} body - Message body text
//  * @param {String} mediaUrl - URL of the media file
//  * @returns {Object} - Message response from Twilio
//  */
// const sendWhatsAppMediaMessage = async (to, body, mediaUrl) => {
//   try {
//     const toNumber = to.startsWith('whatsapp:') ? to : `whatsapp:${to}`;
    
//     const message = await client.messages.create({
//       from: process.env.TWILIO_WHATSAPP_NUMBER,
//       to: toNumber,
//       body: body,
//       mediaUrl: [mediaUrl]
//     });

//     logger.info(`WhatsApp media message sent to ${toNumber}: ${message.sid}`);
    
//     return {
//       success: true,
//       messageId: message.sid,
//       status: message.status,
//       to: toNumber
//     };
//   } catch (error) {
//     logger.error(`WhatsApp media message failed: ${error.message}`);
//     throw new Error(`Failed to send WhatsApp media message: ${error.message}`);
//   }
// };

// /**
//  * Send Welcome Message to New User
//  * @param {String} to - User's WhatsApp number
//  * @param {String} userName - User's name
//  */
// const sendWelcomeMessage = async (to, userName) => {
//   const welcomeText = `👋 Welcome to ${process.env.WHATSAPP_BOT_NAME || 'ExpenseBot'}, ${userName}!

// I can help you manage your expenses easily. Here's what I can do:

// 📝 *Add Expense:* Send me a bill photo or use:
// /add [amount] [category] [notes]
// Example: /add 50 Food Lunch at cafe

// 📊 *View Expenses:* /list

// 📈 *Get Report:* /report

// ✏️ *Edit Expense:* /edit [expense_id]

// 🗑️ *Delete Expense:* /delete [expense_id]

// ❓ *Help:* /help

// Just send me a bill photo and I'll extract the details automatically! 📸`;

//   return await sendWhatsAppMessage(to, welcomeText);
// };

// /**
//  * Send Help Message
//  * @param {String} to - User's WhatsApp number
//  */
// const sendHelpMessage = async (to) => {
//   const helpText = `🤖 *${process.env.WHATSAPP_BOT_NAME || 'ExpenseBot'} Commands*

// *Adding Expenses:*
// • Send a bill/receipt photo - I'll extract details automatically
// • /add [amount] [category] [notes]
//   Example: /add 100 Shopping New shoes

// *Managing Expenses:*
// • /list - View your recent expenses
// • /edit [id] - Edit an expense
// • /delete [id] - Delete an expense
// • /report - Get expense summary

// *Categories:*
// Food & Dining, Transportation, Shopping, Entertainment, Bills & Utilities, Healthcare, Education, Travel, Groceries, Personal Care, Gifts & Donations, Business, Others

// *Tips:*
// ✓ You can send bill photos directly
// ✓ Use simple commands for quick entry
// ✓ All data syncs with your web dashboard

// Need more help? Visit your dashboard or contact support.`;

//   return await sendWhatsAppMessage(to, helpText);
// };

// /**
//  * Send Expense Confirmation Message
//  * @param {String} to - User's WhatsApp number
//  * @param {Object} expense - Expense details
//  */
// const sendExpenseConfirmation = async (to, expense) => {
//   const confirmText = `✅ *Expense Added Successfully!*

// 💰 Amount: $${expense.amount}
// 📁 Category: ${expense.category}
// 📅 Date: ${new Date(expense.date).toLocaleDateString()}
// ${expense.notes ? `📝 Notes: ${expense.notes}` : ''}
// ${expense.location ? `📍 Location: Captured` : ''}

// Your expense has been saved and synced with your dashboard.`;

//   return await sendWhatsAppMessage(to, confirmText);
// };

// /**
//  * Send Expense List Message
//  * @param {String} to - User's WhatsApp number
//  * @param {Array} expenses - Array of expense objects
//  */
// const sendExpenseList = async (to, expenses) => {
//   if (!expenses || expenses.length === 0) {
//     return await sendWhatsAppMessage(to, '📋 No expenses found. Start adding your expenses!');
//   }

//   let listText = `📋 *Your Recent Expenses*\n\n`;
  
//   expenses.slice(0, 10).forEach((expense, index) => {
//     listText += `${index + 1}. $${expense.amount} - ${expense.category}\n`;
//     listText += `   📅 ${new Date(expense.date).toLocaleDateString()}\n`;
//     if (expense.notes) {
//       listText += `   📝 ${expense.notes.substring(0, 50)}${expense.notes.length > 50 ? '...' : ''}\n`;
//     }
//     listText += `   ID: ${expense._id}\n\n`;
//   });

//   if (expenses.length > 10) {
//     listText += `\n... and ${expenses.length - 10} more. View all on your dashboard.`;
//   }

//   return await sendWhatsAppMessage(to, listText);
// };

// /**
//  * Send Expense Report Message
//  * @param {String} to - User's WhatsApp number
//  * @param {Object} report - Report data with totals and breakdown
//  */
// const sendExpenseReport = async (to, report) => {
//   let reportText = `📊 *Expense Report*\n\n`;
//   reportText += `💰 Total Spent: $${report.total.toFixed(2)}\n`;
//   reportText += `📝 Total Expenses: ${report.count}\n\n`;
  
//   if (report.categoryBreakdown && report.categoryBreakdown.length > 0) {
//     reportText += `*Category Breakdown:*\n`;
//     report.categoryBreakdown.forEach(cat => {
//       reportText += `• ${cat._id}: $${cat.total.toFixed(2)} (${cat.count} items)\n`;
//     });
//   }
  
//   reportText += `\n📅 Period: ${report.period || 'All time'}\n`;
//   reportText += `\nView detailed analytics on your dashboard.`;

//   return await sendWhatsAppMessage(to, reportText);
// };

// /**
//  * Send Error Message
//  * @param {String} to - User's WhatsApp number
//  * @param {String} errorMessage - Error message to send
//  */
// const sendErrorMessage = async (to, errorMessage) => {
//   const errorText = `❌ *Error*\n\n${errorMessage}\n\nType /help for assistance.`;
//   return await sendWhatsAppMessage(to, errorText);
// };

// /**
//  * Send OTP via WhatsApp
//  * @param {String} to - User's WhatsApp number
//  * @param {String} otp - OTP code
//  */
// const sendOTPViaWhatsApp = async (to, otp) => {
//   const otpText = `🔐 Your verification code is: *${otp}*\n\nThis code will expire in ${process.env.OTP_EXPIRY_MINUTES || 10} minutes.\n\nDo not share this code with anyone.`;
//   return await sendWhatsAppMessage(to, otpText);
// };

// /**
//  * Validate Twilio Webhook Signature
//  * @param {String} signature - X-Twilio-Signature header
//  * @param {String} url - Full webhook URL
//  * @param {Object} params - Request body parameters
//  * @returns {Boolean} - Validation result
//  */
// const validateWebhookSignature = (signature, url, params) => {
//   try {
//     return twilio.validateRequest(
//       process.env.TWILIO_AUTH_TOKEN,
//       signature,
//       url,
//       params
//     );
//   } catch (error) {
//     logger.error(`Webhook signature validation failed: ${error.message}`);
//     return false;
//   }
// };

// /**
//  * Format Phone Number for WhatsApp
//  * @param {String} phoneNumber - Phone number in any format
//  * @returns {String} - Formatted WhatsApp number (whatsapp:+1234567890)
//  */
// const formatWhatsAppNumber = (phoneNumber) => {
//   // Remove all non-digit characters except +
//   let cleaned = phoneNumber.replace(/[^\d+]/g, '');
  
//   // Add + if not present
//   if (!cleaned.startsWith('+')) {
//     cleaned = '+' + cleaned;
//   }
  
//   // Add whatsapp: prefix
//   return `whatsapp:${cleaned}`;
// };

// /**
//  * Extract Phone Number from WhatsApp Format
//  * @param {String} whatsappNumber - WhatsApp formatted number (whatsapp:+1234567890)
//  * @returns {String} - Clean phone number (+1234567890)
//  */
// const extractPhoneNumber = (whatsappNumber) => {
//   return whatsappNumber.replace('whatsapp:', '');
// };

// module.exports = {
//   sendWhatsAppMessage,
//   sendWhatsAppMediaMessage,
//   sendWelcomeMessage,
//   sendHelpMessage,
//   sendExpenseConfirmation,
//   sendExpenseList,
//   sendExpenseReport,
//   sendErrorMessage,
//   sendOTPViaWhatsApp,
//   validateWebhookSignature,
//   formatWhatsAppNumber,
//   extractPhoneNumber
// };


const twilio = require('twilio');
const logger = require('../utils/logger');

/**
 * OPTIMIZED Twilio WhatsApp Service
 * Focus: Minimize message count = Lower costs
 * Strategy: Single comprehensive messages instead of multiple short ones
 */

const client = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

/**
 * Send WhatsApp Message (Core function)
 */
const sendWhatsAppMessage = async (to, body) => {
  try {
    const toNumber = to.startsWith('whatsapp:') ? to : `whatsapp:${to}`;
    
    const message = await client.messages.create({
      from: process.env.TWILIO_WHATSAPP_NUMBER,
      to: toNumber,
      body: body
    });

    logger.info(`WhatsApp sent to ${toNumber}: ${message.sid}`);
    
    return {
      success: true,
      messageId: message.sid,
      status: message.status,
      to: toNumber
    };
  } catch (error) {
    logger.error(`WhatsApp failed: ${error.message}`);
    throw new Error(`Failed to send: ${error.message}`);
  }
};

/**
 * OPTIMIZED Welcome Message - All info in ONE message
 */
const sendWelcomeMessage = async (to, userName) => {
  const welcomeText = `👋 Welcome ${userName}!

*Quick Start Guide:*

➕ *Add Expense*
\`250 food lunch\`
\`500 transport uber\`
\`1200 shopping shoes | 2025-01-20\`

📊 *View*
\`view today\` | \`view week\` | \`view month\`

📈 *Report*
\`report\` - Monthly summary

🗑️ *Delete*
\`delete last\` - Remove last entry

📸 *Bill Scan*
Send image (auto-extracts)

Categories: food, transport, shopping, bills, entertainment, health, education, travel, other

Type *help* anytime
Dashboard: ${process.env.CLIENT_URL || 'https://your-app.com'}`;

  return await sendWhatsAppMessage(to, welcomeText);
};

/**
 * Send Welcome Message with Media
 */
const sendWhatsAppMediaMessage = async (to, body, mediaUrl) => {
  try {
    const toNumber = to.startsWith('whatsapp:') ? to : `whatsapp:${to}`;
    
    const message = await client.messages.create({
      from: process.env.TWILIO_WHATSAPP_NUMBER,
      to: toNumber,
      body: body,
      mediaUrl: [mediaUrl]
    });

    logger.info(`WhatsApp media sent to ${toNumber}: ${message.sid}`);
    
    return {
      success: true,
      messageId: message.sid,
      status: message.status,
      to: toNumber
    };
  } catch (error) {
    logger.error(`WhatsApp media failed: ${error.message}`);
    throw new Error(`Failed to send media: ${error.message}`);
  }
};

/**
 * ✅ PRODUCTION: Send Welcome Message using Approved Template
 * This is required for WhatsApp Business API (non-sandbox)
 */
const sendWelcomeTemplate = async (to, userName) => {
  try {
    const toNumber = to.startsWith('whatsapp:') ? to : `whatsapp:${to}`;
    
    // Use approved template instead of regular message
    const message = await client.messages.create({
      from: process.env.TWILIO_WHATSAPP_NUMBER,
      to: toNumber,
      contentSid: process.env.TWILIO_WELCOME_TEMPLATE_SID,
      contentVariables: JSON.stringify({
        "1": userName  // {{1}} in your template
      })
    });

    logger.info(`✅ WhatsApp template sent to ${toNumber}: ${message.sid}`);
    
    return {
      success: true,
      messageId: message.sid,
      status: message.status,
      to: toNumber
    };
  } catch (error) {
    logger.error(`❌ WhatsApp template failed: ${error.message}`);
    throw new Error(`Failed to send template: ${error.message}`);
  }
};

/**
 * Validate Twilio Webhook Signature
 */
const validateWebhookSignature = (signature, url, params) => {
  try {
    return twilio.validateRequest(
      process.env.TWILIO_AUTH_TOKEN,
      signature,
      url,
      params
    );
  } catch (error) {
    logger.error(`Webhook validation failed: ${error.message}`);
    return false;
  }
};

/**
 * Format Phone Number for WhatsApp
 */
const formatWhatsAppNumber = (phoneNumber) => {
  let cleaned = phoneNumber.replace(/[^\d+]/g, '');
  if (!cleaned.startsWith('+')) {
    cleaned = '+' + cleaned;
  }
  return `whatsapp:${cleaned}`;
};

/**
 * Extract Phone Number from WhatsApp Format
 */
const extractPhoneNumber = (whatsappNumber) => {
  return whatsappNumber.replace('whatsapp:', '');
};

/**
 * Send OTP via WhatsApp
 */
const sendOTPViaWhatsApp = async (to, otp) => {
  const otpText = `🔐 OTP: *${otp}*\n\nExpires in ${process.env.OTP_EXPIRY_MINUTES || 10} min\n\nDon't share this code`;
  return await sendWhatsAppMessage(to, otpText);
};

/**
 * COST TRACKING HELPER
 * Log message count for analytics
 */
let messageCount = 0;

const trackMessage = () => {
  messageCount++;
  if (messageCount % 100 === 0) {
    logger.info(`📊 WhatsApp messages sent: ${messageCount} (Cost: ~$${(messageCount * 0.005).toFixed(2)})`);
  }
};

module.exports = {
  sendWhatsAppMessage,
  sendWhatsAppMediaMessage,
  sendWelcomeMessage,
  sendWelcomeTemplate,
  validateWebhookSignature,
  formatWhatsAppNumber,
  extractPhoneNumber,
  sendOTPViaWhatsApp
};