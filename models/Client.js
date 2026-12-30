
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const clientSchema = new mongoose.Schema(
  {
    clientId: {
      type: String,
    },
    name: {
      type: String,
    },
    doctorName: {
      type: String,
      trim: true,
    },
    mobile: {
      type: String,
    },
    companyName: {
      type: String,
    },
    city: {
      type: String,
    },
    email: {
      type: String,
    },
    password: {
      type: String,
      select: false,
    },
    isOnboarded: {
      type: Boolean,
      default: false,
    },
    lastLogin: {
      type: Date,
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },

    paymentGateway: {
  gateway: {
    type: String,
    enum: ["razorpay", "none"],
    default: "none",
  },
  email: { type: String, default: "" },
  password: { type: String, default: "" },
  keyId: { type: String, default: "" },
  keySecret: { type: String, default: "" },
  connected: { type: Boolean, default: false },
  connectedAt: { type: Date, default: null },
  updatedAt: { type: Date, default: null },
},
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded"],
      default: "pending",
    },
  },
  { timestamps: true }
);


clientSchema.index(
  { mobile: 1, companyName: 1 },
);

clientSchema.pre("save", async function (next) {
  if (!this.isModified("password") || !this.password) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

clientSchema.methods.comparePassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model("Client", clientSchema);