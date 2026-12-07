// const mongoose = require("mongoose");

// const attendanceSchema = new mongoose.Schema(
//   {
//     employeeId: {
//       type: String,
//       trim: true,
//     },
//     employeeEmail: {
//       type: String,
//       trim: true,
//     },
//     checkInTime: {
//       type: Date,
//       default: null,
//     },
//     checkOutTime: {
//       type: Date,
//       default: null,
//     },
//     totalHours: {
//       type: Number,
//       default: 0,
//       min: 0,
//     },
//     latitude: {
//       type: Number,
//     },
//     longitude: {
//       type: Number,
//     },
//     distance: {
//       type: Number,
//       default: 0,
//     },
//     onsite: {
//       type: Boolean,
//       default: false,
//     },
//     status: {
//       type: String,
//       enum: ["checked-in", "checked-out"],
//       default: "checked-out",
//     },
//   },
//   { timestamps: true }
// );

// module.exports = mongoose.model("Attendance", attendanceSchema);


// const mongoose = require("mongoose");

// const attendanceSchema = new mongoose.Schema(
//   {
//     employeeId: { type: String, required: true },
//     employeeEmail: { type: String },
//     checkInTime: { type: Date, required: true },   // MUST be required
//     checkOutTime: { type: Date },
//     totalHours: { type: Number, default: 0 },
//     latitude: { type: Number },
//     longitude: { type: Number },
//     distance: { type: Number, default: 0 },
//     onsite: { type: Boolean, default: false },
//     status: { type: String, enum: ["checked-in", "checked-out"], default: "checked-in" },
//     reason: { type: String },
//   },
//   { timestamps: true }
// );

// module.exports = mongoose.model("Attendance", attendanceSchema);

// const mongoose = require("mongoose");

// const attendanceSchema = new mongoose.Schema(
//   {
//     employee: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "Employee",
//       required: true,
//     },
//     checkInTime: { type: Date, required: true },
//     checkOutTime: { type: Date },
//     totalHours: { type: Number, default: 0 },
//     latitude: { type: Number },
//     longitude: { type: Number },
//     distance: { type: Number, default: 0 },
//     onsite: { type: Boolean, default: false },
//     status: { type: String, enum: ["checked-in", "checked-out"], default: "checked-in" },
//     lateToday: { type: Boolean, default: false }
//   },
//   { timestamps: true }
// );

// module.exports = mongoose.model("Attendance", attendanceSchema);

// const mongoose = require("mongoose");

// const attendanceSchema = new mongoose.Schema(
//   {
//     employeeId: { type: String, required: true }, // matches employee.employeeId
//     employeeEmail: { type: String, required: true },
//     name: { type: String, default: "Unknown" },
//     shiftCode: { type: String, default: "A" },
//     checkInTime: { type: Date, required: true },
//     checkOutTime: { type: Date },
//     totalHours: { type: Number, default: 0 },
//     latitude: { type: Number },
//     longitude: { type: Number },
//     distance: { type: Number, default: 0 },
//     onsite: { type: Boolean, default: false },
//     officeName: { type: String, default: "Default Office" },
//     status: { type: String, enum: ["checked-in", "checked-out"], default: "checked-in" },
//     lateToday: { type: Boolean, default: false },
//     reason: { type: String }
//   },
//   { timestamps: true }
// );

// module.exports = mongoose.model("Attendance", attendanceSchema);

// const mongoose = require("mongoose");

// const attendanceSchema = new mongoose.Schema(
//   {
//     employeeId: { type: String, required: true },
//     name:{ type: String },
//     employeeEmail: { type: String },
//     checkInTime: { type: Date, required: true },   // MUST be required
//     checkOutTime: { type: Date },
//     totalHours: { type: Number, default: 0 },
//     latitude: { type: Number },
//     longitude: { type: Number },
//     distance: { type: Number, default: 0 },
//     onsite: { type: Boolean, default: false },
//     status: { type: String, enum: ["checked-in", "checked-out"], default: "checked-in" },
//     reason: { type: String },
//   },
//   { timestamps: true }
// );

// module.exports = mongoose.model("Attendance", attendanceSchema);

// const mongoose = require("mongoose");

