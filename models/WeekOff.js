const mongoose = require('mongoose');

const weekOffSchema = new mongoose.Schema({
  selectedEmployees: [{
    employeeId: String,
    employeeName: String
  }],
  weekOffDays: { type: [String], default: ['Sunday'] }, // ✅ Sunday default
  specificDates: [String],
  selectAllEmployees: { type: Boolean, default: false },
  selectedMonths: [String],
  selectionMode: { type: String, enum: ['weekly', 'weekwise', 'monthly'], default: 'weekly' },
  weekwiseSelection: [{
    week: Number,
    day: String
  }],
  monthlyPattern: [{
    occurrence: String,
    day: String
  }],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('WeekOff', weekOffSchema);