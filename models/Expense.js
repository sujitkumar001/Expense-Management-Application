const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required'],
    index: true
  },
  amount: {
    type: Number,
    required: [true, 'Amount is required'],
    min: [0, 'Amount cannot be negative']
  },
  category: {
    type: String,
    required: [true, 'Category is required'],
    enum: [
      'food',
      'transport',
      'shopping',
      'entertainment',
      'bills',
      'healthcare',
      'education',
      'other'
    ],
    lowercase: true,
    index: true
  },
  description: {
    type: String,
    required: [true, 'Description is required'],
    trim: true,
    maxlength: [500, 'Description cannot exceed 500 characters']
  },
  date: {
    type: Date,
    required: [true, 'Date is required'],
    index: true
  },
  paymentMethod: {
    type: String,
    enum: ['cash', 'card', 'upi', 'netbanking', 'net_banking', 'other'],
    default: 'cash',
    lowercase: true
  },
  receipt: {
    url: {
      type: String,
      default: null
    },
    publicId: {
      type: String,
      default: null
    }
  },
  receiptImage: {
    url: {
      type: String,
      default: null
    },
    publicId: {
      type: String,
      default: null
    },
    uploadedAt: {
      type: Date,
      default: null
    }
  },
  location: {
    latitude: {
      type: Number,
      default: null
    },
    longitude: {
      type: Number,
      default: null
    },
    address: {
      type: String,
      default: null
    },
    area: {
      type: String,
      default: null
    },
    city: {
      type: String,
      default: null
    },
    state: {
      type: String,
      default: null
    },
    country: {
      type: String,
      default: null
    }
  },
  tags: [{
    type: String,
    trim: true
  }],
  notes: {
    type: String,
    trim: true,
    maxlength: [1000, 'Notes cannot exceed 1000 characters']
  },
  isRecurring: {
    type: Boolean,
    default: false
  },
  recurringFrequency: {
    type: String,
    enum: ['daily', 'weekly', 'monthly', 'yearly'],
    default: null
  },
  createdVia: {
    type: String,
    enum: ['web', 'mobile', 'api', 'whatsapp'], // ADD 'whatsapp'
    default: 'web'
  },
  
  // ============================================
  // ADD THESE WHATSAPP-SPECIFIC FIELDS
  // ============================================
  source: {
    type: String,
    enum: ['web', 'whatsapp', 'api'],
    default: 'web'
  },
  whatsappMetadata: {
    messageId: {
      type: String,
      default: null
    },
    phoneNumber: {
      type: String,
      default: null
    },
    timestamp: {
      type: Date,
      default: null
    },
    ocrConfidence: {
      type: Number,
      default: null
    },
    needsReview: {
      type: Boolean,
      default: false
    }
  },
  isDeleted: {
    type: Boolean,
    default: false
  },
  deletedAt: {
    type: Date,
    default: null
  }
  // ============================================
}, {
  timestamps: true
});

// ... keep all your existing indexes and methods ...

// Compound indexes for better query performance
expenseSchema.index({ userId: 1, date: -1 });
expenseSchema.index({ userId: 1, category: 1 });
expenseSchema.index({ userId: 1, createdAt: -1 });
expenseSchema.index({ date: -1 });
expenseSchema.index({ category: 1, date: -1 });
expenseSchema.index({ userId: 1, isDeleted: 1 }); // ADD THIS

// ... keep all your existing virtuals and methods ...

// Virtual for formatted amount
expenseSchema.virtual('formattedAmount').get(function() {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(this.amount);
});

// Virtual for location display
expenseSchema.virtual('locationDisplay').get(function() {
  if (!this.location || (!this.location.area && !this.location.city)) {
    return null;
  }
  
  const parts = [];
  if (this.location.area) parts.push(this.location.area);
  if (this.location.city) parts.push(this.location.city);
  if (this.location.state) parts.push(this.location.state);
  
  return parts.join(', ');
});

// Method to check if expense is old (for editing restrictions)
expenseSchema.methods.isOld = function(days = 30) {
  const diffTime = Math.abs(new Date() - new Date(this.createdAt));
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays > days;
};

// Static method to get expenses summary
expenseSchema.statics.getSummary = async function(userId, startDate, endDate) {
  const match = { userId, isDeleted: false }; // ADD isDeleted check
  
  if (startDate || endDate) {
    match.date = {};
    if (startDate) match.date.$gte = new Date(startDate);
    if (endDate) match.date.$lte = new Date(endDate);
  }

  return await this.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        totalAmount: { $sum: '$amount' },
        totalCount: { $sum: 1 },
        avgAmount: { $avg: '$amount' },
        maxAmount: { $max: '$amount' },
        minAmount: { $min: '$amount' }
      }
    }
  ]);
};

// Static method to get category breakdown
expenseSchema.statics.getCategoryBreakdown = async function(userId, startDate, endDate) {
  const match = { userId, isDeleted: false }; // ADD isDeleted check
  
  if (startDate || endDate) {
    match.date = {};
    if (startDate) match.date.$gte = new Date(startDate);
    if (endDate) match.date.$lte = new Date(endDate);
  }

  return await this.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$category',
        totalAmount: { $sum: '$amount' },
        count: { $sum: 1 },
        avgAmount: { $avg: '$amount' }
      }
    },
    { $sort: { totalAmount: -1 } }
  ]);
};

// Ensure virtuals are included in JSON
expenseSchema.set('toJSON', { virtuals: true });
expenseSchema.set('toObject', { virtuals: true });

const Expense = mongoose.model('Expense', expenseSchema);

module.exports = Expense;