// models/ReferralContact.js
const mongoose = require('mongoose');

const ReferralContactSchema = new mongoose.Schema(
  {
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

    // ===== Special Offers (Discount) - Keeping for legacy, but now stored in offers =====
    discountFees: { type: Number, default: 0 },
    discountFeesType: { type: String, enum: ['%', '₹'], default: '%' },
    discountLab: { type: Number, default: 0 },
    discountLabType: { type: String, enum: ['%', '₹'], default: '%' },
    discountPharmacy: { type: Number, default: 0 },
    discountPharmacyType: { type: String, enum: ['%', '₹'], default: '%' },


        paymentQrImage: { type: String, default: "" },

    // ===== Offers Array (Discounts will be stored here) =====
    offers: [
      {
        offerName: { type: String, default: "" },
        offerAmount: { type: Number, default: 0 },
        offerUnit: { type: String, enum: ['%', '₹'], default: '₹' } // ✅ Added offerUnit
      }
    ],

    status: { type: String, enum: ['active', 'inactive'], default: 'active' }
  },
  { timestamps: true }
);

module.exports = mongoose.model('ReferralContact', ReferralContactSchema);