const Expense = require("../models/Expense");
const GlobalSetting = require("../models/GlobalSetting");
const Employee = require("../models/Employee"); // ✅ Import Employee model
const ExpenseCategory = require("../models/ExpenseCategory");
const OtherExpense = require("../models/OtherExpense"); // ✅ Import OtherExpense model

// ➕ Add a new expense
exports.addExpense = async (req, res) => {
    try {
        const {
            employeeId, purpose, date, km,
            outcome, orderValue, upsellValue, remark, stops
        } = req.body;

        if (!employeeId || !purpose || !date || !km) {
            return res.status(400).json({
                success: false,
                message: "Required fields missing: employeeId, purpose, date, km"
            });
        }

        // 🔍 Fetch Current KM Rate
        let rateSetting = await GlobalSetting.findOne({ key: "kmRate" });
        let currentRate = rateSetting ? Number(rateSetting.value) : 10;

        const rateApplied = currentRate;
        let finalKm = Number(km) || 0;
        let totalAmount = (finalKm * rateApplied).toFixed(2);
        let finalOutcome = outcome;
        let finalOrderValue = Number(orderValue) || 0;
        let finalUpsellValue = Number(upsellValue) || 0;

        if (stops && Array.isArray(stops) && stops.length > 0) {
            finalOrderValue = stops.reduce((sum, stop) => sum + (Number(stop.orderValue) || 0), 0);
            finalUpsellValue = stops.reduce((sum, stop) => sum + (Number(stop.upsellValue) || 0), 0);
            const stopsTotalKm = stops.reduce((sum, stop) => sum + (Number(stop.km) || 0), 0);
            if (stopsTotalKm > 0) {
                finalKm = stopsTotalKm;
                totalAmount = (finalKm * rateApplied).toFixed(2);
            }
        }

        const newExpense = new Expense({
            employeeId,
            purpose,
            date: new Date(date),
            km: finalKm,
            rateApplied,
            totalAmount: Number(totalAmount),
            outcome: finalOutcome,
            orderValue: finalOrderValue,
            upsellValue: finalUpsellValue,
            remark,
            stops: stops && Array.isArray(stops) ? stops : []
        });

        await newExpense.save();

        // ✅ Manually fetch employee details
        const employee = await Employee.findOne({ employeeId });

        const expenseWithDetails = {
            ...newExpense.toObject(),
            employeeDetails: employee || null
        };

        res.status(201).json({
            success: true,
            message: "Expense recorded successfully",
            expense: expenseWithDetails
        });
    } catch (error) {
        console.error("Add expense error:", error);
        res.status(500).json({
            success: false,
            message: "Server error",
            error: error.message
        });
    }
};

