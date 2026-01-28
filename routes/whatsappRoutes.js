const express = require('express');
const router = express.Router();

// Import controllers
const {
  verifyWebhook,
  handleIncomingMessage,
  sendTestMessage
} = require('../controllers/whatsappController');

// Import middleware
const { protect, adminOnly } = require('../middleware/auth');
const { webhookLimiter } = require('../middleware/rateLimiter');

/**
 * WhatsApp Bot Routes
 * Handles Twilio WhatsApp webhook and bot interactions
 */

/**
 * @route   GET /api/whatsapp/webhook
 * @desc    Webhook verification (Twilio sends GET request to verify)
 * @access  Public
 */
router.get('/webhook', verifyWebhook);

/**
 * @route   POST /api/whatsapp/webhook
 * @desc    Handle incoming WhatsApp messages
 * @access  Public (secured by Twilio signature validation)
 */
router.post('/webhook', webhookLimiter, handleIncomingMessage);

/**
 * @route   POST /api/whatsapp/test
 * @desc    Send test WhatsApp message (Admin only)
 * @access  Private/Admin
 */
router.post('/test', protect, adminOnly, sendTestMessage);

module.exports = router;