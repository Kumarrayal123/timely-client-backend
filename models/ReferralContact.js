// // models/ReferralContact.js
// const mongoose = require('mongoose');

// const ReferralContactSchema = new mongoose.Schema(
//   {
//     referralType: { type: String, enum: ['customer', 'doctor'], default: 'customer' },

//     // ===== Customer fields =====
//     customerName: { type: String, trim: true },
//     customerPhone: { type: String, trim: true },
//     customerAddress: { type: String, trim: true },
//     customerOrganization: { type: String, trim: true },

//     // ===== Doctor fields =====
//     doctorName: { type: String, trim: true },
//     doctorOrganization: { type: String, trim: true },
//     doctorPhone: { type: String, trim: true },
//     doctorSpecialization: { type: String, trim: true },
//     doctorAddress: { type: String, trim: true },

//     // ===== Commission fields =====
//     serviceCommission: { type: Number, default: 0 },
//     serviceCommissionType: { type: String, enum: ['%', '₹'], default: '%' },
//     pharmacyCommission: { type: Number, default: 0 },
//     pharmacyCommissionType: { type: String, enum: ['%', '₹'], default: '%' },
//     labCommission: { type: Number, default: 0 },
//     labCommissionType: { type: String, enum: ['%', '₹'], default: '%' },
//     feesCommission: { type: Number, default: 0 },
//     feesCommissionType: { type: String, enum: ['%', '₹'], default: '%' },
//     totalCommission: { type: Number, default: 0 },

//     // ===== Consultation Fee (₹ only) =====
//     consultationFee: { type: Number, default: 0, min: 0 },

//     // ===== Services =====
//     services: [
//       {
//         name:  { type: String, trim: true, default: "" },
//         price: { type: Number, default: 0, min: 0 }
//       }
//     ],

//     // ===== Common fields =====
//     onboardDate: { type: String, trim: true },
//     referralDate: { type: String, trim: true },
//     referralNotes: { type: String, trim: true },

//     // ===== Special Offers (Discount) - Keeping for legacy, but now stored in offers =====
//     discountFees: { type: Number, default: 0 },
//     discountFeesType: { type: String, enum: ['%', '₹'], default: '%' },
//     discountLab: { type: Number, default: 0 },
//     discountLabType: { type: String, enum: ['%', '₹'], default: '%' },
//     discountPharmacy: { type: Number, default: 0 },
//     discountPharmacyType: { type: String, enum: ['%', '₹'], default: '%' },

//     // ===== Payment QR (base64 — HEAVY field, list me kabhi nahi bhejte) =====
//     paymentQrImage: { type: String, default: "" },
//     // Chhota flag: list me sirf ye jaata hai, image click par alag endpoint se aati hai
//     hasPaymentQr: { type: Boolean, default: false },

//     // ===== Offers Array (Discounts will be stored here) =====
//     offers: [
//       {
//         offerName: { type: String, default: "" },
//         offerAmount: { type: Number, default: 0 },
//         offerUnit: { type: String, enum: ['%', '₹'], default: '₹' }
//       }
//     ],

//     status: { type: String, enum: ['active', 'inactive'], default: 'active' },
//   },
//   { timestamps: true }
// );

// // ==================== hasPaymentQr AUTO-SYNC (controller change ki zaroorat nahi) ====================
// ReferralContactSchema.pre('save', function (next) {
//   if (this.isModified('paymentQrImage')) {
//     this.hasPaymentQr = !!(this.paymentQrImage && this.paymentQrImage.length);
//   }
//   next();
// });

// function syncQrFlagOnUpdate(next) {
//   const update = this.getUpdate();
//   if (update && !Array.isArray(update)) {
//     const set = update.$set || update;
//     if (Object.prototype.hasOwnProperty.call(set, 'paymentQrImage')) {
//       this.set({ hasPaymentQr: !!(set.paymentQrImage && String(set.paymentQrImage).length) });
//     }
//   }
//   next();
// }
// ReferralContactSchema.pre('findOneAndUpdate', syncQrFlagOnUpdate);
// ReferralContactSchema.pre('updateOne', syncQrFlagOnUpdate);

// // ==================== PERFORMANCE INDEXES ====================
// // List query: filter by type + sort by createdAt
// ReferralContactSchema.index({ referralType: 1, createdAt: -1 });

// // Status filter
// ReferralContactSchema.index({ referralType: 1, status: 1, createdAt: -1 });

// // Search (name/phone) — regex queries ke liye
// ReferralContactSchema.index({ customerName: 1 });
// ReferralContactSchema.index({ doctorName: 1 });
// ReferralContactSchema.index({ customerPhone: 1 });
// ReferralContactSchema.index({ doctorPhone: 1 });

// // Search (org / address / specialization) — controller in fields par bhi search karta hai
// ReferralContactSchema.index({ customerOrganization: 1 });
// ReferralContactSchema.index({ customerAddress: 1 });
// ReferralContactSchema.index({ doctorOrganization: 1 });
// ReferralContactSchema.index({ doctorSpecialization: 1 });