// 📋 Get my expenses (with server-side stats for cards)
exports.getMyExpenses = async (req, res) => {
    try {
        const { employeeId } = req.query;

        if (!employeeId) {
            return res.status(400).json({
                success: false,
                message: "employeeId is required"
            });
        }

        // 1️⃣ Fetch expenses + employee details
        const expenses = await Expense.find({ employeeId }).sort({ date: -1 });
        const employee = await Employee.findOne({ employeeId });

        const expensesWithDetails = expenses.map(exp => ({
            ...exp.toObject(),
            employeeDetails: employee || null
        }));

        // 2️⃣ Current KM rate
        const rateSetting = await GlobalSetting.findOne({ key: "kmRate" });
        const rate = rateSetting ? Number(rateSetting.value) : 10;

        // 3️⃣ ✅ Compute ALL card values on the server
        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();

        let totalClaims = 0;
        let totalDistance = 0;
        let totalAmount = 0;
        let monthlyClaims = 0;
        let monthlyAmount = 0;
        let monthlyDistance = 0;
        let pendingClaims = 0;
        let approvedClaims = 0;
        let rejectedClaims = 0;
        let approvedAmount = 0;
        let pendingAmount = 0;
        let rejectedAmount = 0;
        let totalOrderValue = 0;
        let totalUpsellValue = 0;
        let totalStops = 0;

        expenses.forEach((exp) => {
            const km = Number(exp.km) || 0;
            const amount = Number(exp.totalAmount) || 0;

            totalClaims += 1;
            totalDistance += km;
            totalAmount += amount;
            totalStops += Array.isArray(exp.stops) ? exp.stops.length : 0;

            totalOrderValue += Number(exp.orderValue) || 0;
            totalUpsellValue += Number(exp.upsellValue) || 0;

            // Status-wise split
            const status = exp.status || "Pending";
            if (status === "Approved") {
                approvedClaims += 1;
                approvedAmount += amount;
            } else if (status === "Rejected") {
                rejectedClaims += 1;
                rejectedAmount += amount;
            } else {
                pendingClaims += 1;
                pendingAmount += amount;
            }

            // Current-month bucket
            if (exp.date) {
                const d = new Date(exp.date);
                if (
                    d.getMonth() === currentMonth &&
                    d.getFullYear() === currentYear
                ) {
                    monthlyClaims += 1;
                    monthlyAmount += amount;
                    monthlyDistance += km;
                }
            }
        });

        const stats = {
            totalClaims,
            totalDistance: Number(totalDistance.toFixed(2)),
            totalAmount: Number(totalAmount.toFixed(2)),

            monthlyClaims,
            monthlyAmount: Number(monthlyAmount.toFixed(2)),
            monthlyDistance: Number(monthlyDistance.toFixed(2)),

            pendingClaims,
            approvedClaims,
            rejectedClaims,
            pendingAmount: Number(pendingAmount.toFixed(2)),
            approvedAmount: Number(approvedAmount.toFixed(2)),
            rejectedAmount: Number(rejectedAmount.toFixed(2)),

            totalOrderValue: Number(totalOrderValue.toFixed(2)),
            totalUpsellValue: Number(totalUpsellValue.toFixed(2)),
            totalStops,
            avgClaimAmount: totalClaims
                ? Number((totalAmount / totalClaims).toFixed(2))
                : 0
        };

        // 4️⃣ Send everything together
        res.status(200).json({
            success: true,
            data: expensesWithDetails, // list for table
            stats,                     // 👈 cards consume this
            rate                       // 👈 hero pill rate
        });

    } catch (error) {
        console.error("Get my expenses error:", error);
        res.status(500).json({
            success: false,
            message: "Server error",
            error: error.message
        });
    }
};


