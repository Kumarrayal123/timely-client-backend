const mongoose = require("mongoose");
const timelyPricingConnection = require("../config/timelyDb");

const planItemSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    subItems: [{ type: String, trim: true }],
  },
  { _id: false }
);

const planGroupSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, default: "" },
    items: [planItemSchema],
  },
  { _id: false }
);

const pricingPlanSchema = new mongoose.Schema(
  {
    planId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    name: { type: String, required: true, trim: true },
    subName: { type: String, trim: true, default: "" },
    tag: { type: String, trim: true, default: "" },
    blurb: { type: String, trim: true, default: "" },
    price: {
      old: { type: Number, required: true, min: 0 },
      now: { type: Number, required: true, min: 0 },
      unit: { type: String, default: "day", trim: true },
    },
    cta: { type: String, default: "Get Started", trim: true },
    featured: { type: Boolean, default: false },
    groups: [planGroupSchema],
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = timelyPricingConnection.model("PricingPlan", pricingPlanSchema);
