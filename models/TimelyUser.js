const mongoose = require("mongoose");

const timelyUserSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, "Full name is required"],
      trim: true,
    },
    mobile: {
      type: String,
      required: [true, "Mobile number is required"],
      trim: true,
      index: true,
    },
    address: {
      type: String,
      required: [true, "Address is required"],
      trim: true,
    },
    role: {
      type: String,
      default: "timely_user",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("TimelyUser", timelyUserSchema);