// const attendanceSchema = new mongoose.Schema(
//   {
//     employeeId: { type: String, required: true },
//     name: { type: String },
//     employeeEmail: { type: String },
//     checkInTime: { type: Date, required: true },   // MUST be required
//     checkOutTime: { type: Date },
//     totalHours: { type: Number, default: 0 },
//     latitude: { type: Number },
//     longitude: { type: Number },
//     distance: { type: Number, default: 0 },
//     onsite: { type: Boolean, default: false },
//     status: { type: String, enum: ["checked-in", "checked-out"], default: "checked-in" },
//     reason: { type: String },
//     comment: { type: String, default: "" }, // ✅ YEH FIELD ADD KARO - Admin Comment ke liye
//   },
//   { timestamps: true }
// );

// module.exports = mongoose.model("Attendance", attendanceSchema);


const mongoose = require("mongoose");

const attendanceSchema = new mongoose.Schema(
  {
    // =========================
    // EMPLOYEE DETAILS
    // =========================
    employeeId: { type: String },
    name: { type: String },
    employeeEmail: { type: String },

    // =========================
    // ATTENDANCE
    // =========================
    checkInTime: { type: Date },
    checkOutTime: { type: Date },

    hours: { type: Number, default: 0 },
    dayType: { type: String, default: null },
    region: { type: String, default: null },

    ipAddress: { type: String, default: "" },
    ipValid: { type: Boolean, default: false },

    checkoutReminders: [
      {
        sentAt: { type: Date, default: Date.now },
        lateMinutes: { type: Number },
        mobileNumber: { type: String },
        status: { type: String, enum: ["sent", "failed"], default: "sent" },
        error: { type: String },
      },
    ],

    status: {
      type: String,
      enum: ["checked-in", "checked-out", "on-break", "comp-off"],
      default: "checked-in",
    },

    // =========================
    // BREAK MANAGEMENT
    // =========================
    breaks: [
      {
        breakIn: { type: Date },
        breakOut: { type: Date },
        breakMinutes: { type: Number, default: 0 },
        reason: { type: String, default: "Break" },
      },
    ],
    totalBreakMinutes: { type: Number, default: 0 },

    // =========================
    // HOURS CALCULATION
    // =========================
    totalHours: { type: Number, default: 0 },
    workingHours: { type: Number, default: 0 },
    assignedShiftHours: { type: Number, default: 9 },
    otHours: { type: Number, default: 0 },

    // =========================
    // OT CALCULATION
    // =========================
    basicSalary: { type: Number, default: 0 },
    workingDays: { type: Number, default: 26 },
    otMultiplier: { type: Number, default: 2 },
    hourlyRate: { type: Number, default: 0 },
    otRate: { type: Number, default: 0 },
    otAmount: { type: Number, default: 0 },

    // =========================
    // LOCATION
    // =========================
    latitude: { type: Number },
    longitude: { type: Number },
    distance: { type: Number, default: 0 },
    onsite: { type: Boolean, default: false },
    officeName: { type: String },

    // =========================
    // IMAGES
    // =========================
    checkInImage: { type: String, default: null },
    checkOutImage: { type: String, default: null },

    // =========================
    // EXTRA
    // =========================
    reason: { type: String },
    comment: { type: String, default: "" },
    updatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// ============================================================
// ✅ PERFORMANCE INDEXES
// ============================================================
// Date filter + sort (default "today" aur fromDate/toDate/month sab ke liye)
attendanceSchema.index({ checkInTime: -1 });

// Main list query — employee-wise sorted by latest checkIn
attendanceSchema.index({ employeeId: 1, checkInTime: -1 });

// Active checked-in count / dashboard queries
attendanceSchema.index({ status: 1, checkInTime: -1 });

// Onsite count
attendanceSchema.index({ onsite: 1, checkInTime: -1 });

// ✅ PERFORMANCE INDEXES
attendanceSchema.index({ employeeId: 1, checkInTime: -1 });        // main list query
attendanceSchema.index({ checkInTime: -1 });                       // date filter + sort
attendanceSchema.index({ employeeId: 1, checkInTime: -1, onsite: 1 });
attendanceSchema.index({ employeeId: 1, checkInTime: -1, status: 1 });

// ✅ NEW: compound index for common filter combo (status + onsite + date)
// Agar dashboard me "checked-in + onsite + aaj" wali query chalti hai
attendanceSchema.index({ status: 1, onsite: 1, checkInTime: -1 });

module.exports = mongoose.model("Attendance", attendanceSchema);