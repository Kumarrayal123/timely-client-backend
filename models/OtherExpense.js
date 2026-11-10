const mongoose = require("mongoose");

const otherExpenseSchema = new mongoose.Schema({
    employeeId: {
        type: String,
    },
    employeeDetails: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Employee'
    },
    category: { 
        type: String, 
    },
    expenseName: { type: String,  },
    amount: { type: Number,  },
    reason: { type: String, },
    paymentMode: { 
        type: String, 
        enum: ['Cash', 'Online'], 
        required: true 
    },
    date: { type: Date, },
    paymentStatus: { 
        type: String, 
        enum: ['Pending', 'Submitted', 'Verified', 'Settled'], 
        default: 'Pending' 
    }
}, { timestamps: true });

module.exports = mongoose.model("OtherExpense", otherExpenseSchema);