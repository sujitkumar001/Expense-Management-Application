const mongoose = require('mongoose');

/**
 * Attendance Schema
 * Tracks employee clock in/out and location history
 */
const attendanceSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  clockInTime: {
    type: Date,
    required: true
  },
  clockOutTime: {
    type: Date,
    default: null
  },
  status: {
    type: String,
    enum: ['working', 'completed'],
    default: 'working'
  },
  clockInLocation: {
    latitude: Number,
    longitude: Number,
    address: String,
    area: String,
    city: String,
    state: String,
    country: String,
    timestamp: Date
  },
  clockOutLocation: {
    latitude: Number,
    longitude: Number,
    address: String,
    area: String,
    city: String,
    state: String,
    country: String,
    timestamp: Date
  },
  locationUpdates: [{
    latitude: Number,
    longitude: Number,
    address: String,
    area: String,
    city: String,
    state: String,
    country: String,
    timestamp: Date,
    accuracy: Number
  }],
  totalDistanceKm: {
    type: Number,
    default: 0
  },
  hoursWorked: {
    type: Number,
    default: 0
  },
  date: {
    type: Date,
    default: Date.now,
    index: true
  }
}, {
  timestamps: true
});

// Compound indexes
attendanceSchema.index({ userId: 1, date: -1 });
attendanceSchema.index({ userId: 1, status: 1 });
attendanceSchema.index({ status: 1, clockInTime: -1 });

// Calculate hours worked before saving
attendanceSchema.pre('save', function(next) {
  if (this.clockOutTime && this.clockInTime) {
    const diff = this.clockOutTime - this.clockInTime;
    this.hoursWorked = (diff / (1000 * 60 * 60)).toFixed(2);
  }
  next();
});

const Attendance = mongoose.model('Attendance', attendanceSchema);

module.exports = Attendance;