const mongoose = require("mongoose");
const timelyPricingConnection = require("../config/timelyDb");

const pricingOrderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
    },
    planId: {
      type: String,
    },
    planName: {
      type: String,
    },
    periodMonths: {
      type: Number,
      enum: [1, 6, 12, 48],
    },
    customerName: {
      type: String,
    },
    mobile: {
      type: String,
    },
    email: {
      type: String,
      default: "",
    },
    clinicName: {
      type: String,
      trim: true,
      default: "",
    },
    city: {
      type: String,
      trim: true,
      default: "",
    },

    paymentMethod: {
      type: String,
      enum: ["razorpay", "callback", "admin"],
      default: "razorpay",
    },
    pricing: {
      dailyRateOld: { type: Number, },
      dailyRateNow: { type: Number, },
      monthlyPrice: { type: Number, },
      oldMonthlyPrice: { type: Number, },
      oldBasePrice: { type: Number, },
      planDiscount: { type: Number,},
      basePrice: { type: Number,},
      couponCode: { type: String, default: null },
      couponDiscount: { type: Number, default: 0 },
      priceAfterCoupon: { type: Number,},
      gstRate: { type: Number, default: 0.18 },
      gstAmount: { type: Number,  },
      totalAmount: { type: Number,  },
      oldTotalAmount: { type: Number,},
      totalSaved: { type: Number, },
      timelyCredits: { type: Number, default: 0 },
    },
    paymentMethod: {
      type: String,
      enum: ["razorpay", "callback"],
      default: "razorpay",
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed"],
      default: "pending",
      index: true,
    },
    razorpayOrderId: {
      type: String,
      default: "",
      index: true,
    },
      employeeLimit: { type: Number, default: 5 },
        paymentStatus: {
    type: String,
    enum: ["pending", "paid", "failed"],
    default: "pending",
  },
  lastPaymentDate: { type: Date },
  paymentHistory: [
    {
      razorpayOrderId: String,
      razorpayPaymentId: String,
      amount: Number,          // paise me
      increment: Number,       // kitne employees badhe
      paidAt: { type: Date, default: Date.now },
    },
  ],
    razorpayPaymentId: {
      type: String,
      default: "",
    },
    razorpaySignature: {
      type: String,
      default: "",
    },
    status: {
      type: String,
      enum: ["pending", "active", "cancelled", "expired"],
      default: "pending",
      index: true,
    },
    startDate: {
      type: Date,
      default: null,
    },
    endDate: {
      type: Date,
      default: null,
    },

    products: {
  type: [
    {
      groupTitle: { type: String, default: "", trim: true },
      label: { type: String, trim: true },
      subItems: [{ type: String, trim: true }],
    },
  ],
  default: [],
},

    clientId: {
      type: String,
    },
    notes: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

module.exports = timelyPricingConnection.model("PricingOrder", pricingOrderSchema);
