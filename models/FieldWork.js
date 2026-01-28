const mongoose = require('mongoose');

/**
 * FieldWork Schema
 * Tracks employee field visits and work reports
 */
const fieldWorkSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required'],
    index: true
  },
  // Visit Details
  visitType: {
    type: String,
    enum: ['place', 'person', 'hospital', 'office', 'client', 'other'],
    required: [true, 'Visit type is required']
  },
  visitName: {
    type: String,
    required: [true, 'Visit name/location is required'],
    trim: true,
    maxlength: [200, 'Visit name cannot exceed 200 characters']
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    required: [true, 'Priority is required'],
    default: 'medium'
  },
  reason: {
    type: String,
    required: [true, 'Reason for visit is required'],
    trim: true,
    maxlength: [500, 'Reason cannot exceed 500 characters']
  },
  // Distance & Duration
  distance: {
    type: Number, // in kilometers
    required: [true, 'Distance is required'],
    min: [0, 'Distance cannot be negative']
  },
  duration: {
    type: Number, // in hours (optional)
    min: [0, 'Duration cannot be negative'],
    default: 0
  },
  // Rating
  rating: {
    type: Number,
    required: [true, 'Day rating is required'],
    min: [1, 'Rating must be between 1 and 5'],
    max: [5, 'Rating must be between 1 and 5']
  },
  // Date & Time
  visitDate: {
    type: Date,
    required: [true, 'Visit date is required'],
    index: true
  },
  startTime: {
    type: String, // Format: "HH:MM"
    trim: true
  },
  endTime: {
    type: String, // Format: "HH:MM"
    trim: true
  },
  // Location
  location: {
    address: {
      type: String,
      trim: true
    },
    city: {
      type: String,
      trim: true
    },
    state: {
      type: String,
      trim: true
    },
    coordinates: {
      latitude: Number,
      longitude: Number
    }
  },
  // Additional Details
  notes: {
    type: String,
    trim: true,
    maxlength: [1000, 'Notes cannot exceed 1000 characters']
  },
  attachments: [{
    filename: String,
    url: String,
    uploadedAt: {
      type: Date,
      default: Date.now
    }
  }],
  // Expenses (optional link to expense)
  relatedExpenseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Expense',
    default: null
  },
  expenseAmount: {
    type: Number,
    default: 0,
    min: [0, 'Expense amount cannot be negative']
  },
  // Status
  status: {
    type: String,
    enum: ['draft', 'completed', 'approved', 'rejected'],
    default: 'completed'
  },
  // Admin Review
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  reviewedAt: {
    type: Date,
    default: null
  },
  reviewNotes: {
    type: String,
    trim: true
  }
}, {
  timestamps: true
});

// Indexes for better query performance
fieldWorkSchema.index({ userId: 1, visitDate: -1 });
fieldWorkSchema.index({ visitType: 1 });
fieldWorkSchema.index({ priority: 1 });
fieldWorkSchema.index({ status: 1 });
fieldWorkSchema.index({ createdAt: -1 });

// Virtual for month-year
fieldWorkSchema.virtual('monthYear').get(function() {
  const date = new Date(this.visitDate);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
});

// Method to check if visit is in current month
fieldWorkSchema.methods.isCurrentMonth = function() {
  const now = new Date();
  const visitDate = new Date(this.visitDate);
  return visitDate.getMonth() === now.getMonth() && 
         visitDate.getFullYear() === now.getFullYear();
};

// Static method to get monthly statistics
fieldWorkSchema.statics.getMonthlyStats = async function(userId, year, month) {
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0, 23, 59, 59);

  return this.aggregate([
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        visitDate: { $gte: startDate, $lte: endDate }
      }
    },
    {
      $group: {
        _id: null,
        totalVisits: { $sum: 1 },
        totalDistance: { $sum: '$distance' },
        averageRating: { $avg: '$rating' },
        visitsByType: {
          $push: {
            type: '$visitType',
            priority: '$priority',
            rating: '$rating'
          }
        }
      }
    }
  ]);
};

// Ensure virtuals are included in JSON
fieldWorkSchema.set('toJSON', { virtuals: true });
fieldWorkSchema.set('toObject', { virtuals: true });

const FieldWork = mongoose.model('FieldWork', fieldWorkSchema);

module.exports = FieldWork;