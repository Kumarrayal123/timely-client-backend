const mongoose = require("mongoose");
const timelyPricingConnection = require("../config/timelyDb");

const pricingOrderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    planId: {
      type: String,
      required: true,
      trim: true,
    },
    planName: {
      type: String,
      required: true,
      trim: true,
    },
    periodMonths: {
      type: Number,
      required: true,
      enum: [1, 6, 12, 48],
    },
    customerName: {
      type: String,
      required: true,
      trim: true,
    },
    mobile: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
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
    pricing: {
      dailyRateOld: { type: Number, required: true },
      dailyRateNow: { type: Number, required: true },
      monthlyPrice: { type: Number, required: true },
      oldMonthlyPrice: { type: Number, required: true },
      oldBasePrice: { type: Number, required: true },
      planDiscount: { type: Number, required: true },
      basePrice: { type: Number, required: true },
      couponCode: { type: String, default: null },
      couponDiscount: { type: Number, default: 0 },
      priceAfterCoupon: { type: Number, required: true },
      gstRate: { type: Number, default: 0.18 },
      gstAmount: { type: Number, required: true },
      totalAmount: { type: Number, required: true },
      oldTotalAmount: { type: Number, required: true },
      totalSaved: { type: Number, required: true },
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