// 📊 Get all expenses (Admin view) - clientId filter via Employee lookup
exports.getAllExpenses = async (req, res) => {
    try {
        const { month, clientId } = req.query;

        // ✅ clientId required
        if (!clientId || String(clientId).trim() === "") {
            return res.status(400).json({
                success: false,
                message: "clientId is required"
            });
        }

        const normalizedClientId = String(clientId).trim().toUpperCase();

        // 1️⃣ Us client ke saare employees nikaalo
        const clientEmployees = await Employee.find({
            clientId: normalizedClientId
        }).select("employeeId").lean();

        const employeeIds = clientEmployees
            .map(e => e.employeeId)
            .filter(Boolean);

        // Agar us client me koi employee hi nahi hai → empty response
        if (employeeIds.length === 0) {
            return res.status(200).json({
                success: true,
                clientId: normalizedClientId,
                data: [],
                stats: {
                    totalEmployees: 0,
                    totalVisits: 0,
                    totalDistance: 0,
                    totalReimbursement: 0,
                    todayTotal: 0
                }
            });
        }

        // 2️⃣ Expense query banao — sirf un employees ke expenses
        let query = {
            employeeId: { $in: employeeIds }
        };

        if (month) {
            const [year, monthNum] = month.split('-');
            const startDate = new Date(year, monthNum - 1, 1);
            const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

            query.date = {
                $gte: startDate,
                $lte: endDate
            };
        }

        const expenses = await Expense.find(query).sort({ date: -1 }).lean();

        // 3️⃣ Employee details attach karo (sirf us client ke employees se)
        const empMap = {};
        clientEmployees.forEach(e => {
            empMap[e.employeeId] = e;
        });

        // Full employee details fetch karo (optional — agar employeeDetails chahiye)
        const fullEmployees = await Employee.find({
            clientId: normalizedClientId
        }).lean();

        const fullEmpMap = {};
        fullEmployees.forEach(e => {
            fullEmpMap[e.employeeId] = e;
        });

        const expensesWithDetails = expenses.map(expense => ({
            ...expense,
            employeeDetails: fullEmpMap[expense.employeeId] || null
        }));

        // 4️⃣ Stats calculate karo
        const uniqueEmployees = new Set(expenses.map(e => e.employeeId));

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        let totalVisits = 0;
        let totalDistance = 0;
        let totalReimbursement = 0;
        let todayTotal = 0;

        expenses.forEach(exp => {
            totalVisits += 1;
            totalDistance += (exp.km || 0);
            totalReimbursement += (exp.totalAmount || 0);

            const expDate = new Date(exp.date);
            expDate.setHours(0, 0, 0, 0);
            if (expDate.getTime() === today.getTime()) {
                todayTotal += (exp.totalAmount || 0);
            }
        });

        const stats = {
            totalEmployees: uniqueEmployees.size,
            totalVisits: totalVisits,
            totalDistance: Number(totalDistance.toFixed(1)),
            totalReimbursement: totalReimbursement,
            todayTotal: todayTotal
        };

        res.status(200).json({
            success: true,
            clientId: normalizedClientId,
            data: expensesWithDetails,
            stats: stats
        });

    } catch (error) {
        console.error("Get all expenses error:", error);
        res.status(500).json({
            success: false,
            message: "Server error",
            error: error.message
        });
    }
};
// 🔍 Get current KM Rate
exports.getKmRate = async (req, res) => {
    try {
        const rateSetting = await GlobalSetting.findOne({ key: "kmRate" });
        const rate = rateSetting ? Number(rateSetting.value) : 10;

        res.status(200).json({
            success: true,
            rate: rate
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Error fetching rate",
            error: error.message
        });
    }
};

// ⚙️ Update global KM Rate
exports.updateKmRate = async (req, res) => {
    try {
        const { rate } = req.body;

        if (rate === undefined || isNaN(rate)) {
            return res.status(400).json({
                success: false,
                message: "Valid rate value is required"
            });
        }

        const updatedSetting = await GlobalSetting.findOneAndUpdate(
            { key: "kmRate" },
            { value: Number(rate) },
            { upsert: true, new: true }
        );

        res.status(200).json({
            success: true,
            message: "Global KM rate updated successfully",
            rate: updatedSetting.value
        });
    } catch (error) {
        console.error("Update global rate error:", error);
        res.status(500).json({
            success: false,
            message: "Server error",
            error: error.message
        });
    }
};

