
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");

// Generate 6 digit password
const generateSixDigitPassword = () => {
  return String(crypto.randomInt(100000, 1000000));
};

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
      enum: ["pending", "approved", "rejected", "inactive"],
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

clientSchema.index({
  mobile: 1,
  companyName: 1,
});

// Generate password when client is onboarded
clientSchema.pre("save", async function (next) {
  try {
    if (
      (this.isNew || this.isModified("isOnboarded")) &&
      this.isOnboarded &&
      !this.password
    ) {
      const generated = generateSixDigitPassword();

      this._generatedPassword = generated;
      this.password = generated;
    }

    // Hash password
    if (!this.isModified("password") || !this.password) {
      return next();
    }

    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);

    next();
  } catch (error) {
    next(error);
  }
});

clientSchema.methods.comparePassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model("Client", clientSchema);
