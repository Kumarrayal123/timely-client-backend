const Expense = require("../models/Expense");
const GlobalSetting = require("../models/GlobalSetting");
const Employee = require("../models/Employee"); // ✅ Import Employee model
const ExpenseCategory = require("../models/ExpenseCategory");


// ➕ Add a new expense
exports.addExpense = async (req, res) => {
    try {
        const {
            employeeId, 
            category, 
            expenseName, 
            amount, 
            reason, 
            paymentMode,
            purpose, 
            date, 
            km,
            outcome, 
            orderValue, 
            upsellValue, 
            remark, 
            stops
        } = req.body;

        if (!employeeId || !date) {
            return res.status(400).json({
                success: false,
                message: "Required fields missing: employeeId, date"
            });
        }

        // 🔍 Fetch Current KM Rate
        let rateSetting = await GlobalSetting.findOne({ key: "kmRate" });
        let currentRate = rateSetting ? Number(rateSetting.value) : 10;

        const rateApplied = currentRate;
        let finalKm = Number(km) || 0;
        let totalAmount = Number(amount) || 0; // Default to manual amount
        let finalOutcome = outcome;
        let finalOrderValue = Number(orderValue) || 0;
        let finalUpsellValue = Number(upsellValue) || 0;

        // Only calculate KM & Stops if Category is Travel
        if (category === "Travel" || !category) {
            if (!purpose || !km) {
                 return res.status(400).json({
                    success: false,
                    message: "Required fields missing for Travel: purpose, km"
                });
            }

            totalAmount = (finalKm * rateApplied).toFixed(2);
            totalAmount = Number(totalAmount);

            if (stops && Array.isArray(stops) && stops.length > 0) {
                finalOrderValue = stops.reduce((sum, stop) => sum + (Number(stop.orderValue) || 0), 0);
                finalUpsellValue = stops.reduce((sum, stop) => sum + (Number(stop.upsellValue) || 0), 0);
                const stopsTotalKm = stops.reduce((sum, stop) => sum + (Number(stop.km) || 0), 0);
                if (stopsTotalKm > 0) {
                   finalKm = stopsTotalKm;
                   totalAmount = Number((finalKm * rateApplied).toFixed(2));
                }
            }
        } else {
             // Validation for Non-Travel
             if (!expenseName || !amount || !paymentMode) {
                return res.status(400).json({
                    success: false,
                    message: "Required fields missing for Non-Travel: expenseName, amount, paymentMode"
                });
             }
        }

        // Fetch Employee to link employeeDetails
        const employee = await Employee.findOne({ employeeId });

        const newExpense = new Expense({
            employeeId,
            employeeDetails: employee ? employee._id : null, // Linking ObjectId
            category: category || "Travel",
            expenseName: expenseName || purpose, 
            amount: Number(amount) || 0,
            reason: reason || "",
            paymentMode: paymentMode || "",
            
            purpose: purpose || expenseName,
            date: new Date(date),
            km: category === "Travel" || !category ? finalKm : 0,
            rateApplied: category === "Travel" || !category ? rateApplied : 0,
            totalAmount: totalAmount,
            outcome: finalOutcome,
            orderValue: finalOrderValue,
            upsellValue: finalUpsellValue,
            remark: remark || "",
            stops: (category === "Travel" || !category) && stops && Array.isArray(stops) ? stops : []
        });

        await newExpense.save();

        // Return with populated details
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



// 📊 Get all expenses (Admin view) - OPTIMIZED WITH PAGINATION & LIMITED FIELDS
exports.getAllExpenses = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        // Total count for pagination
        const totalExpenses = await Expense.countDocuments();

        // Fetch only required expenses (latest first)
        const expenses = await Expense.find()
            .sort({ createdAt: -1 }) // Latest records first
            .skip(skip)
            .limit(limit)
            .lean(); // Use lean for faster response

        // Fetch ONLY required employee fields (name, role, employeeId)
        const expensesWithDetails = await Promise.all(
            expenses.map(async (expense) => {
                const employee = await Employee.findOne({ employeeId: expense.employeeId })
                    .select('name role employeeId') // Only pick these fields
                    .lean();
                
                return {
                    ...expense,
                    employeeDetails: employee || null
                };
            })
        );

        res.status(200).json({
            success: true,
            data: expensesWithDetails,
            pagination: {
                totalRecords: totalExpenses,
                currentPage: page,
                totalPages: Math.ceil(totalExpenses / limit),
                hasNextPage: page < Math.ceil(totalExpenses / limit),
                hasPrevPage: page > 1
            }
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

// ✏️ Update an expense - UPDATED WITH CATEGORIES
exports.updateExpense = async (req, res) => {
    try {
        const { id } = req.params;
        const { 
            category, expenseName, amount, reason, paymentMode,
            purpose, date, km, outcome, orderValue, upsellValue, remark, stops 
        } = req.body;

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

        // 2️⃣ Determine Category
        const isTravel = (category || existingExpense.category) === "Travel";

        // 3️⃣ Base Update Object
        const updateData = {
            category: category || existingExpense.category,
            expenseName: expenseName || (isTravel ? purpose : existingExpense.expenseName),
            amount: isTravel ? 0 : Number(amount) || 0,
            reason: reason || existingExpense.reason,
            paymentMode: paymentMode || existingExpense.paymentMode,
            purpose: purpose || (isTravel ? existingExpense.purpose : expenseName),
            date: date ? new Date(date) : existingExpense.date,
            remark: remark || '',
        };

        // 4️⃣ Travel Specific Calculations
        if (isTravel) {
            const rateSetting = await GlobalSetting.findOne({ key: "kmRate" });
            const currentRate = rateSetting ? Number(rateSetting.value) : 10;

            let finalKm = Number(km) || 0;
            let totalAmount = finalKm * currentRate;
            let finalOrderValue = Number(orderValue) || 0;
            let finalUpsellValue = Number(upsellValue) || 0;

            if (Array.isArray(stops) && stops.length > 0) {
                finalOrderValue = stops.reduce((sum, stop) => sum + (Number(stop.orderValue) || 0), 0);
                finalUpsellValue = stops.reduce((sum, stop) => sum + (Number(stop.upsellValue) || 0), 0);
                const stopsTotalKm = stops.reduce((sum, stop) => sum + (Number(stop.km) || 0), 0);
                if (stopsTotalKm > 0) {
                    finalKm = stopsTotalKm;
                    totalAmount = finalKm * currentRate;
                }
            }

            updateData.km = finalKm;
            updateData.rateApplied = currentRate;
            updateData.totalAmount = Number(totalAmount.toFixed(2));
            updateData.outcome = outcome || '';
            updateData.orderValue = finalOrderValue;
            updateData.upsellValue = finalUpsellValue;
            updateData.stops = Array.isArray(stops) ? stops : existingExpense.stops || [];
        } else {
            // Non-Travel: Clear travel fields, set totalAmount = amount
            updateData.km = 0;
            updateData.rateApplied = 0;
            updateData.totalAmount = Number(amount) || 0;
            updateData.outcome = '';
            updateData.orderValue = 0;
            updateData.upsellValue = 0;
            updateData.stops = [];
        }

        console.log("📤 Update Data:", JSON.stringify(updateData, null, 2));

        // 5️⃣ UPDATE WITH findByIdAndUpdate
        const updatedExpense = await Expense.findByIdAndUpdate(
            id,
            updateData,
            { 
                new: true,           // Returns updated document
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

        // 6️⃣ Fetch employee details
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

        // 1. Expense ko find karo
        const expense = await Expense.findById(id);
        if (!expense) {
            return res.status(404).json({ success: false, message: "Expense not found" });
        }

        // 2. Status update karo
        expense.paymentStatus = paymentStatus;
        
        // 3. UPDATED AT ko manually current time par set karo (Mongoose timestamps true ho tab bhi safety ke liye)
        expense.updatedAt = new Date();

        // 4. Save karo
        const updatedExpense = await expense.save();

        // 5. Response bhejo
        res.status(200).json({ 
            success: true, 
            message: `Status updated to ${paymentStatus}`, 
            data: updatedExpense 
        });

    } catch (error) {
        console.error("Update Status Error:", error);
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
        const { name, color } = req.body;

        if (!name) {
            return res.status(400).json({ success: false, message: "Category name is required" });
        }

        // Check if category already exists (case-insensitive)
        const existingCategory = await ExpenseCategory.findOne({ name: { $regex: new RegExp(`^${name}$`, "i") } });
        if (existingCategory) {
            return res.status(400).json({ success: false, message: "Category already exists" });
        }

        const newCategory = new ExpenseCategory({
            name: name.trim(),
            color: color || "#3b82f6"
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
        const categories = await ExpenseCategory.find().sort({ createdAt: -1 });
        res.status(200).json({
            success: true,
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