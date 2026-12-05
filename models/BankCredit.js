// ═══════════════════════════════════════════════════════════════════════
// Bank Credit Schema — with Retail Pharmacy + Cash Received details
// File: models/BankCredit.js
// ═══════════════════════════════════════════════════════════════════════
const mongoose = require("mongoose");

const bankCreditSchema = new mongoose.Schema(
  {
    // ── Date Range Reference ──
    fromDate: { type: String, required: true },
    toDate: { type: String, required: true },

    // rowKey: "YYYY-MM-DD" | "YYYY-MM" | "__total__"
    rowKey: { type: String, default: null },

    // ── Bank Credit Details ──
    bankCredit: { type: Number, default: 0 },
    creditedDiff: { type: Number, default: 0 },
    diffStatus: {
      type: String,
      enum: ["MATCHED", "CREDIT MORE", "CREDIT LESS", "—"],
      default: "—",
    },

    // ── ✅ Cash Received Details (NEW) ──
    cashReceived: { type: Number, default: 0 },
    cashDiff: { type: Number, default: 0 },
    cashStatus: {
      type: String,
      enum: ["MATCHED", "RCVD MORE", "RCVD LESS", "—"],
      default: "—",
    },

    // ── ✅ NEW: Cash Denomination Breakdown ──
    cashDenominations: [
      {
        _id: false,
        denomination: { type: Number, }, // 500, 200, 100, 50, 20, 10, 5, 2, 1
        qty: { type: Number, default: 0 },
        amount: { type: Number, default: 0 }, // denomination * qty
      },
    ],


    rcvdCashDenominations: [
      {
        _id: false,
        denomination: { type: Number, required: true },
        qty: { type: Number, default: 0 },
        amount: { type: Number, default: 0 },
      },
    ],

    // ── Clinic / Lab cash denominations — EMPLOYEE side ──
    clinicCashDenominations: [{ _id: false, denomination: Number, qty: Number, amount: Number }],
    labCashDenominations: [{ _id: false, denomination: Number, qty: Number, amount: Number }],

    // ── ✅ NEW: Clinic / Lab cash denominations — ADMIN RECEIVED side ──
    clinicRcvdCashDenominations: [{ _id: false, denomination: Number, qty: Number, amount: Number }],
    labRcvdCashDenominations: [{ _id: false, denomination: Number, qty: Number, amount: Number }],

    // ── ✅ NEW: Clinic / Lab cash totals (employee + admin received) ──
    clinicCashReceived: { type: Number, default: 0 },
    labCashReceived: { type: Number, default: 0 },
    clinicRcvdCashReceived: { type: Number, default: 0 },
    labRcvdCashReceived: { type: Number, default: 0 },

    // ── Grand Total (used for diff computation reference) ──
    grandTotal: { type: Number, default: 0 },

    // ── ✅ Retail Pharmacy (manually entered on frontend) ──
    retailPharmacy: {
      cash: { type: Number, default: 0 },
      online: { type: Number, default: 0 },
      due: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
      card: { type: Number, default: 0 },
      insurance: { type: Number, default: 0 },
      footFall: { type: Number, default: 0 },
    },

    // ── Saved By ──
    savedBy: { type: String, default: "Admin" },
    savedAt: { type: Date, default: Date.now },

    // ── ✅ NEW: Reconciled By (Cash Rcvd reconcile karne wala) ──
    reconciledBy: { type: String, default: "" },
    reconciledAt: { type: Date, default: null },

    // ── ✅ NEW: Admin Cash Rcvd (Rcv button) ──
    adminCashRcvd: { type: Boolean, default: false },
    adminCashRcvdAt: { type: Date, default: null },
    adminCashRcvdBy: { type: String, default: "" },

    // ── Notes (optional) ──
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

// rowKey unique (sparse — jb null ho to ignore ho)
bankCreditSchema.index({ rowKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("BankCredit", bankCreditSchema);