// ✏️ Update an expense - FINAL WORKING
exports.updateExpense = async (req, res) => {
    try {
        const { id } = req.params;
        const { purpose, date, km, outcome, orderValue, upsellValue, remark, stops } = req.body;

        console.log("========== UPDATE EXPENSE ==========");
        console.log("📌 ID:", id);
        console.log("📌 Body:", JSON.stringify(req.body, null, 2));

        // 1️⃣ Check if expense exists
        const existingExpense = await Expense.findById(id);
        if (!existingExpense) {
            console.log("❌ Expense not found");
            return res.status(404).json({
                success: false,
                message: "Expense not found"
            });
        }

        // 2️⃣ Get current KM rate
        const rateSetting = await GlobalSetting.findOne({ key: "kmRate" });
        const currentRate = rateSetting ? Number(rateSetting.value) : 10;

        // 3️⃣ Calculate values
        let finalKm = Number(km) || 0;
        let totalAmount = finalKm * currentRate;
        let finalOrderValue = Number(orderValue) || 0;
        let finalUpsellValue = Number(upsellValue) || 0;

        // 4️⃣ Handle stops
        if (Array.isArray(stops) && stops.length > 0) {
            finalOrderValue = stops.reduce((sum, stop) => sum + (Number(stop.orderValue) || 0), 0);
            finalUpsellValue = stops.reduce((sum, stop) => sum + (Number(stop.upsellValue) || 0), 0);
            const stopsTotalKm = stops.reduce((sum, stop) => sum + (Number(stop.km) || 0), 0);
            if (stopsTotalKm > 0) {
                finalKm = stopsTotalKm;
                totalAmount = finalKm * currentRate;
            }
        }

        // 5️⃣ Build update object
        const updateData = {
            purpose: purpose || existingExpense.purpose,
            date: date ? new Date(date) : existingExpense.date,
            km: finalKm,
            rateApplied: currentRate,
            totalAmount: Number(totalAmount.toFixed(2)),
            outcome: outcome || '',
            orderValue: finalOrderValue,
            upsellValue: finalUpsellValue,
            remark: remark || '',
            stops: Array.isArray(stops) ? stops : existingExpense.stops || []
        };

        console.log("📤 Update Data:", JSON.stringify(updateData, null, 2));

        // 6️⃣ ✅ UPDATE WITH findByIdAndUpdate
        const updatedExpense = await Expense.findByIdAndUpdate(
            id,
            updateData,
            {
                new: true,           // ✅ Returns updated document
                runValidators: true
            }
        );

        if (!updatedExpense) {
            return res.status(404).json({
                success: false,
                message: "Expense not found after update"
            });
        }

        console.log("✅ Updated Expense:", JSON.stringify(updatedExpense.toObject(), null, 2));

        // 7️⃣ Fetch employee details
        const employee = await Employee.findOne({ employeeId: updatedExpense.employeeId });

        const expenseWithDetails = {
            ...updatedExpense.toObject(),
            employeeDetails: employee || null
        };

        console.log("📤 Final Response:", JSON.stringify(expenseWithDetails, null, 2));

        res.status(200).json({
            success: true,
            message: "Expense updated successfully",
            expense: expenseWithDetails
        });

    } catch (error) {
        console.error("❌ Update error:", error);
        res.status(500).json({
            success: false,
            message: "Server error",
            error: error.message
        });
    }
};

// 🗑️ Delete an expense - ✅ FIXED
exports.deleteExpense = async (req, res) => {
    try {
        const { id } = req.params;
        const deletedExpense = await Expense.findByIdAndDelete(id);

        if (!deletedExpense) {
            return res.status(404).json({
                success: false,
                message: "Expense not found"
            });
        }

        // ✅ Manually fetch employee details
        const employee = await Employee.findOne({ employeeId: deletedExpense.employeeId });
        const expenseWithDetails = {
            ...deletedExpense.toObject(),
            employeeDetails: employee || null
        };

        res.status(200).json({
            success: true,
            message: "Expense deleted successfully",
            expense: expenseWithDetails
        });
    } catch (error) {
        console.error("Delete expense error:", error);
        res.status(500).json({
            success: false,
            message: "Server error",
            error: error.message
        });
    }
};




// ✅ NEW: Update Single Payment Status
exports.updatePaymentStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { paymentStatus } = req.body;

        if (!['Pending', 'Paid'].includes(paymentStatus)) {
            return res.status(400).json({ success: false, message: "Invalid payment status" });
        }

        const updatedExpense = await Expense.findByIdAndUpdate(id, { paymentStatus }, { new: true });
        if (!updatedExpense) return res.status(404).json({ success: false, message: "Expense not found" });

        res.status(200).json({ success: true, message: `Status updated to ${paymentStatus}`, data: updatedExpense });
    } catch (error) {
        res.status(500).json({ success: false, message: "Server error", error: error.message });
    }
};

