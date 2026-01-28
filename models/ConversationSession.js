const mongoose = require('mongoose');

/**
 * Conversation Session Schema
 * Manages WhatsApp bot conversation state
 */
const conversationSessionSchema = new mongoose.Schema({
  phoneNumber: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  currentState: {
    type: String,
    enum: [
      'IDLE',
      'AWAITING_DESCRIPTION',
      'AWAITING_AMOUNT',
      'AWAITING_CATEGORY',
      'AWAITING_VIEW_TIMEFRAME',
      'AWAITING_DELETE_SELECTION',
      'OCR_CONFIRM'
    ],
    default: 'IDLE'
  },
  tempData: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  lastActivity: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Index for automatic cleanup of old sessions
conversationSessionSchema.index({ lastActivity: 1 }, { expireAfterSeconds: 3600 }); // 1 hour TTL

const ConversationSession = mongoose.model('ConversationSession', conversationSessionSchema);

module.exports = ConversationSession;