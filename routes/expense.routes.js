const express = require("express");
const router = express.Router();
const {
    addExpense,
    getMyExpenses,
    getKmRate,
    updateKmRate,
    getAllExpenses,
    updateBulkPaymentStatus,
    updatePaymentStatus,
    updateExpense,
    deleteExpense,
    addCategory,
    getAllCategories,
    updateCategory,
    deleteCategory,
    addOtherExpense,
    getMyOtherExpenses,
    getAllOtherExpenses,
    updateOtherExpense,
    deleteOtherExpense,
    updateOtherExpenseStatus
} = require("../controller/expense.controller");

// ➕ Add a new expense
router.post("/add", addExpense);

// 📊 Get all expenses (Admin) - NOW SUPPORTS ?month=YYYY-MM
router.get("/all", getAllExpenses);

// 📋 Get expenses (usually for the logged-in employee via query or token)
router.get("/my", getMyExpenses);

// 🔍 Get current global KM rate
router.get("/rate", getKmRate);

// ⚙️ Update global KM rate
router.put("/rate", updateKmRate);

// ✅ Status update routes (Bulk pehle, Single baad mein)
router.put("/status/bulk", updateBulkPaymentStatus); 
router.put("/status/:id", updatePaymentStatus);

// Update Expense
router.put("/edit/:id", updateExpense); 

// 🗑️ Delete Expense (✅ FIXED ROUTE NAME to match frontend)
router.delete("/delete/:id", deleteExpense); 

// Add a category
router.post("/addexpensecategory", addCategory);

// Get all categories
router.get("/allexpensecategories", getAllCategories);

// Update a category
router.put("/updateexpensecategory/:id", updateCategory);

// Delete a category
router.delete("/deleteexpensecategory/:id", deleteCategory); 

router.post("/addotherexpense", addOtherExpense);
router.get("/myotherexpenses", getMyOtherExpenses);
router.get("/allotherexpenses", getAllOtherExpenses);
router.put("/updateotherexpense/:id", updateOtherExpense);
router.delete("/deleteotherexpense/:id", deleteOtherExpense);
router.put("/updateotherexpensestatus/:id", updateOtherExpenseStatus);

module.exports = router;