// ✅ NEW: Bulk Update Payment Status
exports.updateBulkPaymentStatus = async (req, res) => {
    try {
        const { expenseIds, paymentStatus } = req.body;

        if (!expenseIds || !Array.isArray(expenseIds) || expenseIds.length === 0) {
            return res.status(400).json({ success: false, message: "expenseIds array is required" });
        }
        if (!['Pending', 'Paid'].includes(paymentStatus)) {
            return res.status(400).json({ success: false, message: "Invalid payment status" });
        }

        const result = await Expense.updateMany(
            { _id: { $in: expenseIds } },
            { $set: { paymentStatus } }
        );

        res.status(200).json({ success: true, message: `${result.modifiedCount} records updated to ${paymentStatus}`, modifiedCount: result.modifiedCount });
    } catch (error) {
        res.status(500).json({ success: false, message: "Server error", error: error.message });
    }
};



// ➕ Add a new category
exports.addCategory = async (req, res) => {
    try {
        const { name, color, clientId } = req.body; // ✅ body se lo

        // ✅ clientId required
        if (!clientId || String(clientId).trim() === "") {
            return res.status(400).json({
                success: false,
                message: "clientId is required"
            });
        }

        const normalizedClientId = String(clientId).trim().toUpperCase();

        if (!name) {
            return res.status(400).json({ success: false, message: "Category name is required" });
        }

        // ✅ Check if category already exists for THIS client (case-insensitive)
        const existingCategory = await ExpenseCategory.findOne({
            clientId: normalizedClientId,
            name: { $regex: new RegExp(`^${name}$`, "i") }
        });

        if (existingCategory) {
            return res.status(400).json({ success: false, message: "Category already exists" });
        }

        const newCategory = new ExpenseCategory({
            name: name.trim(),
            color: color || "#3b82f6",
            clientId: normalizedClientId   // ✅ clientId save karo
        });

        await newCategory.save();

        res.status(201).json({
            success: true,
            message: "Category created successfully",
            data: newCategory
        });
    } catch (error) {
        console.error("Add Category Error:", error);
        res.status(500).json({ success: false, message: "Server error", error: error.message });
    }
};

// 📊 Get all categories
exports.getAllCategories = async (req, res) => {
    try {
        const { clientId } = req.query;

        // ✅ clientId required
        if (!clientId || String(clientId).trim() === "") {
            return res.status(400).json({
                success: false,
                message: "clientId is required"
            });
        }

        const normalizedClientId = String(clientId).trim().toUpperCase();

        const categories = await ExpenseCategory.find({
            clientId: normalizedClientId
        }).sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            clientId: normalizedClientId,
            data: categories
        });
    } catch (error) {
        console.error("Get Categories Error:", error);
        res.status(500).json({ success: false, message: "Server error", error: error.message });
    }
};
// ✏️ Update a category
exports.updateCategory = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, color } = req.body;

        const category = await ExpenseCategory.findById(id);
        if (!category) {
            return res.status(404).json({ success: false, message: "Category not found" });
        }

        // Check for duplicate name if name is being changed
        if (name && name.toLowerCase() !== category.name.toLowerCase()) {
            const existingCategory = await ExpenseCategory.findOne({ name: { $regex: new RegExp(`^${name}$`, "i") } });
            if (existingCategory) {
                return res.status(400).json({ success: false, message: "Category with this name already exists" });
            }
            category.name = name.trim();
        }

        if (color) category.color = color;

        await category.save();

        res.status(200).json({
            success: true,
            message: "Category updated successfully",
            data: category
        });
    } catch (error) {
        console.error("Update Category Error:", error);
        res.status(500).json({ success: false, message: "Server error", error: error.message });
    }
};

