const mongoose = require("mongoose");

const expenseCategorySchema = new mongoose.Schema({
    name: {
        type: String,
    },
    color: {
        type: String,
        default: "#3b82f6" // Default Blue color
    },
     clientId: {
        type: String,
    }
}, { timestamps: true });

module.exports = mongoose.model("ExpenseCategory", expenseCategorySchema);