// // Stats aggregation ke liye
// ReferralContactSchema.index({ referralType: 1, status: 1 });

// module.exports = mongoose.model('ReferralContact', ReferralContactSchema);






// // models/ReferralContact.js
// const mongoose = require('mongoose');

// const ReferralContactSchema = new mongoose.Schema(
//   {
//     referralType: { type: String, enum: ['customer', 'doctor'], default: 'customer' },

//     // ===== Customer fields =====
//     customerName: { type: String, trim: true },
//     customerPhone: { type: String, trim: true },
//     customerAddress: { type: String, trim: true },
//     customerOrganization: { type: String, trim: true },

//     // ===== Doctor fields =====
//     doctorName: { type: String, trim: true },
//     doctorOrganization: { type: String, trim: true },
//     doctorPhone: { type: String, trim: true },
//     doctorSpecialization: { type: String, trim: true },
//     doctorAddress: { type: String, trim: true },

//     // ===== Commission fields =====
//     serviceCommission: { type: Number, default: 0 },
//     serviceCommissionType: { type: String, enum: ['%', '₹'], default: '%' },
//     pharmacyCommission: { type: Number, default: 0 },
//     pharmacyCommissionType: { type: String, enum: ['%', '₹'], default: '%' },
//     labCommission: { type: Number, default: 0 },
//     labCommissionType: { type: String, enum: ['%', '₹'], default: '%' },
//     feesCommission: { type: Number, default: 0 },
//     feesCommissionType: { type: String, enum: ['%', '₹'], default: '%' },
//     totalCommission: { type: Number, default: 0 },

//     // ===== Consultation Fee (₹ only) =====
//     consultationFee: { type: Number, default: 0, min: 0 },

//     // ===== Services =====
//     services: [
//       {
//         name:  { type: String, trim: true, default: "" },
//         price: { type: Number, default: 0, min: 0 }
//       }
//     ],

//     // ===== Common fields =====
//     onboardDate: { type: String, trim: true },
//     referralDate: { type: String, trim: true },
//     referralNotes: { type: String, trim: true },

//     // ===== Special Offers (Discount) - Keeping for legacy, but now stored in offers =====
//     discountFees: { type: Number, default: 0 },
//     discountFeesType: { type: String, enum: ['%', '₹'], default: '%' },
//     discountLab: { type: Number, default: 0 },
//     discountLabType: { type: String, enum: ['%', '₹'], default: '%' },
//     discountPharmacy: { type: Number, default: 0 },
//     discountPharmacyType: { type: String, enum: ['%', '₹'], default: '%' },

//     // ===== Payment QR (base64 — HEAVY field, list me kabhi nahi bhejte) =====
//     paymentQrImage: { type: String, default: "" },
//     // Chhota flag: list me sirf ye jaata hai, image click par alag endpoint se aati hai
//     hasPaymentQr: { type: Boolean, default: false },

//     // ===== Offers Array (Discounts will be stored here) =====
//     offers: [
//       {
//         offerName: { type: String, default: "" },
//         offerAmount: { type: Number, default: 0 },
//         offerUnit: { type: String, enum: ['%', '₹'], default: '₹' }
//       }
//     ],

//     status: { type: String, enum: ['active', 'inactive'], default: 'active' },
//   },
//   { timestamps: true }
// );

// // ==================== hasPaymentQr AUTO-SYNC (controller change ki zaroorat nahi) ====================
// ReferralContactSchema.pre('save', function (next) {
//   if (this.isModified('paymentQrImage')) {
//     this.hasPaymentQr = !!(this.paymentQrImage && this.paymentQrImage.length);
//   }
//   next();
// });

// function syncQrFlagOnUpdate(next) {
//   const update = this.getUpdate();
//   if (update && !Array.isArray(update)) {
//     const set = update.$set || update;
//     if (Object.prototype.hasOwnProperty.call(set, 'paymentQrImage')) {
//       this.set({ hasPaymentQr: !!(set.paymentQrImage && String(set.paymentQrImage).length) });
//     }
//   }
//   next();
// }
// ReferralContactSchema.pre('findOneAndUpdate', syncQrFlagOnUpdate);
// ReferralContactSchema.pre('updateOne', syncQrFlagOnUpdate);

// // ==================== PERFORMANCE INDEXES ====================
// // List query: filter by type + sort by createdAt
// ReferralContactSchema.index({ referralType: 1, createdAt: -1 });

// // Status filter
// ReferralContactSchema.index({ referralType: 1, status: 1, createdAt: -1 });

// // Search (name/phone) — regex queries ke liye
// ReferralContactSchema.index({ customerName: 1 });
// ReferralContactSchema.index({ doctorName: 1 });
// ReferralContactSchema.index({ customerPhone: 1 });
// ReferralContactSchema.index({ doctorPhone: 1 });

// // Search (org / address / specialization) — controller in fields par bhi search karta hai
// ReferralContactSchema.index({ customerOrganization: 1 });
// ReferralContactSchema.index({ customerAddress: 1 });
// ReferralContactSchema.index({ doctorOrganization: 1 });
// ReferralContactSchema.index({ doctorSpecialization: 1 });

