const mongoose = require("mongoose");

const expenseSchema = new mongoose.Schema({
    employeeId: {
        type: String,
        required: true,
        index: true
    },
    // Reference to Employee model
    employeeDetails: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Employee'
    },

    // New Fields for Categorized Expenses
    category: { 
        type: String, 
        required: true,
        default: "Travel"
    },
    expenseName: { type: String },
    amount: { type: Number }, // Manual amount for non-travel
    reason: { type: String }, // Reason for non-travel
    paymentMode: { 
        type: String, 
        enum: ['Cash', 'Online', ''], // Allowed values
        default: '' 
    },
    
    // Payment Status
    paymentStatus: { 
        type: String, 
        default: 'Pending' 
    },

    // Travel Specific Fields (Kept from original)
    purpose: { type: String }, 
    date: { type: Date, required: true },
    km: { type: Number, default: 0 },
    rateApplied: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true },
    outcome: { type: String },
    orderValue: { type: Number, default: 0 },
    upsellValue: { type: Number, default: 0 },
    remark: { type: String },
    stops: [
        {
            locationName: { type: String, required: true },
            outcome: { type: String },
            orderValue: { type: Number, default: 0 },
            upsellValue: { type: Number, default: 0 },
            km: { type: Number, default: 0 },
            amount: { type: Number, default: 0 }
        }
    ]
}, { timestamps: true });

module.exports = mongoose.model("Expense", expenseSchema);