// 🗑️ Delete a category
exports.deleteCategory = async (req, res) => {
    try {
        const { id } = req.params;

        const category = await ExpenseCategory.findByIdAndDelete(id);
        if (!category) {
            return res.status(404).json({ success: false, message: "Category not found" });
        }

        res.status(200).json({
            success: true,
            message: "Category deleted successfully"
        });
    } catch (error) {
        console.error("Delete Category Error:", error);
        res.status(500).json({ success: false, message: "Server error", error: error.message });
    }
};



// Add Expense
exports.addOtherExpense = async (req, res) => {
    try {
        const { employeeId, category, expenseName, amount, reason, paymentMode, date } = req.body;

        const employee = await Employee.findOne({ employeeId });

        const newExpense = new OtherExpense({
            employeeId,
            employeeDetails: employee ? employee._id : null,
            category,
            expenseName,
            amount: Number(amount),
            reason,
            paymentMode,
            date: new Date(date)
        });

        await newExpense.save();
        res.status(201).json({ success: true, message: "Expense recorded", data: newExpense });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Get My Expenses (Employee Side)
exports.getMyOtherExpenses = async (req, res) => {
    try {
        const { employeeId } = req.query;
        const expenses = await OtherExpense.find({ employeeId }).sort({ createdAt: -1 });
        res.status(200).json({ success: true, data: expenses });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
// Get All Expenses (Admin Side)
exports.getAllOtherExpenses = async (req, res) => {
    try {
        const { clientId } = req.query;

        // ✅ clientId required
        if (!clientId || String(clientId).trim() === "") {
            return res.status(400).json({
                success: false,
                message: "clientId is required"
            });
        }

        const normalizedClientId = String(clientId).trim().toUpperCase();

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        // 1️⃣ Us client ke saare employees nikaalo
        const clientEmployees = await Employee.find({
            clientId: normalizedClientId
        }).select("employeeId name role").lean();

        const employeeIds = clientEmployees
            .map(e => e.employeeId)
            .filter(Boolean);

        // Agar us client me koi employee hi nahi hai → empty response
        if (employeeIds.length === 0) {
            return res.status(200).json({
                success: true,
                clientId: normalizedClientId,
                data: [],
                pagination: {
                    totalRecords: 0,
                    currentPage: page,
                    totalPages: 0
                }
            });
        }

        // 2️⃣ Employee map bana lo (O(1) lookup ke liye)
        const empMap = {};
        clientEmployees.forEach(e => {
            empMap[e.employeeId] = e;
        });

        // 3️⃣ Query — sirf un employees ke expenses
        const query = { employeeId: { $in: employeeIds } };

        const total = await OtherExpense.countDocuments(query);
        const expenses = await OtherExpense.find(query)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean();

        // 4️⃣ Employee details attach karo (already fetched — no extra DB call)
        const expensesWithDetails = expenses.map((expense) => ({
            ...expense,
            employeeDetails: empMap[expense.employeeId] || null
        }));

        res.status(200).json({
            success: true,
            clientId: normalizedClientId,
            data: expensesWithDetails,
            pagination: {
                totalRecords: total,
                currentPage: page,
                totalPages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        console.error("Get all other expenses error:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};
// Update Expense
exports.updateOtherExpense = async (req, res) => {
    try {
        const { id } = req.params;
        const updatedExpense = await OtherExpense.findByIdAndUpdate(id, req.body, { new: true });
        res.status(200).json({ success: true, data: updatedExpense });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Delete Expense
exports.deleteOtherExpense = async (req, res) => {
    try {
        const { id } = req.params;
        await OtherExpense.findByIdAndDelete(id);
        res.status(200).json({ success: true, message: "Deleted successfully" });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Update Payment Status (Admin side)
exports.updateOtherExpenseStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { paymentStatus } = req.body;

        const expense = await OtherExpense.findById(id);
        if (!expense) return res.status(404).json({ success: false, message: "Not found" });

        expense.paymentStatus = paymentStatus;
        expense.updatedAt = new Date();
        await expense.save();

        res.status(200).json({ success: true, data: expense });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};