// // Stats aggregation ke liye
// ReferralContactSchema.index({ referralType: 1, status: 1 });

// module.exports = mongoose.model('ReferralContact', ReferralContactSchema);






// models/ReferralContact.js
const mongoose = require('mongoose');

const ReferralContactSchema = new mongoose.Schema(
  {
    // ✅ NEW — every referral belongs to exactly one client
    clientId: { type: String, required: true, index: true, trim: true },

    referralType: { type: String, enum: ['customer', 'doctor'], default: 'customer' },

    // ===== Customer fields =====
    customerName: { type: String, trim: true },
    customerPhone: { type: String, trim: true },
    customerAddress: { type: String, trim: true },
    customerOrganization: { type: String, trim: true },

    // ===== Doctor fields =====
    doctorName: { type: String, trim: true },
    doctorOrganization: { type: String, trim: true },
    doctorPhone: { type: String, trim: true },
    doctorSpecialization: { type: String, trim: true },
    doctorAddress: { type: String, trim: true },

    // ===== Commission fields =====
    serviceCommission: { type: Number, default: 0 },
    serviceCommissionType: { type: String, enum: ['%', '₹'], default: '%' },
    pharmacyCommission: { type: Number, default: 0 },
    pharmacyCommissionType: { type: String, enum: ['%', '₹'], default: '%' },
    labCommission: { type: Number, default: 0 },
    labCommissionType: { type: String, enum: ['%', '₹'], default: '%' },
    feesCommission: { type: Number, default: 0 },
    feesCommissionType: { type: String, enum: ['%', '₹'], default: '%' },
    totalCommission: { type: Number, default: 0 },

    // ===== Consultation Fee (₹ only) =====
    consultationFee: { type: Number, default: 0, min: 0 },

    // ===== Services =====
    services: [
      {
        name:  { type: String, trim: true, default: "" },
        price: { type: Number, default: 0, min: 0 }
      }
    ],

    // ===== Common fields =====
    onboardDate: { type: String, trim: true },
    referralDate: { type: String, trim: true },
    referralNotes: { type: String, trim: true },

    // ===== Special Offers (Discount) - legacy =====
    discountFees: { type: Number, default: 0 },
    discountFeesType: { type: String, enum: ['%', '₹'], default: '%' },
    discountLab: { type: Number, default: 0 },
    discountLabType: { type: String, enum: ['%', '₹'], default: '%' },
    discountPharmacy: { type: Number, default: 0 },
    discountPharmacyType: { type: String, enum: ['%', '₹'], default: '%' },

    // ===== Payment QR =====
    paymentQrImage: { type: String, default: "" },
    hasPaymentQr: { type: Boolean, default: false },

    // ===== Offers Array =====
    offers: [
      {
        offerName: { type: String, default: "" },
        offerAmount: { type: Number, default: 0 },
        offerUnit: { type: String, enum: ['%', '₹'], default: '₹' }
      }
    ],

    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  { timestamps: true }
);

// ==================== hasPaymentQr AUTO-SYNC ====================
ReferralContactSchema.pre('save', function (next) {
  if (this.isModified('paymentQrImage')) {
    this.hasPaymentQr = !!(this.paymentQrImage && this.paymentQrImage.length);
  }
  next();
});

function syncQrFlagOnUpdate(next) {
  const update = this.getUpdate();
  if (update && !Array.isArray(update)) {
    const set = update.$set || update;
    if (Object.prototype.hasOwnProperty.call(set, 'paymentQrImage')) {
      this.set({ hasPaymentQr: !!(set.paymentQrImage && String(set.paymentQrImage).length) });
    }
  }
  next();
}
ReferralContactSchema.pre('findOneAndUpdate', syncQrFlagOnUpdate);
ReferralContactSchema.pre('updateOne', syncQrFlagOnUpdate);

// ==================== PERFORMANCE INDEXES ====================
ReferralContactSchema.index({ clientId: 1, referralType: 1, createdAt: -1 });
ReferralContactSchema.index({ clientId: 1, referralType: 1, status: 1, createdAt: -1 });
ReferralContactSchema.index({ clientId: 1, referralType: 1, status: 1 });
ReferralContactSchema.index({ clientId: 1, customerName: 1 });
ReferralContactSchema.index({ clientId: 1, doctorName: 1 });
ReferralContactSchema.index({ clientId: 1, customerPhone: 1 });
ReferralContactSchema.index({ clientId: 1, doctorPhone: 1 });
ReferralContactSchema.index({ clientId: 1, customerOrganization: 1 });
ReferralContactSchema.index({ clientId: 1, customerAddress: 1 });
ReferralContactSchema.index({ clientId: 1, doctorOrganization: 1 });
ReferralContactSchema.index({ clientId: 1, doctorSpecialization: 1 });

module.exports = mongoose.model('ReferralContact', ReferralContactSchema);