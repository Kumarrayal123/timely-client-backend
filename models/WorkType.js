
const mongoose = require("mongoose");

const assignmentSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true
    },

    shiftId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shift",
      default: null
    },

    assignmentType: {
      type: String,
      enum: ["weekly", "monthly", "custom"],
      default: "monthly"
    },

    startDate: {
      type: Date,
      required: true
    },

    endDate: {
      type: Date,
      required: true
    },

    // 0 = Sunday, 1 = Monday ... 6 = Saturday
    daysOfWeek: {
      type: [Number],
      default: []
    },

    // 1 = First week ... 5 = Fifth week
    weeksOfMonth: {
      type: [Number],
      default: []
    },

    remarks: {
      type: String,
      default: ""
    },

    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active"
    }
  },
  { timestamps: true }
);

const workTypeSchema = new mongoose.Schema(
  {
    workName: {
      type: String,
      required: true,
      trim: true
    },

    workCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },

    description: {
      type: String,
      default: ""
    },

    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active"
    },

    assignments: [assignmentSchema]
  },
  { timestamps: true }
);

workTypeSchema.index({ workName: 1 }, { unique: true });

module.exports = mongoose.model("WorkType", workTypeSchema);
