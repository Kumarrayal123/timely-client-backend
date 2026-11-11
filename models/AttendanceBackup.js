const mongoose = require("mongoose");

const attendanceBackupSchema = new mongoose.Schema(
  {
    batchId: {
      type: String,
      required: true,
      index: true,
    },
    batchName: {
      type: String,
      default: "",
    },
    employeeId: {
      type: String,
      index: true,
      default: null,
    },
    employeeName: {
      type: String,
      default: "",
    },
    month: {
      type: String,
      index: true,
    },
    actionType: {
      type: String,
      default: "bulk_update",
    },
    comment: {
      type: String,
      default: "",
    },
    totalRecords: {
      type: Number,
      default: 0,
    },
    skippedWeekoffs: {
      type: Number,
      default: 0,
    },
    // Flexible records array storing exact previous data snapshots
    records: {
      type: Array,
      default: [],
    },
    restored: {
      type: Boolean,
      default: false,
    },
    restoredAt: {
      type: Date,
      default: null,
    },
    restoredBy: {
      type: String,
      default: "Admin",
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { strict: false, timestamps: true }
);

module.exports = mongoose.model("AttendanceBackup", attendanceBackupSchema);
