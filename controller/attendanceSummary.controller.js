// const Attendance = require("../models/Attendance");
// const AttendanceSummary = require("../models/AttendanceSummary");
// const Employee = require("../models/Employee");
// const Leave = require("../models/Leave");
// const Shift = require("../models/Shift");

// /**
//  * 📌 Save Attendance Summary
//  */
// exports.saveSummary = async (req, res) => {
//   try {
//     const { summaries, fromDate, toDate, month } = req.body;

//     if (!summaries || !Array.isArray(summaries)) {
//       return res.status(400).json({ message: "Invalid summary data" });
//     }

//     // Remove old data for same month (optional)
//     if (month) {
//       await AttendanceSummary.deleteMany({ month });
//     }

//     const insertData = summaries.map((s) => ({
//       ...s,
//       fromDate,
//       toDate,
//       month,
//     }));

//     await AttendanceSummary.insertMany(insertData);

//     res.json({
//       message: "Summary saved successfully",
//       count: insertData.length,
//     });
//   } catch (err) {
//     res.status(500).json({ message: err.message });
//   }
// };

// /**
//  * 📌 Get Summary for Payroll
//  */
// exports.getSummary = async (req, res) => {
//   try {
//     const { month } = req.query;

//     const filter = month ? { month } : {};

//     const data = await AttendanceSummary.find(filter);

//     res.json({
//       count: data.length,
//       summary: data,
//     });
//   } catch (err) {
//     res.status(500).json({ message: err.message });
//   }
// };


// exports.calculateSummary = async (req, res) => {
//   try {
//     const { fromDate, toDate, month } = req.body;

//     // Build query based on filters
//     let query = {};

//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate)
//       };
//     } else if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     // Fetch all attendance records with filters
//     const attendanceRecords = await Attendance.find(query).sort({ checkInTime: -1 });

//     // Fetch all employees
//     const employees = await Employee.find({});

//     // Fetch approved leaves for the period
//     let leaveQuery = {};
//     if (fromDate && toDate) {
//       leaveQuery = {
//         status: 'approved',
//         $or: [
//           { startDate: { $gte: new Date(fromDate), $lte: new Date(toDate) } },
//           { endDate: { $gte: new Date(fromDate), $lte: new Date(toDate) } }
//         ]
//       };
//     } else if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59);

//       leaveQuery = {
//         status: 'approved',
//         $or: [
//           { startDate: { $gte: startDate, $lte: endDate } },
//           { endDate: { $gte: startDate, $lte: endDate } }
//         ]
//       };
//     }

//     const approvedLeaves = await Leave.find(leaveQuery);

//     // Generate summary
//     const summaryMap = {};

//     attendanceRecords.forEach((rec) => {
//       const id = rec.employeeId;
//       const checkInDate = new Date(rec.checkInTime);
//       const monthYear = checkInDate.toLocaleString('en-IN', { 
//         month: 'long', 
//         year: 'numeric' 
//       });

//       const employee = employees.find(
//         (e) => e.employeeId === id || e._id.toString() === id || e.empId === id
//       );

//       if (!summaryMap[id]) {
//         summaryMap[id] = {
//           employeeId: id,
//           name: employee?.name || employee?.fullName || "N/A",
//           presentDays: 0,
//           lateDays: 0,
//           onsiteDays: 0,
//           halfDayLeaves: 0,
//           fullDayLeaves: 0,
//           totalWorkingDays: 0,
//           month: monthYear,
//           // Salary calculation fields
//           shiftHours: employee?.shiftHours || 8,
//           salaryPerMonth: employee?.salaryPerMonth || 30000,
//           weekOffPerMonth: employee?.weekOffPerMonth || 0,
//           calculatedSalary: 0,
//           workingDays: 0,
//           halfDays: 0,
//           approvedLeaves: 0
//         };
//       }

//       const emp = summaryMap[id];

//       // Count present days only if check-in exists
//       if (rec.checkInTime) {
//         emp.presentDays += 1;
//       }

//       // Late calculation - check if check-in after 10:00 AM
//       const checkIn = new Date(rec.checkInTime);
//       const hours = checkIn.getHours();
//       const minutes = checkIn.getMinutes();
//       if (hours > 10 || (hours === 10 && minutes > 0)) {
//         emp.lateDays += 1;
//       }

//       // Onsite days
//       if (rec.onsite) {
//         emp.onsiteDays += 1;
//       }

//       // ✅ Calculate leaves based on totalHours
//       const totalHours = rec.totalHours || 0;

//       if (totalHours > 0) {
//         if (totalHours < 4) {
//           // Less than 4 hours = Full day leave
//           emp.fullDayLeaves += 1;
//         } else if (totalHours >= 4 && totalHours < 8) {
//           // 4 hours or more but less than 8 hours = Half day leave
//           emp.halfDayLeaves += 1;
//         }
//         // 8 hours or more = Full day work (no leave)
//       } else {
//         // If no hours recorded and no checkout, consider as full day leave
//         if (!rec.checkOutTime) {
//           emp.fullDayLeaves += 1;
//         }
//       }
//     });

//     // Count approved leaves for each employee
//     approvedLeaves.forEach((leave) => {
//       const employee = employees.find(
//         (e) => e.employeeId === leave.employeeId || e._id.toString() === leave.employeeId
//       );

//       if (employee && summaryMap[employee.employeeId]) {
//         summaryMap[employee.employeeId].approvedLeaves += leave.days || 1;
//       }
//     });

//     // Calculate total working days and salary
//     Object.values(summaryMap).forEach((emp) => {
//       // Calculate total days in month
//       const [monthName, year] = emp.month.split(' ');
//       const monthIndex = new Date(Date.parse(monthName + " 1, " + year)).getMonth();
//       const totalDaysInMonth = new Date(year, monthIndex + 1, 0).getDate();

//       // Calculate total working days in month (excluding weekends and week offs)
//       let totalWorkingDaysInMonth = 0;
//       for (let day = 1; day <= totalDaysInMonth; day++) {
//         const currentDate = new Date(year, monthIndex, day);
//         const dayOfWeek = currentDate.getDay();
//         // Count only weekdays (1-5 = Monday to Friday)
//         if (dayOfWeek >= 1 && dayOfWeek <= 5) {
//           totalWorkingDaysInMonth++;
//         }
//       }

//       // Adjust for week offs per month
//       totalWorkingDaysInMonth = Math.max(totalWorkingDaysInMonth - emp.weekOffPerMonth, 0);

//       // Calculate actual working days (present - leaves from attendance)
//       emp.workingDays = emp.presentDays - emp.fullDayLeaves - emp.halfDayLeaves;

//       // Adjust for approved leaves
//       const totalLeaves = emp.approvedLeaves + emp.fullDayLeaves;
//       emp.workingDays = Math.max(emp.workingDays - emp.approvedLeaves, 0);

//       emp.halfDays = emp.halfDayLeaves;

//       // Calculate total working days for display (with half days as 0.5)
//       emp.totalWorkingDays = emp.workingDays + (emp.halfDays * 0.5);
//       emp.totalWorkingDays = Math.max(emp.totalWorkingDays, 0);

//       // Calculate salary based on working days
//       const dailySalary = emp.salaryPerMonth / totalWorkingDaysInMonth;

//       // Calculate effective working days (full days + half days as 0.5)
//       const effectiveWorkingDays = emp.workingDays + (emp.halfDays * 0.5);

//       // Calculate final salary (considering total working days in month)
//       emp.calculatedSalary = Math.round((effectiveWorkingDays / totalWorkingDaysInMonth) * emp.salaryPerMonth);

//       // Ensure salary doesn't exceed monthly salary and is not negative
//       emp.calculatedSalary = Math.max(0, Math.min(emp.calculatedSalary, emp.salaryPerMonth));
//     });

//     const employeeSummary = Object.values(summaryMap);

//     res.json({
//       success: true,
//       summary: employeeSummary,
//       totalRecords: employeeSummary.length
//     });

//   } catch (error) {
//     console.error('Error calculating summary:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error calculating attendance summary',
//       error: error.message
//     });
//   }
// };
// // exports.calculateSummary = async (req, res) => {
//   try {
//     const { fromDate, toDate, month } = req.body;

//     // Build query based on filters
//     let query = {};

//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate)
//       };
//     } else if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     // Fetch attendance records
//     const attendanceRecords = await Attendance.find(query).sort({ checkInTime: -1 });
//     const employees = await Employee.find({});

//     // Generate summary
//     const summaryMap = {};

//     attendanceRecords.forEach((rec) => {
//       const id = rec.employeeId;
//       const checkInDate = new Date(rec.checkInTime);
//       const monthYear = checkInDate.toLocaleString('en-IN', { 
//         month: 'long', 
//         year: 'numeric' 
//       });

//       const employee = employees.find(
//         (e) => e.employeeId === id || e._id.toString() === id || e.empId === id
//       );

//       if (!summaryMap[id]) {
//         summaryMap[id] = {
//           employeeId: id,
//           name: employee?.name || employee?.fullName || "N/A",
//           presentDays: 0,
//           lateDays: 0,
//           onsiteDays: 0,
//           halfDayLeaves: 0,
//           fullDayLeaves: 0,
//           totalWorkingDays: 0,
//           month: monthYear,
//           shiftHours: employee?.shiftHours || 8,
//           salaryPerMonth: employee?.salaryPerMonth || 30000,
//           calculatedSalary: 0,
//           workingDays: 0,
//           halfDays: 0
//         };
//       }

//       const emp = summaryMap[id];

//       if (rec.checkInTime) emp.presentDays += 1;

//       const checkIn = new Date(rec.checkInTime);
//       const hours = checkIn.getHours();
//       const minutes = checkIn.getMinutes();

//       if (hours > 10 || (hours === 10 && minutes > 0)) emp.lateDays += 1;

//       if (rec.onsite) emp.onsiteDays += 1;

//       if (rec.checkInTime && rec.checkOutTime) {
//         const checkOut = new Date(rec.checkOutTime);
//         const diffHrs = (checkOut - checkIn) / (1000 * 60 * 60);

//         if (diffHrs < 4) {
//           emp.fullDayLeaves += 1;
//         } else if (diffHrs < 8.8) {
//           emp.halfDayLeaves += 1;
//         }
//       }
//     });

//     // Calculate totals and salary
//     Object.values(summaryMap).forEach((emp) => {
//       emp.workingDays = emp.presentDays - emp.fullDayLeaves - emp.halfDayLeaves;
//       emp.halfDays = emp.halfDayLeaves;
//       emp.totalWorkingDays = emp.presentDays - (emp.fullDayLeaves + emp.halfDayLeaves / 2);
//       emp.totalWorkingDays = Math.max(emp.totalWorkingDays, 0);

//       const totalWorkingDaysInMonth = 22;
//       const dailySalary = emp.salaryPerMonth / totalWorkingDaysInMonth;

//       const effectiveWorkingDays = emp.workingDays + (emp.halfDays * 0.5);
//       emp.calculatedSalary = Math.round(effectiveWorkingDays * dailySalary);
//       emp.calculatedSalary = Math.min(emp.calculatedSalary, emp.salaryPerMonth);
//     });

//     // Convert summary to array
//     let employeeSummary = Object.values(summaryMap);

//     // ⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐
//     // ⭐ ADDING YOUR REQUESTED FILTER HERE ⭐
//     // ⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐
//     const employeeId = req.query.employeeId;

//     if (employeeId) {
//       employeeSummary = employeeSummary.filter(
//         (e) => e.employeeId == employeeId
//       );
//     }
//     // ⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐⭐

//     // Final Response
//     res.json({
//       success: true,
//       summary: employeeSummary,
//       totalRecords: employeeSummary.length
//     });

//   } catch (error) {
//     console.error('Error calculating summary:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error calculating attendance summary',
//       error: error.message
//     });
//   }
// };


// const Attendance = require("../models/Attendance");
// const AttendanceSummary = require("../models/AttendanceSummary");
// const Employee = require("../models/Employee");
// const Leave = require("../models/Leave");

// /**
//  * 📌 Get All Attendance Records with Filters
//  */
// exports.getAllAttendance = async (req, res) => {
//   try {
//     const { fromDate, toDate, month, employeeId } = req.query;

//     let query = {};

//     // Date range filter
//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + 'T23:59:59.999Z')
//       };
//     }

//     // Month filter
//     if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     // Employee filter
//     if (employeeId) {
//       query.employeeId = employeeId;
//     }

//     const records = await Attendance.find(query)
//       .sort({ checkInTime: -1 })
//       .lean();

//     res.json({
//       success: true,
//       records: records,
//       count: records.length
//     });

//   } catch (error) {
//     console.error('❌ Error fetching attendance:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching attendance records',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Update Attendance Record (Hours, Region, Comment) - FIXED VERSION
//  */
// exports.updateAttendance = async (req, res) => {
//   try {
//     const { attendanceId, hours, region, reason } = req.body;

//     console.log('📝 Update request received:', { attendanceId, hours, region, reason });

//     if (!attendanceId) {
//       return res.status(400).json({
//         success: false,
//         message: 'Attendance ID is required'
//       });
//     }

//     if (hours === undefined && !region && !reason) {
//       return res.status(400).json({
//         success: false,
//         message: 'At least one field (hours, region, or reason) is required to update'
//       });
//     }

//     const updateData = {};
//     if (hours !== undefined) updateData.totalHours = parseFloat(hours);
//     if (region !== undefined) updateData.region = region;
//     if (reason !== undefined) {
//       updateData.reason = reason;
//       updateData.comment = reason; // Also update comment field for compatibility
//     }

//     // Recalculate day type based on new hours
//     if (hours !== undefined) {
//       const calculatedDayType = calculateDayType(parseFloat(hours));
//       updateData.dayType = calculatedDayType;
//     }

//     console.log('🔄 Update data:', updateData);

//     const updatedRecord = await Attendance.findByIdAndUpdate(
//       attendanceId,
//       updateData,
//       { new: true, runValidators: true }
//     );

//     if (!updatedRecord) {
//       return res.status(404).json({
//         success: false,
//         message: 'Attendance record not found'
//       });
//     }

//     console.log('✅ Attendance record updated:', {
//       id: attendanceId,
//       hours: hours,
//       region: region,
//       reason: reason,
//       dayType: updatedRecord.dayType
//     });

//     res.json({
//       success: true,
//       message: 'Attendance record updated successfully',
//       record: updatedRecord
//     });

//   } catch (error) {
//     console.error('❌ Error updating attendance:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error updating attendance record',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Save Attendance Summary
//  */
// exports.saveSummary = async (req, res) => {
//   try {
//     const { summaries, fromDate, toDate, month } = req.body;

//     if (!summaries || !Array.isArray(summaries)) {
//       return res.status(400).json({ 
//         success: false,
//         message: "Invalid summary data" 
//       });
//     }

//     console.log('💾 Saving summary for:', {
//       month,
//       fromDate,
//       toDate,
//       employeeCount: summaries.length
//     });

//     // Remove existing summaries for the same period
//     let deleteQuery = {};
//     if (month) {
//       deleteQuery.month = month;
//     } else if (fromDate && toDate) {
//       deleteQuery.fromDate = fromDate;
//       deleteQuery.toDate = toDate;
//     }

//     if (Object.keys(deleteQuery).length > 0) {
//       await AttendanceSummary.deleteMany(deleteQuery);
//       console.log('🗑️ Cleared existing summaries for period');
//     }

//     // Prepare data for insertion
//     const insertData = summaries.map((summary) => ({
//       employeeId: summary.employeeId,
//       name: summary.name,
//       month: summary.month,
//       presentDays: summary.presentDays || 0,
//       lateDays: summary.lateDays || 0,
//       onsiteDays: summary.onsiteDays || 0,
//       halfDayLeaves: summary.halfDayLeaves || 0,
//       fullDayLeaves: summary.fullDayLeaves || 0,
//       totalWorkingDays: summary.totalWorkingDays || 0,
//       fromDate: fromDate || null,
//       toDate: toDate || null,
//       calculatedSalary: summary.calculatedSalary || 0,
//       workingDays: summary.workingDays || 0,
//       createdAt: new Date()
//     }));

//     const result = await AttendanceSummary.insertMany(insertData);

//     console.log('✅ Summary saved successfully:', result.length, 'records');

//     res.json({
//       success: true,
//       message: "Summary saved successfully",
//       count: result.length,
//       data: result
//     });

//   } catch (err) {
//     console.error('❌ Error saving summary:', err);
//     res.status(500).json({ 
//       success: false,
//       message: err.message 
//     });
//   }
// };

// /**
//  * 📌 Get Saved Summary
//  */
// exports.getSummary = async (req, res) => {
//   try {
//     const { month, fromDate, toDate, employeeId } = req.query;

//     let filter = {};
//     if (month) filter.month = month;
//     if (fromDate && toDate) {
//       filter.fromDate = fromDate;
//       filter.toDate = toDate;
//     }
//     if (employeeId) filter.employeeId = employeeId;

//     const data = await AttendanceSummary.find(filter).sort({ createdAt: -1 });

//     res.json({
//       success: true,
//       count: data.length,
//       summary: data
//     });
//   } catch (err) {
//     console.error('❌ Error fetching summary:', err);
//     res.status(500).json({ 
//       success: false,
//       message: err.message 
//     });
//   }
// };

// /**
//  * 📌 Calculate Summary from Raw Data
//  */
// exports.calculateSummary = async (req, res) => {
//   try {
//     const { fromDate, toDate, month } = req.body;

//     let query = {};
//     let summaryMonth = month;

//     // 🔍 Date range or month filter
//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59.999Z")
//       };

//       if (!month) {
//         const f = new Date(fromDate);
//         summaryMonth = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}`;
//       }
//     } else if (month) {
//       const [year, m] = month.split("-");
//       const start = new Date(year, m - 1, 1);
//       const end = new Date(year, m, 0, 23, 59, 59, 999);

//       query.checkInTime = { $gte: start, $lte: end };
//     }

//     console.log("🔍 Summary Query:", query);

//     // 🟦 Fetch attendance + employees
//     const attendanceRecords = await Attendance.find(query).sort({ checkInTime: -1 });
//     const employees = await Employee.find({});

//     console.log("📊 Attendance found:", attendanceRecords.length);
//     console.log("👥 Employees found:", employees.length);

//     // Constants
//     const FULL_DAY_HOURS = 9;
//     const HALF_DAY_THRESHOLD = 8.80;
//     const FULL_DAY_LEAVE_THRESHOLD = 4;

//     const calculateDayType = (hrs) => {
//       const h = parseFloat(hrs) || 0;

//       if (h >= FULL_DAY_HOURS) return "full";
//       if (h >= HALF_DAY_THRESHOLD) return "half";
//       if (h >= FULL_DAY_LEAVE_THRESHOLD) return "half";
//       return "full_leave";
//     };

//     const summaryMap = {};
//     const processedDates = {};

//     attendanceRecords.forEach((rec) => {
//       if (!rec.employeeId || !rec.checkInTime) return;

//       const employeeId = rec.employeeId;
//       const checkInDate = new Date(rec.checkInTime);
//       const dateKey = checkInDate.toISOString().split("T")[0];

//       const finalMonth =
//         summaryMonth ||
//         `${checkInDate.getFullYear()}-${String(checkInDate.getMonth() + 1).padStart(2, "0")}`;

//       // 🟪 Initialize employee summary
//       if (!summaryMap[employeeId]) {
//         const emp = employees.find((e) => e.employeeId === employeeId) || {};

//         summaryMap[employeeId] = {
//           employeeId,
//           name: emp.name || `Employee ${employeeId}`,
//           month: finalMonth,
//           presentDays: 0,
//           lateDays: 0,
//           onsiteDays: 0,
//           halfDayLeaves: 0,
//           fullDayLeaves: 0,
//           totalWorkingDays: 0,
//           workingDays: 0,
//           calculatedSalary: 0,
//           totalRecords: 0
//         };

//         processedDates[employeeId] = new Set();
//       }

//       // ⏩ Skip duplicate date
//       if (processedDates[employeeId].has(dateKey)) return;
//       processedDates[employeeId].add(dateKey);

//       // ⏱ Hours calculation
//       let hours = 0;
//       if (rec.totalHours !== undefined) {
//         hours = parseFloat(rec.totalHours);
//       } else if (rec.checkOutTime) {
//         hours =
//           (new Date(rec.checkOutTime) - new Date(rec.checkInTime)) /
//           (1000 * 60 * 60);
//       }

//       // 📌 Day type
//       const type = calculateDayType(hours);

//       if (type === "full") {
//         summaryMap[employeeId].presentDays += 1;
//         summaryMap[employeeId].totalWorkingDays += 1;
//       } else if (type === "half") {
//         summaryMap[employeeId].halfDayLeaves += 1;
//         summaryMap[employeeId].totalWorkingDays += 0.5;
//       } else if (type === "full_leave") {
//         summaryMap[employeeId].fullDayLeaves += 1;
//       }

//       // ⏰ Late check–in
//       const hour = checkInDate.getHours();
//       const minute = checkInDate.getMinutes();
//       if (hour > 10 || (hour === 10 && minute > 0)) {
//         summaryMap[employeeId].lateDays += 1;
//       }

//       // 🏢 ONSITE DAYS FIXED — only if onsite == true
//       if (rec.onsite === true) {
//         summaryMap[employeeId].onsiteDays += 1;
//         console.log(`🏢 Onsite counted for ${employeeId} on ${dateKey}`);
//       }

//       summaryMap[employeeId].totalRecords += 1;
//     });

//     // 💰 Salary Calculation
//     Object.values(summaryMap).forEach((emp) => {
//       const baseSalary = 30000;
//       const workingDaysInMonth = 26;

//       const dailyRate = baseSalary / workingDaysInMonth;

//       emp.workingDays = emp.presentDays;
//       emp.totalWorkingDays = emp.presentDays + emp.halfDayLeaves * 0.5;

//       emp.calculatedSalary = Math.round(emp.totalWorkingDays * dailyRate);
//     });

//     const finalSummary = Object.values(summaryMap);

//     console.log("📈 Summary generated for:", finalSummary.length);

//     res.json({
//       success: true,
//       summary: finalSummary,
//       totalEmployees: finalSummary.length
//     });
//   } catch (error) {
//     console.error("❌ Summary error:", error);
//     res.status(500).json({
//       success: false,
//       message: "Error calculating summary",
//       error: error.message
//     });
//   }
// };


// /**
//  * 📌 Get Employee Details for Specific Employee
//  */
// exports.getEmployeeDetails = async (req, res) => {
//   try {
//     const { employeeId, fromDate, toDate, month } = req.query;

//     if (!employeeId) {
//       return res.status(400).json({
//         success: false,
//         message: 'Employee ID is required'
//       });
//     }

//     console.log('🔍 Fetching details for employee:', employeeId, { fromDate, toDate, month });

//     let query = { employeeId };

//     // Date range filter
//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + 'T23:59:59.999Z')
//       };
//     }

//     // Month filter
//     if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     const details = await Attendance.find(query)
//       .sort({ checkInTime: -1 })
//       .lean();

//     console.log('📋 Details found:', details.length);

//     // Log onsite records for debugging
//     const onsiteRecords = details.filter(rec => rec.region === "Onsite" || rec.region === "onsite");
//     console.log('🏢 Onsite records in details:', onsiteRecords.length);

//     // Get employee info
//     const employee = await Employee.findOne({ employeeId });

//     res.json({
//       success: true,
//       employee: employee || { employeeId, name: 'Unknown' },
//       details: details,
//       count: details.length
//     });

//   } catch (error) {
//     console.error('❌ Error fetching employee details:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching employee details',
//       error: error.message
//     });
//   }
// };

// // Helper function for day type calculation
// function calculateDayType(hours) {
//   const FULL_DAY_HOURS = 9;
//   const HALF_DAY_THRESHOLD = 8.80;
//   const FULL_DAY_LEAVE_THRESHOLD = 4;

//   const numericHours = parseFloat(hours) || 0;

//   if (numericHours >= FULL_DAY_HOURS) {
//     return "full";
//   } else if (numericHours >= HALF_DAY_THRESHOLD) {
//     return "half";
//   } else if (numericHours >= FULL_DAY_LEAVE_THRESHOLD) {
//     return "half";
//   } else {
//     return "full_leave";
//   }
// }




// exports.getSalaries = async (req, res) => {
//   try {
//     let { month } = req.query;

//     // If no month → use current month
//     if (!month) {
//       const today = new Date();
//       const y = today.getFullYear();
//       const m = String(today.getMonth() + 1).padStart(2, "0");
//       month = `${y}-${m}`;
//     }

//     const [year, m] = month.split("-");
//     const start = new Date(year, m - 1, 1);
//     const end = new Date(year, m, 0, 23, 59, 59, 999);

//     // EMPLOYEES
//     const employees = await Employee.find({});

//     // ATTENDANCE
//     const attendanceRecords = await Attendance.find({
//       checkInTime: { $gte: start, $lte: end }
//     });

//     // LEAVES
//     const leaves = await Leave.find({
//       date: { $gte: start, $lte: end }
//     });

//     const FULL_DAY_HOURS = 9;
//     const HALF_DAY_THRESHOLD = 8.8;
//     const FULL_DAY_LEAVE_THRESHOLD = 4;

//     const calculateDayType = (hrs) => {
//       const h = parseFloat(hrs) || 0;
//       if (h >= FULL_DAY_HOURS) return "full";
//       if (h >= HALF_DAY_THRESHOLD) return "half";
//       if (h >= FULL_DAY_LEAVE_THRESHOLD) return "half";
//       return "full_leave";
//     };

//     const salaryMap = {};
//     const processedDates = {};

//     // INITIALIZE EMPLOYEE OBJECTS
//     employees.forEach((e) => {
//       salaryMap[e.employeeId] = {
//         employeeId: e.employeeId,
//         name: e.name,
//         month,

//         presentDays: 0,
//         halfDayLeaves: 0,
//         fullDayLeaves: 0,

//         onsiteDays: 0,
//         weekOffs: e.weekOffPerMonth || 0,

//         totalLeaves: 0,
//         leaveTypes: {},

//         salaryPerMonth: e.salaryPerMonth || 0,
//         salaryPerDay: e.salaryPerDay || (e.salaryPerMonth ? e.salaryPerMonth / 26 : 0),
//         calculatedSalary: 0
//       };

//       processedDates[e.employeeId] = new Set();
//     });

//     // PROCESS ATTENDANCE
//     attendanceRecords.forEach((rec) => {
//       if (!rec.employeeId || !rec.checkInTime) return;
//       const empId = rec.employeeId;
//       if (!salaryMap[empId]) return;

//       const checkInDate = new Date(rec.checkInTime);
//       const dateKey = checkInDate.toISOString().split("T")[0];

//       if (processedDates[empId].has(dateKey)) return;
//       processedDates[empId].add(dateKey);

//       let hours = 0;
//       if (rec.totalHours !== undefined) hours = parseFloat(rec.totalHours);
//       else if (rec.checkOutTime) {
//         hours = (new Date(rec.checkOutTime) - new Date(rec.checkInTime)) / (1000 * 60 * 60);
//       }

//       const type = calculateDayType(hours);

//       if (type === "full") salaryMap[empId].presentDays += 1;
//       else if (type === "half") salaryMap[empId].halfDayLeaves += 1;
//       else salaryMap[empId].fullDayLeaves += 1;

//       if (rec.onsite === true) salaryMap[empId].onsiteDays += 1;
//     });

//     // PROCESS LEAVES WITH TYPES
//     leaves.forEach((l) => {
//       const empId = l.employeeId;
//       if (!salaryMap[empId]) return;

//       const type = l.leaveType?.toLowerCase() || "unknown";

//       if (!salaryMap[empId].leaveTypes[type]) {
//         salaryMap[empId].leaveTypes[type] = 0;
//       }
//       salaryMap[empId].leaveTypes[type] += 1;

//       salaryMap[empId].totalLeaves += 1;

//       if (type === "full") salaryMap[empId].fullDayLeaves += 1;
//       if (type === "half") salaryMap[empId].halfDayLeaves += 1;
//     });

//     // SALARY CALCULATION
//     Object.values(salaryMap).forEach((emp) => {
//       const paidDays = emp.presentDays + emp.halfDayLeaves * 0.5;
//       emp.calculatedSalary = Math.round(paidDays * emp.salaryPerDay);
//     });

//     res.json({
//       success: true,
//       salaries: Object.values(salaryMap),
//       totalEmployees: Object.values(salaryMap).length
//     });

//   } catch (error) {
//     console.error("❌ Salary error:", error);
//     res.status(500).json({
//       success: false,
//       message: "Error calculating salaries",
//       error: error.message
//     });
//   }
// };


// const Attendance = require("../models/Attendance");
// const AttendanceSummary = require("../models/AttendanceSummary");
// const Employee = require("../models/Employee");
// const Leave = require("../models/Leave");

// // ✅ YEHI ADD KARNA HAI - Calculate Day Type Function
// const calculateDayType = (hours) => {
//   const h = parseFloat(hours) || 0;

//   // Same logic as in calculateSummary
//   const FULL_DAY_THRESHOLD = 8.80;
//   const HALF_DAY_THRESHOLD = 4;

//   if (h > FULL_DAY_THRESHOLD) {
//     return "full";
//   } else if (h >= HALF_DAY_THRESHOLD) {
//     return "half";
//   } else {
//     return "full_leave";
//   }
// };


// /**
//  * 📌 Get All Attendance Records with Filters
//  */
// exports.getAllAttendance = async (req, res) => {
//   try {
//     const { fromDate, toDate, month, employeeId } = req.query;

//     let query = {};

//     // Date range filter
//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + 'T23:59:59.999Z')
//       };
//     }
//     // ✅ Reason count (INSIDE LOOP)
// // if (rec.reason) {
// //   const reason = rec.reason.toLowerCase();

// //   if (reason.includes("onsite")) {
// //     summaryMap[employeeId].reasonCount.onsite += 1;
// //   } else if (reason.includes("field")) {
// //     summaryMap[employeeId].reasonCount.fieldWork += 1;
// //   } else if (
// //     reason.includes("work from home") ||
// //     reason.includes("wfh")
// //   ) {
// //     summaryMap[employeeId].reasonCount.workFromHome += 1;
// //   }
// // }


//     // Month filter
//     if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     // Employee filter
//     if (employeeId) {
//       query.employeeId = employeeId;
//     }

//     const records = await Attendance.find(query)
//       .sort({ checkInTime: -1 })
//       .lean();

//     res.json({
//       success: true,
//       records: records,
//       count: records.length
//     });

//   } catch (error) {
//     console.error('❌ Error fetching attendance:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching attendance records',
//       error: error.message
//     });
//   }
// };





// /**
//  * 📌 Update Attendance Record (Hours, Region, Comment) - FIXED VERSION
//  */
// exports.updateAttendance = async (req, res) => {
//   try {
//     const { attendanceId, hours, region, reason } = req.body;

//     console.log('📝 Update request received:', { attendanceId, hours, region, reason });

//     if (!attendanceId) {
//       return res.status(400).json({
//         success: false,
//         message: 'Attendance ID is required'
//       });
//     }

//     if (hours === undefined && !region && !reason) {
//       return res.status(400).json({
//         success: false,
//         message: 'At least one field (hours, region, or reason) is required to update'
//       });
//     }

//     const updateData = {};
//     if (hours !== undefined) updateData.totalHours = parseFloat(hours);
//     if (region !== undefined) updateData.region = region;
//     if (reason !== undefined) {
//       updateData.reason = reason;
//       updateData.comment = reason; // Also update comment field for compatibility
//     }

//     // Recalculate day type based on new hours
//     if (hours !== undefined) {
//       const calculatedDayType = calculateDayType(parseFloat(hours));
//       updateData.dayType = calculatedDayType;
//     }

//     console.log('🔄 Update data:', updateData);

//     const updatedRecord = await Attendance.findByIdAndUpdate(
//       attendanceId,
//       updateData,
//       { new: true, runValidators: true }
//     );

//     if (!updatedRecord) {
//       return res.status(404).json({
//         success: false,
//         message: 'Attendance record not found'
//       });
//     }

//     console.log('✅ Attendance record updated:', {
//       id: attendanceId,
//       hours: hours,
//       region: region,
//       reason: reason,
//       dayType: updatedRecord.dayType
//     });

//     // 🔥 AUTO RECALCULATE SUMMARY FOR THAT MONTH
// const d = new Date(updatedRecord.checkInTime);
// const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

// console.log("🔁 Auto recalculating summary for:", month);

// // Delete old summary of that month
// await AttendanceSummary.deleteMany({ month });

// // Recalculate summary
// await exports.calculateSummary(
//   { body: { month } },
//   { json: () => {} } // dummy response
// );

//     res.json({
//       success: true,
//       message: 'Attendance record updated successfully',
//       record: updatedRecord
//     });

//   } catch (error) {
//     console.error('❌ Error updating attendance:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error updating attendance record',
//       error: error.message
//     });
//   }
// };




// /**
//  * 📌 Save Attendance Summary
//  */
// exports.saveSummary = async (req, res) => {
//   try {
//     const { summaries, fromDate, toDate, month } = req.body;

//     if (!summaries || !Array.isArray(summaries)) {
//       return res.status(400).json({ 
//         success: false,
//         message: "Invalid summary data" 
//       });
//     }

//     console.log('💾 Saving summary for:', {
//       month,
//       fromDate,
//       toDate,
//       employeeCount: summaries.length
//     });

//     // Remove existing summaries for the same period
//     let deleteQuery = {};
//     if (month) {
//       deleteQuery.month = month;
//     } else if (fromDate && toDate) {
//       deleteQuery.fromDate = fromDate;
//       deleteQuery.toDate = toDate;
//     }

//     if (Object.keys(deleteQuery).length > 0) {
//       await AttendanceSummary.deleteMany(deleteQuery);
//       console.log('🗑️ Cleared existing summaries for period');
//     }

//     // Prepare data for insertion with updated field names
//     const insertData = summaries.map((summary) => ({
//       employeeId: summary.employeeId,
//       name: summary.name,
//       month: summary.month,
//       presentDays: summary.presentDays || 0,
//       lateDays: summary.lateDays || 0,
//       onsiteDays: summary.onsiteDays || 0,
//       halfDayWorking: summary.halfDayWorking || summary.halfDayLeaves || 0,
//       fullDayNotWorking: summary.fullDayNotWorking || summary.fullDayLeaves || 0,
//       totalWorkingDays: summary.totalWorkingDays || 0,
//       fromDate: fromDate || null,
//       toDate: toDate || null,
//       calculatedSalary: summary.calculatedSalary || 0,
//       workingDays: summary.workingDays || 0,
//       overTimeHours: summary.overTimeHours || 0,
// onsiteYesDays: summary.onsiteYesDays || 0,
// onsiteNoDays: summary.onsiteNoDays || 0,
// reasonCount: summary.reasonCount || {
//   onsite: 0,
//   fieldWork: 0,
//   workFromHome: 0
// },

//       createdAt: new Date()
//     }));

//     const result = await AttendanceSummary.insertMany(insertData);

//     console.log('✅ Summary saved successfully:', result.length, 'records');

//     res.json({
//       success: true,
//       message: "Summary saved successfully",
//       count: result.length,
//       data: result
//     });

//   } catch (err) {
//     console.error('❌ Error saving summary:', err);
//     res.status(500).json({ 
//       success: false,
//       message: err.message 
//     });
//   }
// };

// /**
//  * 📌 Get Saved Summary - ✅ FIXED: Auto-correct wrong data
//  */
// exports.getSummary = async (req, res) => {
//   try {
//     const { month, fromDate, toDate, employeeId } = req.query;

//     console.log("📥 GetSummary API Called with:", { month, fromDate, toDate, employeeId });

//     let filter = {};

//     // Date range filter
//     if (fromDate && toDate) {
//       filter.createdAt = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59.999Z")
//       };
//     }

//     // Month filter
//     if (month) {
//       filter.month = month;
//     }

//     // Employee filter
//     if (employeeId) {
//       filter.employeeId = employeeId;
//     }

//     console.log("🔍 Database Filter:", filter);

//     let data = await AttendanceSummary.find(filter).sort({ createdAt: -1 });

//     console.log("✅ Found records:", data.length);

//     // ✅ FIXED: Auto-correct wrong data for current month
//     const today = new Date();
//     const currentYear = today.getFullYear();
//     const currentMonth = today.getMonth() + 1;
//     const currentDay = today.getDate();

//     const correctedData = data.map(summary => {
//       if (summary.month) {
//         const [year, monthNum] = summary.month.split('-').map(Number);

//         // Only correct if current month
//         if (year === currentYear && monthNum === currentMonth) {
//           const summaryObj = summary.toObject(); // Convert to plain object

//           // Get corrected values
//           const correctedPresent = Math.min(summary.presentDays, currentDay);
//           const correctedLate = Math.min(summary.lateDays, currentDay);
//           const correctedOnsite = Math.min(summary.onsiteDays, currentDay);
//           const correctedHalf = Math.min(summary.halfDayWorking, currentDay);
//           const correctedFullLeave = Math.min(summary.fullDayNotWorking, currentDay);
//           const correctedTotal = correctedPresent + (correctedHalf * 0.5);

//           console.log(`🔧 Auto-correcting ${summary.employeeId}: present ${summary.presentDays} → ${correctedPresent}`);

//           return {
//             ...summaryObj,
//             presentDays: correctedPresent,
//             lateDays: correctedLate,
//             onsiteDays: correctedOnsite,
//             halfDayWorking: correctedHalf,
//             fullDayNotWorking: correctedFullLeave,
//             totalWorkingDays: correctedTotal
//           };
//         }
//       }
//       return summary;
//     });

//     // Check if any correction happened
//     const wasCorrected = JSON.stringify(data) !== JSON.stringify(correctedData);
//     if (wasCorrected) {
//       console.log("🔄 Summary data auto-corrected for current month");
//     }

//     res.json({
//       success: true,
//       count: correctedData.length,
//       summary: correctedData,
//       note: wasCorrected ? "Data auto-corrected for current month" : "Data is correct"
//     });
//   } catch (err) {
//     console.error('❌ Error fetching summary:', err);
//     res.status(500).json({ 
//       success: false,
//       message: err.message 
//     });
//   }
// };

// /**
//  * 📌 Calculate Summary from Raw Data - COMPLETELY FIXED VERSION (November-December Separate)
//  */
// exports.calculateSummary = async (req, res) => {
//   try {
//     const { fromDate, toDate, month } = req.body;

//     let query = {};

//     console.log("📥 CalculateSummary called with:", { month, fromDate, toDate });

//     // 🔍 Use a separate variable for processed month
//     let processedMonth = month;

//     // 🔍 STRICT MONTH FILTERING
//     if (processedMonth) {
//       const [year, m] = processedMonth.split("-");
//       const start = new Date(year, m - 1, 1);

//       // Month ka exact last day
//       let end = new Date(year, m, 0, 23, 59, 59, 999);

//       // Agar current month hai, toh sirf aaj tak
//       const today = new Date();
//       const currentYear = today.getFullYear();
//       const currentMonth = today.getMonth() + 1;

//       if (parseInt(year) === currentYear && parseInt(m) === currentMonth) {
//         end = new Date(today);
//         end.setHours(23, 59, 59, 999);
//         console.log("✅ Current month detected. Limiting to today:", end);
//       }

//       query.checkInTime = { $gte: start, $lte: end };
//       console.log("📅 STRICT Month filter applied:", processedMonth, "from", start, "to", end);

//     } else if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59.999Z")
//       };
//       console.log("📅 Date range filter applied:", fromDate, toDate);

//       // If no month but date range, calculate month from fromDate
//       if (fromDate) {
//         const date = new Date(fromDate);
//         processedMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
//       }
//     } else {
//       // Default: current month
//       const today = new Date();
//       const start = new Date(today.getFullYear(), today.getMonth(), 1);
//       const end = new Date(today);
//       end.setHours(23, 59, 59, 999);

//       query.checkInTime = { $gte: start, $lte: end };
//       processedMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
//       console.log("📅 No filter, using current month:", processedMonth);
//     }

//     console.log("🔍 MongoDB Query:", JSON.stringify(query));
//     console.log("📆 Processing month:", processedMonth);

//     // 🟦 Fetch attendance + employees
//     const attendanceRecords = await Attendance.find(query).sort({ checkInTime: -1 });
//     const employees = await Employee.find({});

//     console.log("📊 Attendance records found:", attendanceRecords.length);
//     console.log("👥 Employees found:", employees.length);

//     // DEBUG: Check months in fetched records
//     if (attendanceRecords.length > 0) {
//       const monthsInRecords = [...new Set(attendanceRecords.map(rec => {
//         const d = new Date(rec.checkInTime);
//         return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
//       }))];
//       console.log("📆 Months found in attendance records:", monthsInRecords);
//     }

//     // Constants
//     const FULL_DAY_THRESHOLD = 8.80;
//     const HALF_DAY_THRESHOLD = 4;

//     const calculateDayType = (hrs) => {
//       const h = parseFloat(hrs) || 0;

//       if (h > FULL_DAY_THRESHOLD) {
//         return "full";
//       } else if (h >= HALF_DAY_THRESHOLD) {
//         return "half";
//       } else {
//         return "full_leave";
//       }
//     };

//     const summaryMap = {};
//     const processedDates = {};

//     // 🔴 MAIN FIX: Strict month filtering during processing
//     attendanceRecords.forEach((rec) => {
//       if (!rec.employeeId || !rec.checkInTime) return;

//       const employeeId = rec.employeeId;
//       const checkInDate = new Date(rec.checkInTime);
//       const dateKey = checkInDate.toISOString().split("T")[0];

//       // ✅ STRICT CHECK: Record का month processedMonth से match होना चाहिए
//       const recordMonth = `${checkInDate.getFullYear()}-${String(checkInDate.getMonth() + 1).padStart(2, "0")}`;

//       if (processedMonth && recordMonth !== processedMonth) {
//         // Skip records from different months
//         console.log(`⏩ SKIPPING: ${employeeId} - Record from ${recordMonth}, but processing ${processedMonth}`);
//         return;
//       }

//       // Future date check
//       const today = new Date();
//       if (checkInDate > today) {
//         console.log(`⏭️ Skipping future date: ${employeeId} - ${checkInDate}`);
//         return;
//       }

//       // Initialize summary
//       if (!summaryMap[employeeId]) {
//         const emp = employees.find((e) => e.employeeId === employeeId) || {};

//         summaryMap[employeeId] = {
//   employeeId,
//   name: emp.name || `Employee ${employeeId}`,
//   month: processedMonth,

//   presentDays: 0,
//   lateDays: 0,
//   onsiteDays: 0,

//   onsiteYesDays: 0,
//   onsiteNoDays: 0,

//   reasonCount: {
//     onsite: 0,
//     fieldWork: 0,
//     workFromHome: 0
//   },

//   halfDayWorking: 0,
//   fullDayNotWorking: 0,
//   totalWorkingDays: 0,

//   overTimeHours: 0, // 👈 NEW

//   workingDays: 0,
//   calculatedSalary: 0,
//   totalRecords: 0
// };


//         processedDates[employeeId] = new Set();
//       }

//       // Skip duplicate date
//       if (processedDates[employeeId].has(dateKey)) {
//         console.log(`⏩ Skipping duplicate date for ${employeeId}: ${dateKey}`);
//         return;
//       }
//       processedDates[employeeId].add(dateKey);

//       // Hours calculation
//       let hours = 0;
//       if (rec.totalHours !== undefined) {
//         hours = parseFloat(rec.totalHours);
//       } else if (rec.checkOutTime) {
//         hours = (new Date(rec.checkOutTime) - new Date(rec.checkInTime)) / (1000 * 60 * 60);
//       }

//     const STANDARD_HOURS = 9;
// const extraHours = Math.max(hours - STANDARD_HOURS, 0);

// // OT accumulate
// summaryMap[employeeId].overTimeHours += Number(extraHours.toFixed(2));


//       // Day type
//       const type = calculateDayType(hours);

//       console.log(`📊 ${employeeId} - ${dateKey}: ${hours.toFixed(2)}h = ${type}`);

//       if (type === "full") {
//         summaryMap[employeeId].presentDays += 1;
//         summaryMap[employeeId].totalWorkingDays += 1;
//       } else if (type === "half") {
//         summaryMap[employeeId].halfDayWorking += 1;
//         summaryMap[employeeId].totalWorkingDays += 0.5;
//       } else if (type === "full_leave") {
//         summaryMap[employeeId].fullDayNotWorking += 1;
//       }

//       // Late check-in
//       const hour = checkInDate.getHours();
//       const minute = checkInDate.getMinutes();
//       if (hour > 10 || (hour === 10 && minute > 0)) {
//         summaryMap[employeeId].lateDays += 1;
//       }

//       // Onsite days
//      if (rec.onsite === true) {
//   summaryMap[employeeId].onsiteDays += 1;
//   summaryMap[employeeId].onsiteYesDays += 1;
// } else {
//   summaryMap[employeeId].onsiteNoDays += 1;
// }


//       summaryMap[employeeId].totalRecords += 1;
//     });

//     const summaryArray = Object.values(summaryMap);

//     console.log("📋 Summary calculated for", processedMonth + ":", summaryArray.length, "employees");

//     // Current month adjustment
//     if (processedMonth) {
//       const now = new Date();
//       const [selectedYear, selectedMonth] = processedMonth.split('-').map(Number);
//       const currentYear = now.getFullYear();
//       const currentMonth = now.getMonth() + 1;
//       const currentDay = now.getDate();

//       if (selectedYear === currentYear && selectedMonth === currentMonth) {
//         console.log("✅ Adjusting for current month, max days:", currentDay);

//         summaryArray.forEach(emp => {
//           const correctedPresent = Math.min(emp.presentDays, currentDay);
//           const correctedLate = Math.min(emp.lateDays, currentDay);
//           const correctedOnsite = Math.min(emp.onsiteDays, currentDay);
//           const correctedHalf = Math.min(emp.halfDayWorking, currentDay);
//           const correctedFullLeave = Math.min(emp.fullDayNotWorking, currentDay);
//           const correctedTotal = correctedPresent + (correctedHalf * 0.5);

//           emp.presentDays = correctedPresent;
//           emp.lateDays = correctedLate;
//           emp.onsiteDays = correctedOnsite;
//           emp.halfDayWorking = correctedHalf;
//           emp.fullDayNotWorking = correctedFullLeave;
//           emp.totalWorkingDays = correctedTotal;
//         });
//       }
//     }

//     // ✅ SAVE TO DATABASE (ONLY for this month)
//     if (summaryArray.length > 0 && processedMonth) {
//       // Delete ONLY summaries for this specific month
//       const deleteFilter = { month: processedMonth };

//       console.log("🗑️ Deleting existing summaries for:", processedMonth);

//       const deleteResult = await AttendanceSummary.deleteMany(deleteFilter);
//       console.log(`🗑️ Deleted ${deleteResult.deletedCount} existing summaries for ${processedMonth}`);

//       // Save new summaries with CORRECT month
//       const summariesToSave = summaryArray.map(summary => ({
//         ...summary,
//         month: processedMonth, // Ensure month is saved correctly
//         fromDate: fromDate || null,
//         toDate: toDate || null,
//         calculatedAt: new Date(),
//         createdAt: new Date()
//       }));

//       const savedSummaries = await AttendanceSummary.insertMany(summariesToSave);
//       console.log(`💾 Saved ${savedSummaries.length} summaries for ${processedMonth}`);

//       // Verify what was saved
//       const verifyData = await AttendanceSummary.find({ month: processedMonth });
//       console.log(`✅ Verification: ${verifyData.length} records now in DB for ${processedMonth}`);
//     }

//     res.json({
//       success: true,
//       count: summaryArray.length,
//       summary: summaryArray,
//       month: processedMonth,
//       message: `Summary calculated and saved successfully for ${processedMonth}`
//     });

//   } catch (err) {
//     console.error('❌ Error calculating summary:', err);
//     res.status(500).json({ 
//       success: false,
//       message: err.message 
//     });
//   }
// };

// /**
//  * 📌 Get Employee Details for Specific Employee
//  */
// exports.getEmployeeDetails = async (req, res) => {
//   try {
//     const { employeeId, fromDate, toDate, month } = req.query;

//     if (!employeeId) {
//       return res.status(400).json({
//         success: false,
//         message: 'Employee ID is required'
//       });
//     }

//     console.log('🔍 Fetching details for employee:', employeeId, { fromDate, toDate, month });

//     let query = { employeeId };

//     // Date range filter
//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + 'T23:59:59.999Z')
//       };
//     }

//     // Month filter
//     if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     const details = await Attendance.find(query)
//       .sort({ checkInTime: -1 })
//       .lean();

//     console.log('📋 Details found:', details.length);

//     // Get employee info
//     const employee = await Employee.findOne({ employeeId });

//     res.json({
//       success: true,
//       employee: employee || { employeeId, name: 'Unknown' },
//       details: details,
//       count: details.length
//     });

//   } catch (error) {
//     console.error('❌ Error fetching employee details:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching employee details',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Fix Wrong Summary Data (Without Deleting) - ✅ NEW FUNCTION ADDED
//  */
// exports.fixSummaryData = async (req, res) => {
//   try {
//     const { month } = req.body;

//     if (!month) {
//       return res.status(400).json({
//         success: false,
//         message: "Month is required (e.g., 2025-12)"
//       });
//     }

//     const today = new Date();
//     const currentYear = today.getFullYear();
//     const currentMonth = today.getMonth() + 1;
//     const currentDay = today.getDate();

//     const [year, monthNum] = month.split('-').map(Number);

//     console.log(`🔧 Fixing summary data for ${month}, current day: ${currentDay}`);

//     let updateCount = 0;

//     if (year === currentYear && monthNum === currentMonth) {
//       // Current month hai - limit to current day
//       const summaries = await AttendanceSummary.find({ month });

//       for (const summary of summaries) {
//         // Calculate new correct values
//         const correctedPresent = Math.min(summary.presentDays, currentDay);
//         const correctedLate = Math.min(summary.lateDays, currentDay);
//         const correctedOnsite = Math.min(summary.onsiteDays, currentDay);
//         const correctedHalf = Math.min(summary.halfDayWorking, currentDay);
//         const correctedFullLeave = Math.min(summary.fullDayNotWorking, currentDay);
//         const correctedTotal = correctedPresent + (correctedHalf * 0.5);

//         // Update if needed
//         if (summary.presentDays !== correctedPresent || 
//             summary.lateDays !== correctedLate ||
//             summary.totalWorkingDays !== correctedTotal) {

//           await AttendanceSummary.findByIdAndUpdate(
//             summary._id,
//             {
//               presentDays: correctedPresent,
//               lateDays: correctedLate,
//               onsiteDays: correctedOnsite,
//               halfDayWorking: correctedHalf,
//               fullDayNotWorking: correctedFullLeave,
//               totalWorkingDays: correctedTotal
//             }
//           );

//           updateCount++;
//           console.log(`✅ Fixed ${summary.employeeId}: present ${summary.presentDays} → ${correctedPresent} days`);
//         }
//       }
//     } else {
//       // Past month hai - kuch mat karo
//       console.log(`ℹ️ ${month} is past month, no fix needed`);
//     }

//     res.json({
//       success: true,
//       message: `Fixed ${updateCount} summary records for ${month}`,
//       fixedCount: updateCount
//     });

//   } catch (error) {
//     console.error('❌ Error fixing summary:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fixing summary data',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Get Salaries - ULTIMATE FIX (No Data Deletion)
//  */
// exports.getSalaries = async (req, res) => {
//   try {
//     let { month } = req.query;

//     if (!month) {
//       const today = new Date();
//       month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
//     }

//     month = month.trim(); // ✅ IMPORTANT

//     const [year, monthNum] = month.split("-").map(Number);
//     const start = new Date(year, monthNum - 1, 1);
//     const end = new Date(year, monthNum, 0, 23, 59, 59, 999);

//     // 1️⃣ Employees
//     const employees = await Employee.find({});

//     // 2️⃣ Attendance (STRICT month)
//     const attendanceSummaries = await AttendanceSummary.find({ month });

//     // ✅ MAP attendance by employeeId
//     const attendanceMap = {};
//     attendanceSummaries.forEach(a => {
//       attendanceMap[String(a.employeeId)] = a;
//     });

//     // 3️⃣ Approved leaves (display only)
//     const allLeaves = await Leave.find({ status: "approved" });

//     const monthLeaves = allLeaves.filter(leave => {
//       const leaveStart = new Date(leave.startDate);
//       const leaveEnd = new Date(leave.endDate || leave.startDate);
//       return leaveStart <= end && leaveEnd >= start;
//     });

//     const leavesByEmployee = {};
//     monthLeaves.forEach(l => {
//       if (!leavesByEmployee[l.employeeId]) {
//         leavesByEmployee[l.employeeId] = [];
//       }
//       leavesByEmployee[l.employeeId].push(l);
//     });

//     // 4️⃣ Salary calculation
//     const salaryMap = {};

//     employees.forEach(emp => {

//       // ✅ CORRECT attendance for selected month
//       const empAttendance = attendanceMap[String(emp.employeeId)];

//       const weekOffs = emp.weekOffPerMonth || 0;
//       const salaryPerMonth = emp.salaryPerMonth || 0;
//       const dailyRate = salaryPerMonth / 30;

//       const totalWorkingDays = empAttendance?.totalWorkingDays || 0;

//       // ❌ No paid leave policy
//       const paidDays = Math.max(0, totalWorkingDays + weekOffs);

//       const calculatedSalary = Math.round(paidDays * dailyRate);

//       const empLeaves = leavesByEmployee[emp.employeeId] || [];
//       let totalLeaveDays = 0;
//       const leaveTypes = {};

//       empLeaves.forEach(leave => {
//         const type = leave.leaveType?.toUpperCase() || "UNKNOWN";
//         leaveTypes[type] = (leaveTypes[type] || 0) + 1;
//         totalLeaveDays += 1;
//       });

//       salaryMap[emp.employeeId] = {
//         employeeId: emp.employeeId,
//         name: emp.name,
//         month,

//         presentDays: empAttendance?.presentDays || 0,
//         halfDayWorking: empAttendance?.halfDayWorking || 0,
//         totalWorkingDays,

//         weekOffs,

//         totalLeaves: totalLeaveDays,
//         leaveTypes: totalLeaveDays ? leaveTypes : "No Leaves",

//         salaryPerMonth,
//         salaryPerDay: Number(dailyRate.toFixed(2)),
//         paidDays,
//         calculatedSalary,
//         calculatedSalaryDisplay: `₹${calculatedSalary}`
//       };
//     });

//     res.json({
//       success: true,
//       month,
//       salaries: Object.values(salaryMap)
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       error: error.message
//     });
//   }
// };


// /**
//  * 📌 Check Month Data - Diagnostic Function
//  */
// exports.checkMonthData = async (req, res) => {
//   try {
//     const { month1, month2 } = req.query;

//     console.log(`🔍 Checking data for months: ${month1} and ${month2}`);

//     // Get summaries for both months
//     const summaries1 = await AttendanceSummary.find({ month: month1 });
//     const summaries2 = await AttendanceSummary.find({ month: month2 });

//     // Get leaves for both months
//     const [year1, monthNum1] = month1.split("-").map(Number);
//     const start1 = new Date(year1, monthNum1 - 1, 1);
//     const end1 = new Date(year1, monthNum1, 0, 23, 59, 59, 999);

//     const [year2, monthNum2] = month2.split("-").map(Number);
//     const start2 = new Date(year2, monthNum2 - 1, 1);
//     const end2 = new Date(year2, monthNum2, 0, 23, 59, 59, 999);

//     const leaves1 = await Leave.find({
//       status: 'approved',
//       $or: [
//         { startDate: { $gte: start1, $lte: end1 } },
//         { endDate: { $gte: start1, $lte: end1 } },
//         { $and: [
//             { startDate: { $lte: start1 } },
//             { endDate: { $gte: end1 } }
//           ]
//         }
//       ]
//     });

//     const leaves2 = await Leave.find({
//       status: 'approved',
//       $or: [
//         { startDate: { $gte: start2, $lte: end2 } },
//         { endDate: { $gte: start2, $lte: end2 } },
//         { $and: [
//             { startDate: { $lte: start2 } },
//             { endDate: { $gte: end2 } }
//           ]
//         }
//       ]
//     });

//     // Find employees with data in both months
//     const employees = await Employee.find({});
//     const crossMonthEmployees = [];

//     employees.forEach(emp => {
//       const inMonth1 = summaries1.find(s => s.employeeId === emp.employeeId);
//       const inMonth2 = summaries2.find(s => s.employeeId === emp.employeeId);
//       const leavesIn1 = leaves1.filter(l => l.employeeId === emp.employeeId);
//       const leavesIn2 = leaves2.filter(l => l.employeeId === emp.employeeId);

//       if (inMonth1 && inMonth2) {
//         crossMonthEmployees.push({
//           employeeId: emp.employeeId,
//           name: emp.name,
//           [month1]: {
//             presentDays: inMonth1.presentDays,
//             totalWorkingDays: inMonth1.totalWorkingDays,
//             leaves: leavesIn1.length
//           },
//           [month2]: {
//             presentDays: inMonth2.presentDays,
//             totalWorkingDays: inMonth2.totalWorkingDays,
//             leaves: leavesIn2.length
//           }
//         });
//       }
//     });

//     res.json({
//       success: true,
//       months: { month1, month2 },
//       summaries: {
//         [month1]: summaries1.length,
//         [month2]: summaries2.length
//       },
//       leaves: {
//         [month1]: leaves1.length,
//         [month2]: leaves2.length
//       },
//       crossMonthEmployees: crossMonthEmployees.length > 0 ? crossMonthEmployees : "No cross-month data found",
//       note: "This is diagnostic only - no data changed"
//     });

//   } catch (error) {
//     console.error('❌ Check error:', error);
//     res.status(500).json({ success: false, error: error.message });
//   }
// };

// const Attendance = require("../models/Attendance");
// const AttendanceSummary = require("../models/AttendanceSummary");
// const Employee = require("../models/Employee");
// const Leave = require("../models/Leave");

// // ✅ YEHI ADD KARNA HAI - Calculate Day Type Function
// const calculateDayType = (hours) => {
//   const h = parseFloat(hours) || 0;

//   // Same logic as in calculateSummary
//   const FULL_DAY_THRESHOLD = 8.80;
//   const HALF_DAY_THRESHOLD = 4;

//   if (h > FULL_DAY_THRESHOLD) {
//     return "full";
//   } else if (h >= HALF_DAY_THRESHOLD) {
//     return "half";
//   } else {
//     return "full_leave";
//   }
// };

// // ✅ HELPER FUNCTION: Calculate dynamic weekoffs (Sundays) for any month
// const calculateWeekOffsForMonth = (year, month) => {
//   const monthNum = parseInt(month) - 1; // JavaScript में 0-based month
//   const daysInMonth = new Date(year, monthNum + 1, 0).getDate();

//   let sundayCount = 0;
//   for (let day = 1; day <= daysInMonth; day++) {
//     const currentDate = new Date(year, monthNum, day);
//     if (currentDate.getDay() === 0) { // 0 = Sunday
//       sundayCount++;
//     }
//   }

//   return {
//     weekOffs: sundayCount,
//     daysInMonth: daysInMonth,
//     monthName: new Date(year, monthNum, 1).toLocaleString('default', { month: 'long' }),
//     year: year
//   };
// };

// /**
//  * 📌 Get All Attendance Records with Filters
//  */
// exports.getAllAttendance = async (req, res) => {
//   try {
//     const { fromDate, toDate, month, employeeId } = req.query;

//     let query = {};

//     // Date range filter
//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + 'T23:59:59.999Z')
//       };
//     }

//     // Month filter
//     if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     // Employee filter
//     if (employeeId) {
//       query.employeeId = employeeId;
//     }

//     const records = await Attendance.find(query)
//       .sort({ checkInTime: -1 })
//       .lean();

//     res.json({
//       success: true,
//       records: records,
//       count: records.length
//     });

//   } catch (error) {
//     console.error('❌ Error fetching attendance:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching attendance records',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Update Attendance Record (Hours, Region, Comment) - FIXED VERSION
//  */
// exports.updateAttendance = async (req, res) => {
//   try {
//     const { attendanceId, hours, region, reason } = req.body;

//     console.log('📝 Update request received:', { attendanceId, hours, region, reason });

//     if (!attendanceId) {
//       return res.status(400).json({
//         success: false,
//         message: 'Attendance ID is required'
//       });
//     }

//     if (hours === undefined && !region && !reason) {
//       return res.status(400).json({
//         success: false,
//         message: 'At least one field (hours, region, or reason) is required to update'
//       });
//     }

//     const updateData = {};
//     if (hours !== undefined) updateData.totalHours = parseFloat(hours);
//     if (region !== undefined) updateData.region = region;
//     if (reason !== undefined) {
//       updateData.reason = reason;
//       updateData.comment = reason; // Also update comment field for compatibility
//     }

//     // Recalculate day type based on new hours
//     if (hours !== undefined) {
//       const calculatedDayType = calculateDayType(parseFloat(hours));
//       updateData.dayType = calculatedDayType;
//     }

//     console.log('🔄 Update data:', updateData);

//     const updatedRecord = await Attendance.findByIdAndUpdate(
//       attendanceId,
//       updateData,
//       { new: true, runValidators: true }
//     );

//     if (!updatedRecord) {
//       return res.status(404).json({
//         success: false,
//         message: 'Attendance record not found'
//       });
//     }

//     console.log('✅ Attendance record updated:', {
//       id: attendanceId,
//       hours: hours,
//       region: region,
//       reason: reason,
//       dayType: updatedRecord.dayType
//     });

//     // 🔥 AUTO RECALCULATE SUMMARY FOR THAT MONTH
//     const d = new Date(updatedRecord.checkInTime);
//     const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

//     console.log("🔁 Auto recalculating summary for:", month);

//     // Delete old summary of that month
//     await AttendanceSummary.deleteMany({ month });

//     // Recalculate summary
//     await exports.calculateSummary(
//       { body: { month } },
//       { json: () => {} } // dummy response
//     );

//     res.json({
//       success: true,
//       message: 'Attendance record updated successfully',
//       record: updatedRecord
//     });

//   } catch (error) {
//     console.error('❌ Error updating attendance:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error updating attendance record',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Save Attendance Summary
//  */
// exports.saveSummary = async (req, res) => {
//   try {
//     const { summaries, fromDate, toDate, month } = req.body;

//     if (!summaries || !Array.isArray(summaries)) {
//       return res.status(400).json({ 
//         success: false,
//         message: "Invalid summary data" 
//       });
//     }

//     console.log('💾 Saving summary for:', {
//       month,
//       fromDate,
//       toDate,
//       employeeCount: summaries.length
//     });

//     // Remove existing summaries for the same period
//     let deleteQuery = {};
//     if (month) {
//       deleteQuery.month = month;
//     } else if (fromDate && toDate) {
//       deleteQuery.fromDate = fromDate;
//       deleteQuery.toDate = toDate;
//     }

//     if (Object.keys(deleteQuery).length > 0) {
//       await AttendanceSummary.deleteMany(deleteQuery);
//       console.log('🗑️ Cleared existing summaries for period');
//     }

//     // Prepare data for insertion with updated field names
//     const insertData = summaries.map((summary) => ({
//       employeeId: summary.employeeId,
//       name: summary.name,
//       month: summary.month,
//       presentDays: summary.presentDays || 0,
//       lateDays: summary.lateDays || 0,
//       onsiteDays: summary.onsiteDays || 0,
//       halfDayWorking: summary.halfDayWorking || summary.halfDayLeaves || 0,
//       fullDayNotWorking: summary.fullDayNotWorking || summary.fullDayLeaves || 0,
//       totalWorkingDays: summary.totalWorkingDays || 0,
//       fromDate: fromDate || null,
//       toDate: toDate || null,
//       calculatedSalary: summary.calculatedSalary || 0,
//       workingDays: summary.workingDays || 0,
//       overTimeHours: summary.overTimeHours || 0,
//       onsiteYesDays: summary.onsiteYesDays || 0,
//       onsiteNoDays: summary.onsiteNoDays || 0,
//       reasonCount: summary.reasonCount || {
//         onsite: 0,
//         fieldWork: 0,
//         workFromHome: 0
//       },
//       createdAt: new Date()
//     }));

//     const result = await AttendanceSummary.insertMany(insertData);

//     console.log('✅ Summary saved successfully:', result.length, 'records');

//     res.json({
//       success: true,
//       message: "Summary saved successfully",
//       count: result.length,
//       data: result
//     });

//   } catch (err) {
//     console.error('❌ Error saving summary:', err);
//     res.status(500).json({ 
//       success: false,
//       message: err.message 
//     });
//   }
// };

// /**
//  * 📌 Get Saved Summary - ✅ FIXED: Auto-correct wrong data
//  */
// exports.getSummary = async (req, res) => {
//   try {
//     const { month, fromDate, toDate, employeeId } = req.query;

//     console.log("📥 GetSummary API Called with:", { month, fromDate, toDate, employeeId });

//     let filter = {};

//     // Date range filter
//     if (fromDate && toDate) {
//       filter.createdAt = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59.999Z")
//       };
//     }

//     // Month filter
//     if (month) {
//       filter.month = month;
//     }

//     // Employee filter
//     if (employeeId) {
//       filter.employeeId = employeeId;
//     }

//     console.log("🔍 Database Filter:", filter);

//     let data = await AttendanceSummary.find(filter).sort({ createdAt: -1 });

//     console.log("✅ Found records:", data.length);

//     // ✅ FIXED: Auto-correct wrong data for current month
//     const today = new Date();
//     const currentYear = today.getFullYear();
//     const currentMonth = today.getMonth() + 1;
//     const currentDay = today.getDate();

//     const correctedData = data.map(summary => {
//       if (summary.month) {
//         const [year, monthNum] = summary.month.split('-').map(Number);

//         // Only correct if current month
//         if (year === currentYear && monthNum === currentMonth) {
//           const summaryObj = summary.toObject(); // Convert to plain object

//           // Get corrected values
//           const correctedPresent = Math.min(summary.presentDays, currentDay);
//           const correctedLate = Math.min(summary.lateDays, currentDay);
//           const correctedOnsite = Math.min(summary.onsiteDays, currentDay);
//           const correctedHalf = Math.min(summary.halfDayWorking, currentDay);
//           const correctedFullLeave = Math.min(summary.fullDayNotWorking, currentDay);
//           const correctedTotal = correctedPresent + (correctedHalf * 0.5);

//           console.log(`🔧 Auto-correcting ${summary.employeeId}: present ${summary.presentDays} → ${correctedPresent}`);

//           return {
//             ...summaryObj,
//             presentDays: correctedPresent,
//             lateDays: correctedLate,
//             onsiteDays: correctedOnsite,
//             halfDayWorking: correctedHalf,
//             fullDayNotWorking: correctedFullLeave,
//             totalWorkingDays: correctedTotal
//           };
//         }
//       }
//       return summary;
//     });

//     // Check if any correction happened
//     const wasCorrected = JSON.stringify(data) !== JSON.stringify(correctedData);
//     if (wasCorrected) {
//       console.log("🔄 Summary data auto-corrected for current month");
//     }

//     res.json({
//       success: true,
//       count: correctedData.length,
//       summary: correctedData,
//       note: wasCorrected ? "Data auto-corrected for current month" : "Data is correct"
//     });
//   } catch (err) {
//     console.error('❌ Error fetching summary:', err);
//     res.status(500).json({ 
//       success: false,
//       message: err.message 
//     });
//   }
// };

// /**
//  * 📌 Calculate Summary from Raw Data - COMPLETELY FIXED VERSION (November-December Separate)
//  */
// exports.calculateSummary = async (req, res) => {
//   try {
//     const { fromDate, toDate, month } = req.body;

//     let query = {};

//     console.log("📥 CalculateSummary called with:", { month, fromDate, toDate });

//     // 🔍 Use a separate variable for processed month
//     let processedMonth = month;

//     // 🔍 STRICT MONTH FILTERING
//     if (processedMonth) {
//       const [year, m] = processedMonth.split("-");
//       const start = new Date(year, m - 1, 1);

//       // Month ka exact last day
//       let end = new Date(year, m, 0, 23, 59, 59, 999);

//       // Agar current month hai, toh sirf aaj tak
//       const today = new Date();
//       const currentYear = today.getFullYear();
//       const currentMonth = today.getMonth() + 1;

//       if (parseInt(year) === currentYear && parseInt(m) === currentMonth) {
//         end = new Date(today);
//         end.setHours(23, 59, 59, 999);
//         console.log("✅ Current month detected. Limiting to today:", end);
//       }

//       query.checkInTime = { $gte: start, $lte: end };
//       console.log("📅 STRICT Month filter applied:", processedMonth, "from", start, "to", end);

//     } else if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59.999Z")
//       };
//       console.log("📅 Date range filter applied:", fromDate, toDate);

//       // If no month but date range, calculate month from fromDate
//       if (fromDate) {
//         const date = new Date(fromDate);
//         processedMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
//       }
//     } else {
//       // Default: current month
//       const today = new Date();
//       const start = new Date(today.getFullYear(), today.getMonth(), 1);
//       const end = new Date(today);
//       end.setHours(23, 59, 59, 999);

//       query.checkInTime = { $gte: start, $lte: end };
//       processedMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
//       console.log("📅 No filter, using current month:", processedMonth);
//     }

//     console.log("🔍 MongoDB Query:", JSON.stringify(query));
//     console.log("📆 Processing month:", processedMonth);

//     // 🟦 Fetch attendance + employees
//     const attendanceRecords = await Attendance.find(query).sort({ checkInTime: -1 });
//     const employees = await Employee.find({});

//     console.log("📊 Attendance records found:", attendanceRecords.length);
//     console.log("👥 Employees found:", employees.length);

//     // DEBUG: Check months in fetched records
//     if (attendanceRecords.length > 0) {
//       const monthsInRecords = [...new Set(attendanceRecords.map(rec => {
//         const d = new Date(rec.checkInTime);
//         return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
//       }))];
//       console.log("📆 Months found in attendance records:", monthsInRecords);
//     }

//     // Constants
//     const FULL_DAY_THRESHOLD = 8.80;
//     const HALF_DAY_THRESHOLD = 4;

//     const calculateDayType = (hrs) => {
//       const h = parseFloat(hrs) || 0;

//       if (h > FULL_DAY_THRESHOLD) {
//         return "full";
//       } else if (h >= HALF_DAY_THRESHOLD) {
//         return "half";
//       } else {
//         return "full_leave";
//       }
//     };

//     const summaryMap = {};
//     const processedDates = {};

//     // 🔴 MAIN FIX: Strict month filtering during processing
//     attendanceRecords.forEach((rec) => {
//       if (!rec.employeeId || !rec.checkInTime) return;

//       const employeeId = rec.employeeId;
//       const checkInDate = new Date(rec.checkInTime);
//       const dateKey = checkInDate.toISOString().split("T")[0];

//       // ✅ STRICT CHECK: Record का month processedMonth से match होना चाहिए
//       const recordMonth = `${checkInDate.getFullYear()}-${String(checkInDate.getMonth() + 1).padStart(2, "0")}`;

//       if (processedMonth && recordMonth !== processedMonth) {
//         // Skip records from different months
//         console.log(`⏩ SKIPPING: ${employeeId} - Record from ${recordMonth}, but processing ${processedMonth}`);
//         return;
//       }

//       // Future date check
//       const today = new Date();
//       if (checkInDate > today) {
//         console.log(`⏭️ Skipping future date: ${employeeId} - ${checkInDate}`);
//         return;
//       }

//       // Initialize summary
//       if (!summaryMap[employeeId]) {
//         const emp = employees.find((e) => e.employeeId === employeeId) || {};

//         summaryMap[employeeId] = {
//           employeeId,
//           name: emp.name || `Employee ${employeeId}`,
//           month: processedMonth,

//           presentDays: 0,
//           lateDays: 0,
//           onsiteDays: 0,

//           onsiteYesDays: 0,
//           onsiteNoDays: 0,

//           reasonCount: {
//             onsite: 0,
//             fieldWork: 0,
//             workFromHome: 0
//           },

//           halfDayWorking: 0,
//           fullDayNotWorking: 0,
//           totalWorkingDays: 0,

//           overTimeHours: 0,

//           workingDays: 0,
//           calculatedSalary: 0,
//           totalRecords: 0
//         };

//         processedDates[employeeId] = new Set();
//       }

//       // Skip duplicate date
//       if (processedDates[employeeId].has(dateKey)) {
//         console.log(`⏩ Skipping duplicate date for ${employeeId}: ${dateKey}`);
//         return;
//       }
//       processedDates[employeeId].add(dateKey);

//       // Hours calculation
//       let hours = 0;
//       if (rec.totalHours !== undefined) {
//         hours = parseFloat(rec.totalHours);
//       } else if (rec.checkOutTime) {
//         hours = (new Date(rec.checkOutTime) - new Date(rec.checkInTime)) / (1000 * 60 * 60);
//       }

//       const STANDARD_HOURS = 9;
//       const extraHours = Math.max(hours - STANDARD_HOURS, 0);

//       // OT accumulate
//       summaryMap[employeeId].overTimeHours += Number(extraHours.toFixed(2));

//       // Day type
//       const type = calculateDayType(hours);

//       console.log(`📊 ${employeeId} - ${dateKey}: ${hours.toFixed(2)}h = ${type}`);

//       if (type === "full") {
//         summaryMap[employeeId].presentDays += 1;
//         summaryMap[employeeId].totalWorkingDays += 1;
//       } else if (type === "half") {
//         summaryMap[employeeId].halfDayWorking += 1;
//         summaryMap[employeeId].totalWorkingDays += 0.5;
//       } else if (type === "full_leave") {
//         summaryMap[employeeId].fullDayNotWorking += 1;
//       }

//       // Late check-in
//       const hour = checkInDate.getHours();
//       const minute = checkInDate.getMinutes();
//       if (hour > 10 || (hour === 10 && minute > 0)) {
//         summaryMap[employeeId].lateDays += 1;
//       }

//       // Onsite days
//       if (rec.onsite === true) {
//         summaryMap[employeeId].onsiteDays += 1;
//         summaryMap[employeeId].onsiteYesDays += 1;
//       } else {
//         summaryMap[employeeId].onsiteNoDays += 1;
//       }

//       summaryMap[employeeId].totalRecords += 1;
//     });

//     const summaryArray = Object.values(summaryMap);

//     console.log("📋 Summary calculated for", processedMonth + ":", summaryArray.length, "employees");

//     // Current month adjustment
//     if (processedMonth) {
//       const now = new Date();
//       const [selectedYear, selectedMonth] = processedMonth.split('-').map(Number);
//       const currentYear = now.getFullYear();
//       const currentMonth = now.getMonth() + 1;
//       const currentDay = now.getDate();

//       if (selectedYear === currentYear && selectedMonth === currentMonth) {
//         console.log("✅ Adjusting for current month, max days:", currentDay);

//         summaryArray.forEach(emp => {
//           const correctedPresent = Math.min(emp.presentDays, currentDay);
//           const correctedLate = Math.min(emp.lateDays, currentDay);
//           const correctedOnsite = Math.min(emp.onsiteDays, currentDay);
//           const correctedHalf = Math.min(emp.halfDayWorking, currentDay);
//           const correctedFullLeave = Math.min(emp.fullDayNotWorking, currentDay);
//           const correctedTotal = correctedPresent + (correctedHalf * 0.5);

//           emp.presentDays = correctedPresent;
//           emp.lateDays = correctedLate;
//           emp.onsiteDays = correctedOnsite;
//           emp.halfDayWorking = correctedHalf;
//           emp.fullDayNotWorking = correctedFullLeave;
//           emp.totalWorkingDays = correctedTotal;
//         });
//       }
//     }

//     // ✅ SAVE TO DATABASE (ONLY for this month)
//     if (summaryArray.length > 0 && processedMonth) {
//       // Delete ONLY summaries for this specific month
//       const deleteFilter = { month: processedMonth };

//       console.log("🗑️ Deleting existing summaries for:", processedMonth);

//       const deleteResult = await AttendanceSummary.deleteMany(deleteFilter);
//       console.log(`🗑️ Deleted ${deleteResult.deletedCount} existing summaries for ${processedMonth}`);

//       // Save new summaries with CORRECT month
//       const summariesToSave = summaryArray.map(summary => ({
//         ...summary,
//         month: processedMonth, // Ensure month is saved correctly
//         fromDate: fromDate || null,
//         toDate: toDate || null,
//         calculatedAt: new Date(),
//         createdAt: new Date()
//       }));

//       const savedSummaries = await AttendanceSummary.insertMany(summariesToSave);
//       console.log(`💾 Saved ${savedSummaries.length} summaries for ${processedMonth}`);

//       // Verify what was saved
//       const verifyData = await AttendanceSummary.find({ month: processedMonth });
//       console.log(`✅ Verification: ${verifyData.length} records now in DB for ${processedMonth}`);
//     }

//     res.json({
//       success: true,
//       count: summaryArray.length,
//       summary: summaryArray,
//       month: processedMonth,
//       message: `Summary calculated and saved successfully for ${processedMonth}`
//     });

//   } catch (err) {
//     console.error('❌ Error calculating summary:', err);
//     res.status(500).json({ 
//       success: false,
//       message: err.message 
//     });
//   }
// };

// /**
//  * 📌 Get Employee Details for Specific Employee
//  */
// exports.getEmployeeDetails = async (req, res) => {
//   try {
//     const { employeeId, fromDate, toDate, month } = req.query;

//     if (!employeeId) {
//       return res.status(400).json({
//         success: false,
//         message: 'Employee ID is required'
//       });
//     }

//     console.log('🔍 Fetching details for employee:', employeeId, { fromDate, toDate, month });

//     let query = { employeeId };

//     // Date range filter
//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + 'T23:59:59.999Z')
//       };
//     }

//     // Month filter
//     if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     const details = await Attendance.find(query)
//       .sort({ checkInTime: -1 })
//       .lean();

//     console.log('📋 Details found:', details.length);

//     // Get employee info
//     const employee = await Employee.findOne({ employeeId });

//     res.json({
//       success: true,
//       employee: employee || { employeeId, name: 'Unknown' },
//       details: details,
//       count: details.length
//     });

//   } catch (error) {
//     console.error('❌ Error fetching employee details:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching employee details',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Fix Wrong Summary Data (Without Deleting) - ✅ NEW FUNCTION ADDED
//  */
// exports.fixSummaryData = async (req, res) => {
//   try {
//     const { month } = req.body;

//     if (!month) {
//       return res.status(400).json({
//         success: false,
//         message: "Month is required (e.g., 2025-12)"
//       });
//     }

//     const today = new Date();
//     const currentYear = today.getFullYear();
//     const currentMonth = today.getMonth() + 1;
//     const currentDay = today.getDate();

//     const [year, monthNum] = month.split('-').map(Number);

//     console.log(`🔧 Fixing summary data for ${month}, current day: ${currentDay}`);

//     let updateCount = 0;

//     if (year === currentYear && monthNum === currentMonth) {
//       // Current month hai - limit to current day
//       const summaries = await AttendanceSummary.find({ month });

//       for (const summary of summaries) {
//         // Calculate new correct values
//         const correctedPresent = Math.min(summary.presentDays, currentDay);
//         const correctedLate = Math.min(summary.lateDays, currentDay);
//         const correctedOnsite = Math.min(summary.onsiteDays, currentDay);
//         const correctedHalf = Math.min(summary.halfDayWorking, currentDay);
//         const correctedFullLeave = Math.min(summary.fullDayNotWorking, currentDay);
//         const correctedTotal = correctedPresent + (correctedHalf * 0.5);

//         // Update if needed
//         if (summary.presentDays !== correctedPresent || 
//             summary.lateDays !== correctedLate ||
//             summary.totalWorkingDays !== correctedTotal) {

//           await AttendanceSummary.findByIdAndUpdate(
//             summary._id,
//             {
//               presentDays: correctedPresent,
//               lateDays: correctedLate,
//               onsiteDays: correctedOnsite,
//               halfDayWorking: correctedHalf,
//               fullDayNotWorking: correctedFullLeave,
//               totalWorkingDays: correctedTotal
//             }
//           );

//           updateCount++;
//           console.log(`✅ Fixed ${summary.employeeId}: present ${summary.presentDays} → ${correctedPresent} days`);
//         }
//       }
//     } else {
//       // Past month hai - kuch mat karo
//       console.log(`ℹ️ ${month} is past month, no fix needed`);
//     }

//     res.json({
//       success: true,
//       message: `Fixed ${updateCount} summary records for ${month}`,
//       fixedCount: updateCount
//     });

//   } catch (error) {
//     console.error('❌ Error fixing summary:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fixing summary data',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Get Salaries - ULTIMATE FIX (No Data Deletion)
//  */
// /**
//  * 📌 Get Salaries - CORRECTED VERSION (Calculate based on actual month days)
//  */
// /**
//  * 📌 Get Salaries - SIMPLE DYNAMIC CALCULATION (No model changes)
//  */
// /**
//  * 📌 Get Salaries - DYNAMIC WEEKOFF CALCULATION (SIMPLE VERSION)
//  */
// exports.getSalaries = async (req, res) => {
//   try {
//     let { month } = req.query;

//     // Agar month empty hai toh current month use karein
//     if (!month || month.trim() === "") {
//       const today = new Date();
//       month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
//     }

//     month = month.trim();
//     console.log(`💰 Processing salaries for month: "${month}"`);

//     const [year, monthNum] = month.split("-").map(Number);

//     // Validate month
//     if (isNaN(year) || isNaN(monthNum) || monthNum < 1 || monthNum > 12) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid month format. Use YYYY-MM"
//       });
//     }

//     const start = new Date(year, monthNum - 1, 1);
//     const end = new Date(year, monthNum, 0, 23, 59, 59, 999);

//     // ✅ DYNAMIC: Calculate actual days and weekoffs for this month
//     const { weekOffs: dynamicWeekOffs, daysInMonth } = calculateWeekOffsForMonth(year, monthNum);

//     console.log(`📅 ${month}: ${daysInMonth} days, ${dynamicWeekOffs} Sundays (Weekoffs)`);

//     // 1️⃣ Employees
//     const employees = await Employee.find({});
//     console.log(`👥 Total employees: ${employees.length}`);

//     // 2️⃣ Attendance for SPECIFIC month
//     const attendanceSummaries = await AttendanceSummary.find({ month });
//     console.log(`📊 Attendance summaries for ${month}: ${attendanceSummaries.length}`);

//     // ✅ MAP attendance by employeeId
//     const attendanceMap = {};
//     attendanceSummaries.forEach(a => {
//       attendanceMap[String(a.employeeId)] = a;
//     });

//     // 3️⃣ Approved leaves for this month
//     const allLeaves = await Leave.find({ status: "approved" });

//     const monthLeaves = allLeaves.filter(leave => {
//       const leaveStart = new Date(leave.startDate);
//       const leaveEnd = new Date(leave.endDate || leave.startDate);
//       return leaveStart <= end && leaveEnd >= start;
//     });

//     console.log(`🍃 Approved leaves for ${month}: ${monthLeaves.length}`);

//     const leavesByEmployee = {};
//     monthLeaves.forEach(l => {
//       if (!leavesByEmployee[l.employeeId]) {
//         leavesByEmployee[l.employeeId] = [];
//       }
//       leavesByEmployee[l.employeeId].push(l);
//     });

//     // 4️⃣ Salary calculation - DYNAMIC VERSION (SIMPLE)
//     const salaryMap = {};

//     employees.forEach(emp => {
//       // ✅ USE DYNAMIC WEEKOFFS FOR EVERYONE (Ignore database weekOffPerMonth)
//       const weekOffs = dynamicWeekOffs; // सभी को same weekoffs मिलेंगे (month के based)

//       // ✅ CORRECT attendance for selected month
//       const empAttendance = attendanceMap[String(emp.employeeId)];

//       const salaryPerMonth = emp.salaryPerMonth || 0;

//       // ✅ CORRECT DAILY RATE: Monthly salary divided by ACTUAL days in month
//       const dailyRate = salaryPerMonth / daysInMonth;

//       // Agar attendance nahi hai is month ke liye, toh 0 consider karein
//       const presentDays = empAttendance?.presentDays || 0;
//       const halfDays = empAttendance?.halfDayWorking || 0;
//       const effectiveWorkingDays = presentDays + (halfDays * 0.5);

//       // ✅ CORRECT CALCULATION: (Working days + WeekOffs) * Daily rate
//       const paidDays = Math.max(0, effectiveWorkingDays + weekOffs);
//       const calculatedSalary = Math.round(paidDays * dailyRate);

//       const empLeaves = leavesByEmployee[emp.employeeId] || [];
//       let totalLeaveDays = 0;
//       const leaveTypes = {};

//       empLeaves.forEach(leave => {
//         const type = leave.leaveType?.toUpperCase() || "UNKNOWN";
//         leaveTypes[type] = (leaveTypes[type] || 0) + 1;
//         totalLeaveDays += 1;
//       });

//       salaryMap[emp.employeeId] = {
//         employeeId: emp.employeeId,
//         name: emp.name,
//         month: month,

//         // Attendance data
//         presentDays: presentDays,
//         halfDayWorking: halfDays,
//         fullDayNotWorking: empAttendance?.fullDayNotWorking || 0,
//         totalWorkingDays: effectiveWorkingDays,

//         // ✅ WeekOffs - DYNAMIC (same for all employees this month)
//         weekOffs: weekOffs,
//         weekOffSource: "dynamic", // Always dynamic calculation
//         weekOffDay: "Sunday", // Default Sunday

//         // Leaves
//         totalLeaves: totalLeaveDays,
//         leaveTypes: totalLeaveDays > 0 ? leaveTypes : "No Leaves",

//         // Salary info
//         salaryPerMonth: salaryPerMonth,
//         salaryPerDay: Number(dailyRate.toFixed(2)),
//         paidDays: paidDays,
//         calculatedSalary: calculatedSalary,
//         calculatedSalaryDisplay: `₹${calculatedSalary}`,

//         // Month info
//         monthDays: daysInMonth,
//         monthName: `${year}-${String(monthNum).padStart(2, '0')}`,
//         weekOffsInfo: `${weekOffs} Sundays in ${month}`
//       };
//     });

//     res.json({
//       success: true,
//       month: month,
//       monthDays: daysInMonth,
//       weekOffsInMonth: dynamicWeekOffs,
//       salaries: Object.values(salaryMap),
//       count: Object.values(salaryMap).length,
//       note: `Dynamic calculation: ${daysInMonth} days, ${dynamicWeekOffs} weekoffs in ${month}`
//     });

//   } catch (error) {
//     console.error("❌ Error in getSalaries:", error);
//     res.status(500).json({
//       success: false,
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Check Month Data - Diagnostic Function
//  */
// exports.checkMonthData = async (req, res) => {
//   try {
//     const { month1, month2 } = req.query;

//     console.log(`🔍 Checking data for months: ${month1} and ${month2}`);

//     // Get summaries for both months
//     const summaries1 = await AttendanceSummary.find({ month: month1 });
//     const summaries2 = await AttendanceSummary.find({ month: month2 });

//     // Get leaves for both months
//     const [year1, monthNum1] = month1.split("-").map(Number);
//     const start1 = new Date(year1, monthNum1 - 1, 1);
//     const end1 = new Date(year1, monthNum1, 0, 23, 59, 59, 999);

//     const [year2, monthNum2] = month2.split("-").map(Number);
//     const start2 = new Date(year2, monthNum2 - 1, 1);
//     const end2 = new Date(year2, monthNum2, 0, 23, 59, 59, 999);

//     const leaves1 = await Leave.find({
//       status: 'approved',
//       $or: [
//         { startDate: { $gte: start1, $lte: end1 } },
//         { endDate: { $gte: start1, $lte: end1 } },
//         { $and: [
//             { startDate: { $lte: start1 } },
//             { endDate: { $gte: end1 } }
//           ]
//         }
//       ]
//     });

//     const leaves2 = await Leave.find({
//       status: 'approved',
//       $or: [
//         { startDate: { $gte: start2, $lte: end2 } },
//         { endDate: { $gte: start2, $lte: end2 } },
//         { $and: [
//             { startDate: { $lte: start2 } },
//             { endDate: { $gte: end2 } }
//           ]
//         }
//       ]
//     });

//     // Find employees with data in both months
//     const employees = await Employee.find({});
//     const crossMonthEmployees = [];

//     employees.forEach(emp => {
//       const inMonth1 = summaries1.find(s => s.employeeId === emp.employeeId);
//       const inMonth2 = summaries2.find(s => s.employeeId === emp.employeeId);
//       const leavesIn1 = leaves1.filter(l => l.employeeId === emp.employeeId);
//       const leavesIn2 = leaves2.filter(l => l.employeeId === emp.employeeId);

//       if (inMonth1 && inMonth2) {
//         crossMonthEmployees.push({
//           employeeId: emp.employeeId,
//           name: emp.name,
//           [month1]: {
//             presentDays: inMonth1.presentDays,
//             totalWorkingDays: inMonth1.totalWorkingDays,
//             leaves: leavesIn1.length
//           },
//           [month2]: {
//             presentDays: inMonth2.presentDays,
//             totalWorkingDays: inMonth2.totalWorkingDays,
//             leaves: leavesIn2.length
//           }
//         });
//       }
//     });

//     res.json({
//       success: true,
//       months: { month1, month2 },
//       summaries: {
//         [month1]: summaries1.length,
//         [month2]: summaries2.length
//       },
//       leaves: {
//         [month1]: leaves1.length,
//         [month2]: leaves2.length
//       },
//       crossMonthEmployees: crossMonthEmployees.length > 0 ? crossMonthEmployees : "No cross-month data found",
//       note: "This is diagnostic only - no data changed"
//     });

//   } catch (error) {
//     console.error('❌ Check error:', error);
//     res.status(500).json({ success: false, error: error.message });
//   }
// };

// const Attendance = require("../models/Attendance");
// const AttendanceSummary = require("../models/AttendanceSummary");
// const Employee = require("../models/Employee");
// const Leave = require("../models/Leave");

// // ✅ YEHI ADD KARNA HAI - Calculate Day Type Function
// const calculateDayType = (hours) => {
//   const h = parseFloat(hours) || 0;

//   // Same logic as in calculateSummary
//   const FULL_DAY_THRESHOLD = 8.80;
//   const HALF_DAY_THRESHOLD = 4;

//   if (h > FULL_DAY_THRESHOLD) {
//     return "full";
//   } else if (h >= HALF_DAY_THRESHOLD) {
//     return "half";
//   } else {
//     return "full_leave";
//   }
// };

// // ✅ HELPER FUNCTION: Calculate dynamic weekoffs for specific day - CORRECTED VERSION
// const calculateWeekOffsForDay = (year, month, targetDay) => {
//   // targetDay: 0=Sunday, 1=Monday, ..., 6=Saturday
//   // month: 1-12 (January = 1, December = 12)

//   const monthIndex = month - 1; // JavaScript month: 0-11
//   const daysInMonth = new Date(year, month, 0).getDate();

//   console.log(`🔢 calculateWeekOffsForDay(${year}, ${month}, ${targetDay}) - Days in month: ${daysInMonth}`);

//   let count = 0;
//   for (let day = 1; day <= daysInMonth; day++) {
//     const currentDate = new Date(year, monthIndex, day);
//     if (currentDate.getDay() === targetDay) {
//       count++;
//     }
//   }

//   console.log(`📊 ${year}-${month.toString().padStart(2, '0')}: ${count} days with day=${targetDay}`);

//   return count;
// };

// // ✅ HELPER: Get day name from number
// const getDayName = (dayNum) => {
//   const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
//   return days[dayNum] || 'Sunday';
// };

// // ✅ EMPLOYEE WEEKOFF MAPPING - TUMHARE ACTUAL DATA KE ACCORDING
// const EMPLOYEE_WEEKOFF_MAP = {
//   // ✅ Sunday weekoff wale employees (5 Sundays in Nov 2025)
//   'EMP001': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP002': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP003': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP004': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP005': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP008': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },

//   // ❌ Kisi aur din weekoff wale employees (Unka count wahi rahega)
//   'EMP006': { weekOffDay: 'Tuesday', dayNum: 2, weekOffType: '0+2', weekOffPerMonth: 2 }, // Example: 2 Tuesdays in Nov 2025
//   'EMP007': { weekOffDay: 'Friday', dayNum: 5, weekOffType: '0+4', weekOffPerMonth: 4 },  // Example: 4 Fridays in Nov 2025

//   // Add all your employees here with their ACTUAL weekoff days
//   // Default Sunday if not specified
// };

// /**
//  * 📌 Get All Attendance Records with Filters
//  */
// exports.getAllAttendance = async (req, res) => {
//   try {
//     const { fromDate, toDate, month, employeeId } = req.query;

//     let query = {};

//     // Date range filter
//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + 'T23:59:59.999Z')
//       };
//     }

//     // Month filter
//     if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     // Employee filter
//     if (employeeId) {
//       query.employeeId = employeeId;
//     }

//     const records = await Attendance.find(query)
//       .sort({ checkInTime: -1 })
//       .lean();

//     res.json({
//       success: true,
//       records: records,
//       count: records.length
//     });

//   } catch (error) {
//     console.error('❌ Error fetching attendance:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching attendance records',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Update Attendance Record (Hours, Region, Comment) - FIXED VERSION
//  */
// exports.updateAttendance = async (req, res) => {
//   try {
//     const { attendanceId, hours, region, reason, employeeId, date, checkInTime, checkOutTime, comment } = req.body;

//     console.log('📝 Update request received:', { attendanceId, hours, region, reason, employeeId, date, checkInTime, checkOutTime });

//     let updatedRecord;
//     let targetDate;

//     // ✅ CASE 1: Update Existing Record
//     if (attendanceId) {
//       const updateData = {};
//       if (hours !== undefined) updateData.totalHours = parseFloat(hours);
//       if (region !== undefined) updateData.region = region;
//       if (reason !== undefined) updateData.reason = reason;
//       if (comment !== undefined) updateData.comment = comment;

//       // Handle time updates
//       if (checkInTime) updateData.checkInTime = new Date(checkInTime);
//       if (checkOutTime) updateData.checkOutTime = new Date(checkOutTime);

//       // Recalculate total hours if times are provided
//       if (checkInTime && checkOutTime) {
//         const start = new Date(checkInTime);
//         const end = new Date(checkOutTime);
//         const diffMs = end - start;
//         const diffHours = diffMs / (1000 * 60 * 60);
//         updateData.totalHours = parseFloat(diffHours.toFixed(2));
//         updateData.status = "checked-out";
//       }

//       // Recalculate day type based on new hours
//       if (updateData.totalHours !== undefined) {
//         const calculatedDayType = calculateDayType(updateData.totalHours);
//         updateData.dayType = calculatedDayType;
//       }

//       updatedRecord = await Attendance.findByIdAndUpdate(
//         attendanceId,
//         updateData,
//         { new: true, runValidators: true }
//       );

//       if (!updatedRecord) {
//         return res.status(404).json({
//           success: false,
//           message: 'Attendance record not found'
//         });
//       }

//       targetDate = updatedRecord.checkInTime;
//     }
//     // ✅ CASE 2: Create New Record (Missing Day)
//     else if (employeeId && date && checkInTime) {
//       if (!checkInTime) {
//         return res.status(400).json({ success: false, message: "Check-in time is required for new record" });
//       }

//       const newCheckIn = new Date(checkInTime);
//       const newCheckOut = checkOutTime ? new Date(checkOutTime) : null;
//       let totalHours = 0;

//       if (newCheckOut) {
//         const diffMs = newCheckOut - newCheckIn;
//         totalHours = parseFloat((diffMs / (1000 * 60 * 60)).toFixed(2));
//       } else if (hours) {
//         totalHours = parseFloat(hours);
//       }

//       updatedRecord = await Attendance.create({
//         employeeId,
//         checkInTime: newCheckIn,
//         checkOutTime: newCheckOut,
//         totalHours: totalHours,
//         reason: reason || "Onsite",
//         comment: comment || "Admin created",
//         status: newCheckOut ? "checked-out" : "checked-in",
//         onsite: reason === "Onsite", // Default assumption
//         dayType: calculateDayType(totalHours)
//       });

//       targetDate = newCheckIn;
//     else {
//       console.log("❌ Missing required fields for update/create:");
//       console.log("attendanceId:", attendanceId);
//       console.log("employeeId:", employeeId);
//       console.log("date:", date);
//       console.log("checkInTime:", checkInTime);

//        return res.status(400).json({
//         success: false,
//         message: 'DEBUG: Attendance ID OR (Employee ID + Date + Check-In) is required'
//       });
//     }

//     console.log('✅ Attendance record saved:', updatedRecord);

//     // 🔥 AUTO RECALCULATE SUMMARY FOR THAT MONTH
//     const d = new Date(targetDate);
//     const monthForSummary = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

//     console.log("🔁 Auto recalculating summary for:", monthForSummary);

//     // Delete old summary of that month
//     await AttendanceSummary.deleteMany({ month: monthForSummary });

//     // Recalculate summary
//     await exports.calculateSummary(
//       { body: { month: monthForSummary } },
//       { json: () => { } } // dummy response
//     );

//     res.json({
//       success: true,
//       message: 'Attendance record updated successfully',
//       record: updatedRecord
//     });

//   } catch (error) {
//     console.error('❌ Error updating attendance:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error updating attendance record',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Save Attendance Summary
//  */
// exports.saveSummary = async (req, res) => {
//   try {
//     const { summaries, fromDate, toDate, month } = req.body;

//     if (!summaries || !Array.isArray(summaries)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid summary data"
//       });
//     }

//     console.log('💾 Saving summary for:', {
//       month,
//       fromDate,
//       toDate,
//       employeeCount: summaries.length
//     });

//     // Remove existing summaries for the same period
//     let deleteQuery = {};
//     if (month) {
//       deleteQuery.month = month;
//     } else if (fromDate && toDate) {
//       deleteQuery.fromDate = fromDate;
//       deleteQuery.toDate = toDate;
//     }

//     if (Object.keys(deleteQuery).length > 0) {
//       await AttendanceSummary.deleteMany(deleteQuery);
//       console.log('🗑️ Cleared existing summaries for period');
//     }

//     // Prepare data for insertion with updated field names
//     const insertData = summaries.map((summary) => ({
//       employeeId: summary.employeeId,
//       name: summary.name,
//       month: summary.month,
//       presentDays: summary.presentDays || 0,
//       lateDays: summary.lateDays || 0,
//       onsiteDays: summary.onsiteDays || 0,
//       halfDayWorking: summary.halfDayWorking || summary.halfDayLeaves || 0,
//       fullDayNotWorking: summary.fullDayNotWorking || summary.fullDayLeaves || 0,
//       totalWorkingDays: summary.totalWorkingDays || 0,
//       fromDate: fromDate || null,
//       toDate: toDate || null,
//       calculatedSalary: summary.calculatedSalary || 0,
//       workingDays: summary.workingDays || 0,
//       overTimeHours: summary.overTimeHours || 0,
//       onsiteYesDays: summary.onsiteYesDays || 0,
//       onsiteNoDays: summary.onsiteNoDays || 0,
//       reasonCount: summary.reasonCount || {
//         onsite: 0,
//         fieldWork: 0,
//         workFromHome: 0
//       },
//       extraWork: summary.extraWork || {
//         extraDays: 0,
//         extraHours: 0,
//         bonus: 0,
//         deductions: 0,
//         reason: ""
//       },
//       createdAt: new Date()
//     }));

//     const result = await AttendanceSummary.insertMany(insertData);

//     console.log('✅ Summary saved successfully:', result.length, 'records');

//     res.json({
//       success: true,
//       message: "Summary saved successfully",
//       count: result.length,
//       data: result
//     });

//   } catch (err) {
//     console.error('❌ Error saving summary:', err);
//     res.status(500).json({
//       success: false,
//       message: err.message
//     });
//   }
// };

// /**
//  * 📌 Get Saved Summary - ✅ FIXED: Auto-correct wrong data
//  */
// exports.getSummary = async (req, res) => {
//   try {
//     const { month, fromDate, toDate, employeeId } = req.query;

//     console.log("📥 GetSummary API Called with:", { month, fromDate, toDate, employeeId });

//     let filter = {};

//     // Date range filter
//     if (fromDate && toDate) {
//       filter.createdAt = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59.999Z")
//       };
//     }

//     // Month filter
//     if (month) {
//       filter.month = month;
//     }

//     // Employee filter
//     if (employeeId) {
//       filter.employeeId = employeeId;
//     }

//     console.log("🔍 Database Filter:", filter);

//     let data = await AttendanceSummary.find(filter).sort({ createdAt: -1 });

//     console.log("✅ Found records:", data.length);

//     // ✅ FIXED: Auto-correct wrong data for current month (DISABLED TO RESPECT MANUAL EDITS)
//     const today = new Date();
//     // const currentYear = today.getFullYear();
//     // const currentMonth = today.getMonth() + 1;
//     // const currentDay = today.getDate();

//     const correctedData = data.map(summary => {
//       /* 
//       // ❌ DISABLE AUTO-CORRECT: Use DB values as truth (User edits are priority)
//       if (summary.month) {
//         const [year, monthNum] = summary.month.split('-').map(Number);

//         // Only correct if current month
//         if (year === currentYear && monthNum === currentMonth) {
//           const summaryObj = summary.toObject(); // Convert to plain object

//           // Get corrected values
//           const correctedPresent = Math.min(summary.presentDays, currentDay);
//           const correctedLate = Math.min(summary.lateDays, currentDay);
//           const correctedOnsite = Math.min(summary.onsiteDays, currentDay);
//           const correctedHalf = Math.min(summary.halfDayWorking, currentDay);
//           const correctedFullLeave = Math.min(summary.fullDayNotWorking, currentDay);
//           const correctedTotal = correctedPresent + (correctedHalf * 0.5);

//           return {
//             ...summaryObj,
//             presentDays: correctedPresent,
//             lateDays: correctedLate,
//             onsiteDays: correctedOnsite,
//             halfDayWorking: correctedHalf,
//             fullDayNotWorking: correctedFullLeave,
//             totalWorkingDays: correctedTotal
//           };
//         }
//       }
//       */
//       return summary;
//     });

//     res.json({
//       success: true,
//       count: data.length, // data.length is correct
//       summary: data,      // Return raw DB data
//       note: "Data from DB (Manual edits respected)"
//     });
//   } catch (err) {
//     console.error('❌ Error fetching summary:', err);
//     res.status(500).json({
//       success: false,
//       message: err.message
//     });
//   }
// };

// /**
//  * 📌 Calculate Summary from Raw Data - COMPLETELY FIXED VERSION (November-December Separate)
//  */
// exports.calculateSummary = async (req, res) => {
//   try {
//     const { fromDate, toDate, month } = req.body;

//     let query = {};

//     console.log("📥 CalculateSummary called with:", { month, fromDate, toDate });

//     // 🔍 Use a separate variable for processed month
//     let processedMonth = month;

//     // 🔍 STRICT MONTH FILTERING
//     if (processedMonth) {
//       const [year, m] = processedMonth.split("-");
//       const start = new Date(year, m - 1, 1);

//       // Month ka exact last day
//       let end = new Date(year, m, 0, 23, 59, 59, 999);

//       // Agar current month hai, toh sirf aaj tak
//       const today = new Date();
//       const currentYear = today.getFullYear();
//       const currentMonth = today.getMonth() + 1;

//       if (parseInt(year) === currentYear && parseInt(m) === currentMonth) {
//         end = new Date(today);
//         end.setHours(23, 59, 59, 999);
//         console.log("✅ Current month detected. Limiting to today:", end);
//       }

//       query.checkInTime = { $gte: start, $lte: end };
//       console.log("📅 STRICT Month filter applied:", processedMonth, "from", start, "to", end);

//     } else if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59.999Z")
//       };
//       console.log("📅 Date range filter applied:", fromDate, toDate);

//       // If no month but date range, calculate month from fromDate
//       if (fromDate) {
//         const date = new Date(fromDate);
//         processedMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
//       }
//     } else {
//       // Default: current month
//       const today = new Date();
//       const start = new Date(today.getFullYear(), today.getMonth(), 1);
//       const end = new Date(today);
//       end.setHours(23, 59, 59, 999);

//       query.checkInTime = { $gte: start, $lte: end };
//       processedMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
//       console.log("📅 No filter, using current month:", processedMonth);
//     }

//     console.log("🔍 MongoDB Query:", JSON.stringify(query));
//     console.log("📆 Processing month:", processedMonth);

//     // 🟦 Fetch attendance + employees
//     const attendanceRecords = await Attendance.find(query).sort({ checkInTime: -1 });
//     const employees = await Employee.find({});

//     console.log("📊 Attendance records found:", attendanceRecords.length);
//     console.log("👥 Employees found:", employees.length);

//     // DEBUG: Check months in fetched records
//     if (attendanceRecords.length > 0) {
//       const monthsInRecords = [...new Set(attendanceRecords.map(rec => {
//         const d = new Date(rec.checkInTime);
//         return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
//       }))];
//       console.log("📆 Months found in attendance records:", monthsInRecords);
//     }

//     // Constants
//     const FULL_DAY_THRESHOLD = 8.80;
//     const HALF_DAY_THRESHOLD = 4;

//     const calculateDayType = (hrs) => {
//       const h = parseFloat(hrs) || 0;

//       if (h > FULL_DAY_THRESHOLD) {
//         return "full";
//       } else if (h >= HALF_DAY_THRESHOLD) {
//         return "half";
//       } else {
//         return "full_leave";
//       }
//     };

//     const summaryMap = {};
//     const processedDates = {};

//     // 🔴 MAIN FIX: Strict month filtering during processing
//     attendanceRecords.forEach((rec) => {
//       if (!rec.employeeId || !rec.checkInTime) return;

//       const employeeId = rec.employeeId;
//       const checkInDate = new Date(rec.checkInTime);
//       const dateKey = checkInDate.toISOString().split("T")[0];

//       // ✅ STRICT CHECK: Record का month processedMonth से match होना चाहिए
//       const recordMonth = `${checkInDate.getFullYear()}-${String(checkInDate.getMonth() + 1).padStart(2, "0")}`;

//       if (processedMonth && recordMonth !== processedMonth) {
//         // Skip records from different months
//         console.log(`⏩ SKIPPING: ${employeeId} - Record from ${recordMonth}, but processing ${processedMonth}`);
//         return;
//       }

//       // Future date check
//       const today = new Date();
//       if (checkInDate > today) {
//         console.log(`⏭️ Skipping future date: ${employeeId} - ${checkInDate}`);
//         return;
//       }

//       // Initialize summary
//       if (!summaryMap[employeeId]) {
//         const emp = employees.find((e) => e.employeeId === employeeId) || {};

//         summaryMap[employeeId] = {
//           employeeId,
//           name: emp.name || `Employee ${employeeId}`,
//           month: processedMonth,

//           presentDays: 0,
//           lateDays: 0,
//           onsiteDays: 0,

//           onsiteYesDays: 0,
//           onsiteNoDays: 0,

//           reasonCount: {
//             onsite: 0,
//             fieldWork: 0,
//             workFromHome: 0
//           },

//           halfDayWorking: 0,
//           fullDayNotWorking: 0,
//           totalWorkingDays: 0,

//           overTimeHours: 0,

//           workingDays: 0,
//           calculatedSalary: 0,
//           totalRecords: 0
//         };

//         processedDates[employeeId] = new Set();
//       }

//       // Skip duplicate date
//       if (processedDates[employeeId].has(dateKey)) {
//         console.log(`⏩ Skipping duplicate date for ${employeeId}: ${dateKey}`);
//         return;
//       }
//       processedDates[employeeId].add(dateKey);

//       // Hours calculation
//       let hours = 0;
//       if (rec.totalHours !== undefined) {
//         hours = parseFloat(rec.totalHours);
//       } else if (rec.checkOutTime) {
//         hours = (new Date(rec.checkOutTime) - new Date(rec.checkInTime)) / (1000 * 60 * 60);
//       }

//       const STANDARD_HOURS = 9;
//       const extraHours = Math.max(hours - STANDARD_HOURS, 0);

//       // OT accumulate
//       summaryMap[employeeId].overTimeHours += Number(extraHours.toFixed(2));

//       // Day type
//       const type = calculateDayType(hours);

//       console.log(`📊 ${employeeId} - ${dateKey}: ${hours.toFixed(2)}h = ${type}`);

//       if (type === "full") {
//         summaryMap[employeeId].presentDays += 1;
//         summaryMap[employeeId].totalWorkingDays += 1;
//       } else if (type === "half") {
//         summaryMap[employeeId].halfDayWorking += 1;
//         summaryMap[employeeId].totalWorkingDays += 0.5;
//       } else if (type === "full_leave") {
//         summaryMap[employeeId].fullDayNotWorking += 1;
//       }

//       // Late check-in
//       const hour = checkInDate.getHours();
//       const minute = checkInDate.getMinutes();
//       if (hour > 10 || (hour === 10 && minute > 0)) {
//         summaryMap[employeeId].lateDays += 1;
//       }

//       // Onsite days
//       if (rec.onsite === true) {
//         summaryMap[employeeId].onsiteDays += 1;
//         summaryMap[employeeId].onsiteYesDays += 1;
//       } else {
//         summaryMap[employeeId].onsiteNoDays += 1;
//       }

//       summaryMap[employeeId].totalRecords += 1;
//     });

//     const summaryArray = Object.values(summaryMap);

//     console.log("📋 Summary calculated for", processedMonth + ":", summaryArray.length, "employees");

//     // Current month adjustment
//     if (processedMonth) {
//       const now = new Date();
//       const [selectedYear, selectedMonth] = processedMonth.split('-').map(Number);
//       const currentYear = now.getFullYear();
//       const currentMonth = now.getMonth() + 1;
//       const currentDay = now.getDate();

//       if (selectedYear === currentYear && selectedMonth === currentMonth) {
//         console.log("✅ Adjusting for current month, max days:", currentDay);

//         summaryArray.forEach(emp => {
//           const correctedPresent = Math.min(emp.presentDays, currentDay);
//           const correctedLate = Math.min(emp.lateDays, currentDay);
//           const correctedOnsite = Math.min(emp.onsiteDays, currentDay);
//           const correctedHalf = Math.min(emp.halfDayWorking, currentDay);
//           const correctedFullLeave = Math.min(emp.fullDayNotWorking, currentDay);
//           const correctedTotal = correctedPresent + (correctedHalf * 0.5);

//           emp.presentDays = correctedPresent;
//           emp.lateDays = correctedLate;
//           emp.onsiteDays = correctedOnsite;
//           emp.halfDayWorking = correctedHalf;
//           emp.fullDayNotWorking = correctedFullLeave;
//           emp.totalWorkingDays = correctedTotal;
//         });
//       }
//     }

//     // ✅ PRESERVE MANUAL EDITS (Extra Work)
//     // Before deleting, fetch existing summaries to keep 'extraWork' and specific manual overrides
//     let existingSummariesMap = {};
//     if (processedMonth) {
//       const existingData = await AttendanceSummary.find({ month: processedMonth });
//       existingData.forEach(doc => {
//         existingSummariesMap[doc.employeeId] = doc;
//       });
//       console.log(`💾 Preserving edits for ${existingData.length} employees`);
//     }

//     // ✅ SAVE TO DATABASE (ONLY for this month)
//     if (summaryArray.length > 0 && processedMonth) {
//       // Delete ONLY summaries for this specific month
//       const deleteFilter = { month: processedMonth };

//       console.log("🗑️ Deleting existing summaries for:", processedMonth);

//       const deleteResult = await AttendanceSummary.deleteMany(deleteFilter);
//       console.log(`🗑️ Deleted ${deleteResult.deletedCount} existing summaries for ${processedMonth}`);

//       // Save new summaries with CORRECT month
//       const summariesToSave = summaryArray.map(summary => {
//         const existing = existingSummariesMap[summary.employeeId];

//         // Merge preserved data
//         let preservedExtraWork = existing?.extraWork || {};

//         return {
//           ...summary,
//           month: processedMonth,
//           extraWork: preservedExtraWork, // ✅ Restore extra work
//           // potentially restore calculatedSalary if we want to lock it, 
//           // but better to let it re-calculate based on new days + preserved extra
//           // calculatedSalary: existing?.calculatedSalary || summary.calculatedSalary, 
//           fromDate: fromDate || null,
//           toDate: toDate || null,
//           calculatedAt: new Date(),
//           createdAt: new Date()
//         };
//       });

//       const savedSummaries = await AttendanceSummary.insertMany(summariesToSave);
//       console.log(`💾 Saved ${savedSummaries.length} summaries for ${processedMonth}`);

//       // Verify what was saved
//       const verifyData = await AttendanceSummary.find({ month: processedMonth });
//       console.log(`✅ Verification: ${verifyData.length} records now in DB for ${processedMonth}`);
//     }

//     res.json({
//       success: true,
//       count: summaryArray.length,
//       summary: summaryArray,
//       month: processedMonth,
//       message: `Summary calculated and saved successfully for ${processedMonth}`
//     });

//   } catch (err) {
//     console.error('❌ Error calculating summary:', err);
//     res.status(500).json({
//       success: false,
//       message: err.message
//     });
//   }
// };

// /**
//  * 📌 Get Employee Details for Specific Employee
//  */
// exports.getEmployeeDetails = async (req, res) => {
//   try {
//     const { employeeId, fromDate, toDate, month } = req.query;

//     if (!employeeId) {
//       return res.status(400).json({
//         success: false,
//         message: 'Employee ID is required'
//       });
//     }

//     console.log('🔍 Fetching details for employee:', employeeId, { fromDate, toDate, month });

//     let query = { employeeId };

//     // Date range filter
//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + 'T23:59:59.999Z')
//       };
//     }

//     // Month filter
//     if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     const details = await Attendance.find(query)
//       .sort({ checkInTime: -1 })
//       .lean();

//     console.log('📋 Details found:', details.length);

//     // Get employee info
//     const employee = await Employee.findOne({ employeeId });

//     res.json({
//       success: true,
//       employee: employee || { employeeId, name: 'Unknown' },
//       details: details,
//       count: details.length
//     });

//   } catch (error) {
//     console.error('❌ Error fetching employee details:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching employee details',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Fix Wrong Summary Data (Without Deleting) - ✅ NEW FUNCTION ADDED
//  */
// exports.fixSummaryData = async (req, res) => {
//   try {
//     const { month } = req.body;

//     if (!month) {
//       return res.status(400).json({
//         success: false,
//         message: "Month is required (e.g., 2025-12)"
//       });
//     }

//     const today = new Date();
//     const currentYear = today.getFullYear();
//     const currentMonth = today.getMonth() + 1;
//     const currentDay = today.getDate();

//     const [year, monthNum] = month.split('-').map(Number);

//     console.log(`🔧 Fixing summary data for ${month}, current day: ${currentDay}`);

//     let updateCount = 0;

//     if (year === currentYear && monthNum === currentMonth) {
//       // Current month hai - limit to current day
//       const summaries = await AttendanceSummary.find({ month });

//       for (const summary of summaries) {
//         // Calculate new correct values
//         const correctedPresent = Math.min(summary.presentDays, currentDay);
//         const correctedLate = Math.min(summary.lateDays, currentDay);
//         const correctedOnsite = Math.min(summary.onsiteDays, currentDay);
//         const correctedHalf = Math.min(summary.halfDayWorking, currentDay);
//         const correctedFullLeave = Math.min(summary.fullDayNotWorking, currentDay);
//         const correctedTotal = correctedPresent + (correctedHalf * 0.5);

//         // Update if needed
//         if (summary.presentDays !== correctedPresent ||
//           summary.lateDays !== correctedLate ||
//           summary.totalWorkingDays !== correctedTotal) {

//           await AttendanceSummary.findByIdAndUpdate(
//             summary._id,
//             {
//               presentDays: correctedPresent,
//               lateDays: correctedLate,
//               onsiteDays: correctedOnsite,
//               halfDayWorking: correctedHalf,
//               fullDayNotWorking: correctedFullLeave,
//               totalWorkingDays: correctedTotal
//             }
//           );

//           updateCount++;
//           console.log(`✅ Fixed ${summary.employeeId}: present ${summary.presentDays} → ${correctedPresent} days`);
//         }
//       }
//     } else {
//       // Past month hai - kuch mat karo
//       console.log(`ℹ️ ${month} is past month, no fix needed`);
//     }

//     res.json({
//       success: true,
//       message: `Fixed ${updateCount} summary records for ${month}`,
//       fixedCount: updateCount
//     });

//   } catch (error) {
//     console.error('❌ Error fixing summary:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fixing summary data',
//       error: error.message
//     });
//   }
// };


// /**
//  * 📌 Get Salaries - WITH EMPLOYEE-SPECIFIC WEEKOFF CALCULATION - UPDATED VERSION
//  */
// exports.getSalaries = async (req, res) => {
//   try {
//     let { month } = req.query;

//     if (!month || month.trim() === "") {
//       const today = new Date();
//       month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
//     }

//     month = month.trim();
//     console.log(`💰 Processing salaries for month: "${month}"`);

//     const [year, monthNum] = month.split("-").map(Number);

//     if (isNaN(year) || isNaN(monthNum)) {
//       return res.status(400).json({ success: false, message: "Invalid month" });
//     }

//     const start = new Date(year, monthNum - 1, 1);
//     const end = new Date(year, monthNum, 0, 23, 59, 59, 999);
//     const daysInMonth = new Date(year, monthNum, 0).getDate();

//     const employees = await Employee.find({});
//     const attendanceSummaries = await AttendanceSummary.find({ month });

//     // Fetch all approved leaves that might overlap with the month
//     // More robust query for string dates
//     const allApprovedLeaves = await Leave.find({
//       status: "approved",
//       $or: [
//         { startDate: { $regex: `^${month}` } },
//         { endDate: { $regex: `^${month}` } }
//       ]
//     });

//     console.log(`🔍 DEBUG: Found ${attendanceSummaries.length} summaries for month ${month}`);
//     if (attendanceSummaries.length > 0) {
//       const sample = attendanceSummaries[0];
//       console.log(`🔍 DEBUG SAMPLE (${sample.employeeId}): calculatedSalary=${sample.calculatedSalary}, extraWork=${JSON.stringify(sample.extraWork)}`);
//     }

//     const attendanceMap = {};
//     attendanceSummaries.forEach(a => {
//       attendanceMap[a.employeeId] = a;
//     });

//     const sundaysInMonth = calculateWeekOffsForDay(year, monthNum, 0);

//     const salaryMap = {};

//     employees.forEach(emp => {
//       let weekOffDay = emp.weekOffDay || "Sunday";
//       const dayMap = {
//         Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3,
//         Thursday: 4, Friday: 5, Saturday: 6
//       };
//       const weekOffDayNum = dayMap[weekOffDay] ?? 0;

//       let weekOffs = 0;
//       let weekOffSource = "default";

//       // ✅ UPDATED LOGIC - WeekOffType ke hisaab se
//       if (emp.weekOffType === '0+2') {
//         // Fixed 2 days
//         weekOffs = 2;
//         weekOffSource = "0+2_fixed";
//       }
//       else if (emp.weekOffType === '0+4') {
//         // Fixed 4 days
//         weekOffs = 4;
//         weekOffSource = "0+4_fixed";
//       }
//       else if (emp.weekOffType === 'manual') {
//         // Manual value
//         weekOffs = emp.weekOffPerMonth || 4;
//         weekOffSource = "manual";
//       }
//       // Legacy support for old data
//       else if (emp.weekOffPerMonth === 4 && weekOffDay === "Sunday") {
//         // ✅ 4 Sunday → 5 only if 5 Sundays exist
//         weekOffs = sundaysInMonth === 5 ? 5 : 4;
//         weekOffSource = "0+4_sunday_auto";
//       }
//       else if (emp.weekOffPerMonth === 2) {
//         // ❌ NEVER increase
//         weekOffs = 2;
//         weekOffSource = "0+2_fixed_no_increment";
//       }
//       else if (typeof emp.weekOffPerMonth === "number") {
//         // Any other fixed value
//         weekOffs = emp.weekOffPerMonth;
//         weekOffSource = "fixed_from_db";
//       }
//       else {
//         // Fully dynamic (fallback)
//         weekOffs = calculateWeekOffsForDay(year, monthNum, weekOffDayNum);
//         weekOffSource = "dynamic";
//       }

//       const empAttendance = attendanceMap[emp.employeeId];
//       const presentDays = empAttendance?.presentDays || 0;
//       const halfDays = empAttendance?.halfDayWorking || 0;
//       const effectiveWorkingDays = presentDays + (halfDays * 0.5);

//       const salaryPerMonth = emp.salaryPerMonth || 0;
//       const dailyRate = salaryPerMonth / daysInMonth;

//       // === NEW: LEAVE CALCULATION ===
//       // 1. Filter leaves for this month and employee
//       const empLeaves = allApprovedLeaves.filter(l => l.employeeId === emp.employeeId);

//       let paidLeaveDays = 0;
//       empLeaves.forEach(leave => {
//         // Parse dates
//         const leaveStart = new Date(leave.startDate);
//         const leaveEnd = new Date(leave.endDate);

//         // Count days in current month
//         const overlapStart = new Date(Math.max(leaveStart, start));
//         const overlapEnd = new Date(Math.min(leaveEnd, end));

//         if (overlapStart <= overlapEnd) {
//           const diffTime = Math.abs(overlapEnd - overlapStart);
//           const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

//           // Only paid leaves
//           if (["CL", "EL", "COFF", "Casual Leave", "Earned Leave", "Comp Off"].includes(leave.leaveType)) {
//             paidLeaveDays += diffDays;
//           }
//         }
//       });

//       const paidDays = effectiveWorkingDays + weekOffs + paidLeaveDays;

//       // ✅ CHECK FOR STORED PAYROLL DATA
//       const storedExtraWork = empAttendance?.extraWork || {
//         extraDays: 0,
//         extraHours: 0,
//         bonus: 0,
//         deductions: 0,
//         reason: ""
//       };

//       // Base calculated salary from attendance (including leaves)
//       let calculatedSalary = Math.round(paidDays * dailyRate);

//       // Add Extras if they exist
//       if (storedExtraWork) {
//         const extraDaysAmount = (storedExtraWork.extraDays || 0) * dailyRate;
//         const bonus = storedExtraWork.bonus || 0;
//         const deductions = storedExtraWork.deductions || 0;

//         calculatedSalary = Math.round(calculatedSalary + extraDaysAmount + bonus - deductions);
//       }

//       // If manual overwrite exists and it's higher/different? 
//       // User request: "mere edit ko bhi backend se lao"
//       // If we have a stored calculatedSalary which implies manual edit, maybe prefer it?
//       // But usually we want Dynamic Base + Fixed Extras. 
//       // The logic above (Dynamic Base + Saved Extras) is best for ongoing month.
//       // If stored salary is preferred (frozen):
//       if (empAttendance?.calculatedSalary) {
//         // Optionally prefer the stored one if it was manually "Saved"
//         calculatedSalary = empAttendance.calculatedSalary;
//       }

//       salaryMap[emp.employeeId] = {
//         employeeId: emp.employeeId,
//         name: emp.name,
//         month,
//         presentDays,
//         extraWork: storedExtraWork, // ✅ Return extra work details
//         halfDayWorking: halfDays,
//         totalWorkingDays: effectiveWorkingDays,
//         weekOffs,
//         weekOffDay,
//         weekOffType: emp.weekOffType || (emp.weekOffPerMonth === 2 ? '0+2' : '0+4'),
//         weekOffSource,
//         salaryPerMonth,
//         salaryPerDay: Number(dailyRate.toFixed(2)),
//         paidDays,
//         calculatedSalary,
//         calculatedSalaryDisplay: `₹${calculatedSalary}`,
//         monthDays: daysInMonth
//       };
//     });

//     res.json({
//       success: true,
//       month,
//       salaries: Object.values(salaryMap),
//       count: Object.values(salaryMap).length,
//       monthDays: daysInMonth, // ✅ Return total days in month
//       note: "0+2: 2 days | 0+4: 4 days | Manual: user defined"
//     });

//   } catch (error) {
//     console.error("❌ Error in getSalaries:", error);
//     res.status(500).json({ success: false, error: error.message });
//   }
// };


// /**
//  * 📌 Update Employee WeekOff Configuration - ENHANCED VERSION
//  */
// exports.updateWeekOffConfig = async (req, res) => {
//   try {
//     const { employeeId, weekOffDay, weekOffPerMonth, weekOffType } = req.body;

//     if (!employeeId || !weekOffDay) {
//       return res.status(400).json({
//         success: false,
//         message: "Employee ID and WeekOff Day are required"
//       });
//     }

//     // Day name to number mapping
//     const dayMap = {
//       'Sunday': 0,
//       'Monday': 1,
//       'Tuesday': 2,
//       'Wednesday': 3,
//       'Thursday': 4,
//       'Friday': 5,
//       'Saturday': 6
//     };

//     if (!dayMap.hasOwnProperty(weekOffDay)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid weekoff day. Use: Sunday, Monday, Tuesday, Wednesday, Thursday, Friday, Saturday"
//       });
//     }

//     const updateData = {
//       weekOffDay
//     };

//     // ✅ NEW LOGIC: weekOffType ke hisaab se weekOffPerMonth set karo
//     if (weekOffType === '0+2') {
//       updateData.weekOffPerMonth = 2;
//       updateData.weekOffType = '0+2';
//     }
//     else if (weekOffType === '0+4') {
//       updateData.weekOffPerMonth = 4;
//       updateData.weekOffType = '0+4';
//     }
//     else if (weekOffType === 'manual') {
//       // Agar manual value di gayi hai to use karo
//       if (typeof weekOffPerMonth === "number" && weekOffPerMonth > 0) {
//         updateData.weekOffPerMonth = weekOffPerMonth;
//         updateData.weekOffType = 'manual';
//       } else {
//         // Manual select kiya lekin value nahi di, to 4 by default
//         updateData.weekOffPerMonth = 4;
//         updateData.weekOffType = '0+4';
//       }
//     }
//     else if (typeof weekOffPerMonth === "number" && weekOffPerMonth > 0) {
//       // Old format support
//       updateData.weekOffPerMonth = weekOffPerMonth;
//       updateData.weekOffType = weekOffPerMonth === 2 ? '0+2' : '0+4';
//     }
//     else {
//       // Kuch nahi select kiya, to default 4
//       updateData.weekOffPerMonth = 4;
//       updateData.weekOffType = '0+4';
//     }

//     // Update the hardcoded mapping
//     EMPLOYEE_WEEKOFF_MAP[employeeId] = {
//       weekOffDay: weekOffDay,
//       dayNum: dayMap[weekOffDay],
//       weekOffPerMonth: updateData.weekOffPerMonth,
//       weekOffType: updateData.weekOffType
//     };

//     const updatedEmp = await Employee.findOneAndUpdate(
//       { employeeId },
//       updateData,
//       { new: true }
//     );

//     if (!updatedEmp) {
//       return res.status(404).json({
//         success: false,
//         message: "Employee not found"
//       });
//     }



//     console.log(`✅ Updated weekoff for ${employeeId}: ${weekOffDay}, type: ${updateData.weekOffType}, days: ${updateData.weekOffPerMonth}`);

//     res.json({
//       success: true,
//       message: `WeekOff updated for ${employeeId}`,
//       config: EMPLOYEE_WEEKOFF_MAP[employeeId],
//       updatedEmp: updatedEmp
//     });

//   } catch (error) {
//     console.error('❌ Error updating weekoff config:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error updating weekoff configuration',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Get WeekOff Configuration
//  */
// exports.getWeekOffConfig = async (req, res) => {
//   try {
//     res.json({
//       success: true,
//       config: EMPLOYEE_WEEKOFF_MAP,
//       count: Object.keys(EMPLOYEE_WEEKOFF_MAP).length,
//       note: "Current employee weekoff configuration"
//     });
//   } catch (error) {
//     console.error('❌ Error getting weekoff config:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching weekoff configuration',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Check Month Data - Diagnostic Function
//  */
// exports.checkMonthData = async (req, res) => {
//   try {
//     const { month1, month2 } = req.query;

//     console.log(`🔍 Checking data for months: ${month1} and ${month2}`);

//     // Get summaries for both months
//     const summaries1 = await AttendanceSummary.find({ month: month1 });
//     const summaries2 = await AttendanceSummary.find({ month: month2 });

//     // Get leaves for both months
//     const [year1, monthNum1] = month1.split("-").map(Number);
//     const start1 = new Date(year1, monthNum1 - 1, 1);
//     const end1 = new Date(year1, monthNum1, 0, 23, 59, 59, 999);

//     const [year2, monthNum2] = month2.split("-").map(Number);
//     const start2 = new Date(year2, monthNum2 - 1, 1);
//     const end2 = new Date(year2, monthNum2, 0, 23, 59, 59, 999);

//     const leaves1 = await Leave.find({
//       status: 'approved',
//       $or: [
//         { startDate: { $gte: start1, $lte: end1 } },
//         { endDate: { $gte: start1, $lte: end1 } },
//         {
//           $and: [
//             { startDate: { $lte: start1 } },
//             { endDate: { $gte: end1 } }
//           ]
//         }
//       ]
//     });

//     const leaves2 = await Leave.find({
//       status: 'approved',
//       $or: [
//         { startDate: { $gte: start2, $lte: end2 } },
//         { endDate: { $gte: start2, $lte: end2 } },
//         {
//           $and: [
//             { startDate: { $lte: start2 } },
//             { endDate: { $gte: end2 } }
//           ]
//         }
//       ]
//     });

//     // Find employees with data in both months
//     const employees = await Employee.find({});
//     const crossMonthEmployees = [];

//     employees.forEach(emp => {
//       const inMonth1 = summaries1.find(s => s.employeeId === emp.employeeId);
//       const inMonth2 = summaries2.find(s => s.employeeId === emp.employeeId);
//       const leavesIn1 = leaves1.filter(l => l.employeeId === emp.employeeId);
//       const leavesIn2 = leaves2.filter(l => l.employeeId === emp.employeeId);

//       if (inMonth1 && inMonth2) {
//         crossMonthEmployees.push({
//           employeeId: emp.employeeId,
//           name: emp.name,
//           [month1]: {
//             presentDays: inMonth1.presentDays,
//             totalWorkingDays: inMonth1.totalWorkingDays,
//             leaves: leavesIn1.length
//           },
//           [month2]: {
//             presentDays: inMonth2.presentDays,
//             totalWorkingDays: inMonth2.totalWorkingDays,
//             leaves: leavesIn2.length
//           }
//         });
//       }
//     });

//     res.json({
//       success: true,
//       months: { month1, month2 },
//       summaries: {
//         [month1]: summaries1.length,
//         [month2]: summaries2.length
//       },
//       leaves: {
//         [month1]: leaves1.length,
//         [month2]: leaves2.length
//       },
//       crossMonthEmployees: crossMonthEmployees.length > 0 ? crossMonthEmployees : "No cross-month data found",
//       note: "This is diagnostic only - no data changed"
//     });

//   } catch (error) {
//     console.error('❌ Check error:', error);
//     res.status(500).json({ success: false, error: error.message });
//   }
// };


// // ============================================================================
// // 🚀 DYNAMIC SHIFT LOGIC IMPLEMENTATION (Added by Assistant)
// // ============================================================================

// /**
//  * 🛠️ Helper: Get Default Shift Time
//  */
// const getDefaultShiftTime = (shiftType) => {
//   switch (shiftType) {
//     case "Morning": return { start: "06:00", end: "15:00" }; // 9 hours
//     case "Evening": return { start: "14:00", end: "23:00" }; // 9 hours
//     case "Night": return { start: "22:00", end: "07:00" }; // 9 hours
//     case "General": return { start: "10:00", end: "19:00" }; // 9 hours
//     default: return { start: "10:00", end: "19:00" };
//   }
// };

// /**
//  * 🛠️ Helper: Get Employee Shift
//  */
// const getEmployeeShift = (employeeId, shiftsData, masterShifts) => {
//   if (!shiftsData || !masterShifts) return null;

//   // Find assigned shift
//   let assignedShift = shiftsData.find(
//     (s) =>
//       s.employeeAssignment &&
//       (s.employeeAssignment.employeeId === employeeId || s.employeeAssignment.employeeId === String(employeeId))
//   );

//   let startTime = "10:00";
//   let endTime = "19:00";
//   let shiftName = "General";
//   let shiftType = "General";

//   if (assignedShift && assignedShift.employeeAssignment) {
//     shiftName = assignedShift.shiftName;
//     shiftType = assignedShift.shiftType;

//     const empAssign = assignedShift.employeeAssignment;

//     if (empAssign.startTime && empAssign.endTime) {
//       startTime = empAssign.startTime;
//       endTime = empAssign.endTime;
//     } else if (empAssign.selectedTimeRange) {
//       // Parse "10:00 - 19:00"
//       const parts = empAssign.selectedTimeRange.split("-").map(p => p.trim());
//       if (parts.length === 2) {
//         startTime = parts[0];
//         endTime = parts[1];
//       }
//     }
//   }

//   // Calculate Duration
//   let duration = 9;
//   if (startTime && endTime) {
//     const start = new Date(`2000-01-01T${startTime}`);
//     const end = new Date(`2000-01-01T${endTime}`);
//     if (end < start) end.setDate(end.getDate() + 1); // Cross midnight

//     const diff = (end - start) / (1000 * 60 * 60);
//     duration = Number(diff.toFixed(2));
//   }

//   return {
//     name: shiftName,
//     type: shiftType,
//     startTime: startTime,
//     endTime: endTime,
//     duration: duration
//   };
// };

// /**
//  * 🛠️ Helper: Calculate Day Type
//  */
// const calculateShiftDayType = (hours, shiftDuration) => {
//   const h = parseFloat(hours) || 0;

//   // 🟢 SHORT SHIFTS (3 - 6 Hours)
//   if (shiftDuration >= 3 && shiftDuration <= 6) {
//     if (h < 2.25) return "full_leave";
//     if (h >= 2.25 && h <= 3.49) return "half";  // Use <= 3.49 for strict compliance
//     return "full"; // 3.5+
//   }

//   // 🟣 STANDARD SHIFTS (8 - 12 Hours)
//   // Note: What about 7 hours? Assuming standard logic applies or falls through.
//   // User specified 8-12. Let's make the fallback standard.
//   else {
//     if (h < 4.5) return "full_leave";
//     if (h >= 4.5 && h <= 8.79) return "half"; // Use <= 8.79
//     return "full"; // 8.8+
//   }
// };

// /**
//  * 🛠️ Helper: Calculate Overtime (Based on Shift End Time)
//  */
// const calculateShiftOT = (checkOutTime, shiftEndTimeStr, checkInTime) => {
//   if (!checkOutTime || !shiftEndTimeStr) return 0;

//   const checkOut = new Date(checkOutTime);
//   const checkIn = new Date(checkInTime);

//   // Construct Shift End Date
//   // We assume Shift End is on the same day as CheckIn, UNLESS it crosses midnight or is earlier than checkin?
//   // Safer approach: Construct shift start/end based on CheckIn Date

//   // Parse Shift End Time
//   const [endH, endM] = shiftEndTimeStr.split(":").map(Number);

//   let shiftEnd = new Date(checkIn); // Start with CheckIn Date
//   shiftEnd.setHours(endH, endM, 0, 0);

//   // Handle crossing midnight
//   // If Shift End is "earlier" than CheckIn time (e.g. CheckIn 20:00, Shift End 05:00), add 1 day
//   // But wait, if shift is 14:00-23:00 and user checks in 13:50. shiftEnd is 23:00 same day.
//   // If shift is 22:00-07:00 and user checks in 21:50. shiftEnd is 07:00 NEXT day.

//   // Heuristic: If shiftEnd is significantly before checkIn (more than 12 hours?), it's probably next day.
//   // Actually, we should rely on the shift's generic duration or type.
//   // Let's use duration from getEmployeeShift if possible, but here we just have strings.

//   // Simple check: If checkOut is *after* strict shiftEnd, it's OT.
//   // But we need the correct shiftEnd Date.

//   // If CheckOut is before ShiftEnd (same day assumption), diff is negative -> 0 OT.
//   // If CheckOut is after ShiftEnd, diff is positive.

//   // Special case: Night shift.
//   // If checkIn is PM and shiftEnd is AM, shiftEnd is tomorrow.
//   if (checkIn.getHours() > 12 && endH < 12) {
//     shiftEnd.setDate(shiftEnd.getDate() + 1);
//   }

//   // Calculate difference in hours
//   const diffMs = checkOut - shiftEnd;
//   if (diffMs > 0) {
//     return Number((diffMs / (1000 * 60 * 60)).toFixed(2));
//   }

//   return 0;
// };


// /**
//  * 📌 Calculate Summary from Raw Data (DYNAMIC VERSION)
//  * Overwrites previous definition
//  */
// exports.calculateSummary = async (req, res) => {
//   try {
//     const { fromDate, toDate, month } = req.body;

//     console.log("📥 Dynamic CalculateSummary called with:", { month, fromDate, toDate });

//     let query = {};
//     let processedMonth = month;

//     // Filter Logic
//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59.999Z")
//       };
//       if (!month) {
//         const d = new Date(fromDate);
//         processedMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
//       }
//     } else if (month) {
//       const [year, m] = month.split("-");
//       const start = new Date(year, m - 1, 1);
//       const end = new Date(year, m, 0, 23, 59, 59, 999);

//       const today = new Date();
//       if (parseInt(year) === today.getFullYear() && parseInt(m) === (today.getMonth() + 1)) {
//         end.setHours(23, 59, 59, 999);
//       }
//       query.checkInTime = { $gte: start, $lte: end };
//     } else {
//       const today = new Date();
//       const start = new Date(today.getFullYear(), today.getMonth(), 1);
//       const end = new Date(today);
//       end.setHours(23, 59, 59, 999);
//       query.checkInTime = { $gte: start, $lte: end };
//       processedMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
//     }

//     // Fetch Data
//     const attendanceRecords = await Attendance.find(query).sort({ checkInTime: -1 });
//     const employees = await Employee.find({});
//     const allShifts = await Shift.find({});
//     const masterShifts = allShifts.filter(s => s.isMasterShift);

//     const summaryMap = {};
//     const processedDates = {};

//     attendanceRecords.forEach((rec) => {
//       if (!rec.employeeId || !rec.checkInTime) return;
//       const employeeId = rec.employeeId;
//       const checkInDate = new Date(rec.checkInTime);
//       const dateKey = checkInDate.toISOString().split("T")[0];

//       const recordMonth = `${checkInDate.getFullYear()}-${String(checkInDate.getMonth() + 1).padStart(2, "0")}`;
//       if (processedMonth && recordMonth !== processedMonth) return;

//       if (checkInDate > new Date()) return;

//       if (!summaryMap[employeeId]) {
//         const emp = employees.find(e => e.employeeId === employeeId) || {};
//         const shiftInfo = getEmployeeShift(employeeId, allShifts, masterShifts);

//         summaryMap[employeeId] = {
//           employeeId,
//           name: emp.name || `Employee ${employeeId}`,
//           month: processedMonth,
//           presentDays: 0,
//           lateDays: 0,
//           onsiteDays: 0,
//           halfDayWorking: 0,
//           fullDayNotWorking: 0,
//           totalWorkingDays: 0,
//           overTimeHours: 0,
//           onsiteYesDays: 0,
//           onsiteNoDays: 0,
//           shiftName: shiftInfo.name,
//           shiftDuration: shiftInfo.duration,
//           shiftStartTime: shiftInfo.startTime, // Store for late check
//           shiftEndTime: shiftInfo.endTime,     // Store for OT check
//           salaryPerMonth: emp.salaryPerMonth || 0,
//           calculatedSalary: 0,
//           workingDays: 0,
//           reasonCount: { onsite: 0, fieldWork: 0, workFromHome: 0 }
//         };
//         processedDates[employeeId] = new Set();
//       }

//       if (processedDates[employeeId].has(dateKey)) return;
//       processedDates[employeeId].add(dateKey);

//       const empSum = summaryMap[employeeId];

//       // 1. Calculate Hours
//       let hours = 0;
//       if (rec.totalHours !== undefined) {
//         hours = parseFloat(rec.totalHours);
//       } else if (rec.checkOutTime) {
//         hours = (new Date(rec.checkOutTime) - new Date(rec.checkInTime)) / (1000 * 60 * 60);
//       }

//       // 2. Determine Day Type (Hours based)
//       const type = calculateShiftDayType(hours, empSum.shiftDuration);

//       let isWorkingDay = false;

//       if (type === "full") {
//         empSum.presentDays += 1;
//         isWorkingDay = true;
//         empSum.totalWorkingDays += 1;
//       } else if (type === "half") {
//         empSum.halfDayWorking += 1;
//         isWorkingDay = false; // Half day logic handled separately? 
//         // Wait, backend totalWorkingDays adds 0.5.
//         empSum.totalWorkingDays += 0.5;
//       } else {
//         empSum.fullDayNotWorking += 1;
//       }

//       // 3. Calculate OT (Based on Shift End Time if available)
//       if (empSum.shiftEndTime && rec.checkOutTime) {
//         const ot = calculateShiftOT(rec.checkOutTime, empSum.shiftEndTime, rec.checkInTime);
//         empSum.overTimeHours += ot;
//       } else if (type !== "full_leave") {
//         // Fallback: Duration based if no shift times (legacy logic)
//         const ot = Math.max(hours - empSum.shiftDuration, 0);
//         // Only add if explicitly calculated differently? 
//         // If we have strict shift times, we used the block above.
//         // If we don't, we assume 0 or legacy.
//         // Let's stick to strict shift end time OT as requested.
//       }

//       // 4. Late Check (Based on Shift Start Time)
//       if (empSum.shiftStartTime) {
//         const [startH, startM] = empSum.shiftStartTime.split(":").map(Number);
//         const checkInH = checkInDate.getHours();
//         const checkInM = checkInDate.getMinutes();

//         // Late if CheckIn > StartTime
//         if (checkInH > startH || (checkInH === startH && checkInM > startM)) {
//           empSum.lateDays += 1;
//         }
//       } else {
//         // Legacy Default 10:00 AM
//         const h = checkInDate.getHours();
//         const m = checkInDate.getMinutes();
//         if (h > 10 || (h === 10 && m > 0)) {
//           empSum.lateDays += 1;
//         }
//       }

//       // 5. Onsite
//       if (rec.onsite) {
//         empSum.onsiteDays += 1;
//         empSum.onsiteYesDays += 1;
//         empSum.reasonCount.onsite += 1;

//         // SPECIAL LOGIC: If Onsite and NOT already Full Day Present, add to working days?
//         // User's image shows Working Days 7.5 when Present is 0 but Onsite is 8.
//         // This implies Onsite counts as a working day even if hours are low (Full Leave).
//         // Let's implement: If (DayType == "full_leave" AND Onsite == true) -> Consider it working?

//         if (type === "full_leave") {
//           // It was counted as NotWorking above. 
//           // We should effectively convert it to "Present" for working days count calculation?
//           // Or explicitly add 1 to totalWorkingDays?
//           empSum.totalWorkingDays += 1;
//           // Do we valid salary for this? likely yes.
//         }
//         // If "half", it added 0.5. Should Onsite make it 1.0? 
//         // Assuming Onsite overrides hour shortage.
//         else if (type === "half") {
//           empSum.totalWorkingDays += 0.5; // Add remaining 0.5 to make it 1?
//         }

//       } else {
//         empSum.onsiteNoDays += 1;

//         // ✅ Track specific reasons for non-onsite records
//         if (rec.reason === "Work From Home") {
//           empSum.reasonCount.workFromHome += 1;
//         } else if (rec.reason === "Field Work") {
//           empSum.reasonCount.fieldWork += 1;
//         }
//       }
//     });

//     // Convert to Array
//     const summaryArray = Object.values(summaryMap);

//     // Save to DB
//     if (summaryArray.length > 0 && processedMonth) {
//       await AttendanceSummary.deleteMany({ month: processedMonth });

//       const summariesToSave = summaryArray.map(s => ({
//         ...s,
//         month: processedMonth,
//         calculatedAt: new Date(),
//         createdAt: new Date()
//       }));

//       await AttendanceSummary.insertMany(summariesToSave);
//       console.log(`✅ Saved ${summariesToSave.length} summaries for ${processedMonth}`);
//     }

//     res.json({
//       success: true,
//       summary: summaryArray,
//       month: processedMonth
//     });

//   } catch (err) {
//     console.error("❌ Error in calculating summary:", err);
//     res.status(500).json({ success: false, message: err.message });
//   }
// };


// /**
//  * 📌 Update Attendance Record (Dynamic Update)
//  * Overwrites previous definition
//  */
// exports.updateAttendance = async (req, res) => {
//   try {
//     const { attendanceId, hours, region, reason } = req.body;

//     if (!attendanceId) return res.status(400).json({ success: false, message: "ID required" });

//     const updateData = {};
//     if (hours !== undefined) updateData.totalHours = parseFloat(hours);
//     if (region !== undefined) updateData.region = region;
//     if (reason !== undefined) {
//       updateData.reason = reason;
//       updateData.comment = reason;
//     }

//     // Recalculate Day Type dynamically if hours changed
//     if (hours !== undefined) {
//       // Need to fetch employee shift for this?
//       // For simplicity, we fetch the record first
//       const record = await Attendance.findById(attendanceId);
//       if (record) {
//         const allShifts = await Shift.find({});
//         const masterShifts = allShifts.filter(s => s.isMasterShift);
//         const shiftInfo = getEmployeeShift(record.employeeId, allShifts, masterShifts);

//         updateData.dayType = calculateShiftDayType(parseFloat(hours), shiftInfo.duration);
//       }
//     }

//     const updatedRecord = await Attendance.findByIdAndUpdate(attendanceId, updateData, { new: true });

//     // Auto Recalculate Summary
//     if (updatedRecord) {
//       const d = new Date(updatedRecord.checkInTime);
//       const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

//       // Call the NEW calculateSummary logic if needed
//     }

//     res.json({
//       success: true,
//       message: "Updated successfully",
//       record: updatedRecord
//     });
//   } catch (error) {
//     res.status(500).json({ success: false, message: error.message });
//   }
// };

// /**
//  * 📌 Update Payroll Details (Bonus, Deductions, etc.) - ✅ NEW FUNCTION
//  */
// exports.updatePayrollDetails = async (req, res) => {
//   try {
//     const { employeeId, month, calculatedSalary, extraWork, presentDays, workingDays, halfDayWorking, fullDayNotWorking, weekOffDays, holidays } = req.body;

//     if (!employeeId || !month) {
//       return res.status(400).json({
//         success: false,
//         message: "Employee ID and Month are required"
//       });
//     }

//     console.log(`💰 Updating payroll for ${employeeId} (${month})`, extraWork);

//     // Find ALL existing summaries (to handle duplicates)
//     const summaries = await AttendanceSummary.find({ employeeId, month });
//     let summary;

//     if (summaries.length === 0) {
//       // If no summary exists (rare if attendance exists), create one
//       summary = new AttendanceSummary({
//         employeeId,
//         month,
//         presentDays: presentDays || 0,
//         totalWorkingDays: workingDays || 0, // Approximate
//         calculatedSalary: calculatedSalary || 0
//       });
//     } else if (summaries.length === 1) {
//       summary = summaries[0];
//     } else {
//       // ⚠️ DUPLICATES FOUND - Merge and Clean
//       console.warn(`⚠️ Found ${summaries.length} duplicate summaries for ${employeeId} - ${month}. Merging...`);

//       // Sort by last updated (createdAt as proxy)
//       summaries.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

//       summary = summaries[0]; // Keep the newest one

//       // Delete others
//       const idsToDelete = summaries.slice(1).map(s => s._id);
//       await AttendanceSummary.deleteMany({ _id: { $in: idsToDelete } });
//       console.log(`🗑️ Deleted ${idsToDelete.length} duplicates.`);
//     }

//     // Update fields
//     if (calculatedSalary !== undefined) summary.calculatedSalary = calculatedSalary;
//     if (extraWork) {
//       console.log(`📝 Saving extraWork for ${employeeId}:`, JSON.stringify(extraWork));
//       summary.extraWork = extraWork;
//     }

//     // Also update day counts if provided (allowing manual override of days)
//     if (presentDays !== undefined) summary.presentDays = presentDays;
//     if (workingDays !== undefined) summary.workingDays = workingDays; // legacy field
//     if (workingDays !== undefined) summary.totalWorkingDays = workingDays;
//     if (halfDayWorking !== undefined) summary.halfDayWorking = halfDayWorking;
//     if (fullDayNotWorking !== undefined) summary.fullDayNotWorking = fullDayNotWorking;
//     if (weekOffDays !== undefined) summary.weekOffDays = weekOffDays;
//     if (holidays !== undefined) summary.holidays = holidays;

//     const savedSummary = await summary.save();
//     console.log(`✅ MongoDB Save Result for ${employeeId}:`, JSON.stringify(savedSummary.extraWork));

//     res.json({
//       success: true,
//       message: "Payroll details updated successfully",
//       summary: savedSummary
//     });

//   } catch (error) {
//     console.error("❌ Error updating payroll:", error);
//     res.status(500).json({
//       success: false,
//       message: "Error updating payroll details",
//       error: error.message
//     });
//   }
// };


// const Attendance = require("../models/Attendance");
// const AttendanceSummary = require("../models/AttendanceSummary");
// const Employee = require("../models/Employee");
// const Leave = require("../models/Leave");
// // const Shift = require("../models/Shift"); // Shift model import karna mat bhoolna

// // ✅ YEHI ADD KARNA HAI - Calculate Day Type Function
// const calculateDayType = (hours) => {
//   const h = parseFloat(hours) || 0;

//   // Same logic as in calculateSummary
//   const FULL_DAY_THRESHOLD = 8.80;
//   const HALF_DAY_THRESHOLD = 4;

//   if (h > FULL_DAY_THRESHOLD) {
//     return "full";
//   } else if (h >= HALF_DAY_THRESHOLD) {
//     return "half";
//   } else {
//     return "full_leave";
//   }
// };

// // ✅ HELPER FUNCTION: Calculate dynamic weekoffs for specific day - CORRECTED VERSION
// const calculateWeekOffsForDay = (year, month, targetDay) => {
//   // targetDay: 0=Sunday, 1=Monday, ..., 6=Saturday
//   // month: 1-12 (January = 1, December = 12)

//   const monthIndex = month - 1; // JavaScript month: 0-11
//   const daysInMonth = new Date(year, month, 0).getDate();

//   console.log(`🔢 calculateWeekOffsForDay(${year}, ${month}, ${targetDay}) - Days in month: ${daysInMonth}`);

//   let count = 0;
//   for (let day = 1; day <= daysInMonth; day++) {
//     const currentDate = new Date(year, monthIndex, day);
//     if (currentDate.getDay() === targetDay) {
//       count++;
//     }
//   }

//   console.log(`📊 ${year}-${month.toString().padStart(2, '0')}: ${count} days with day=${targetDay}`);

//   return count;
// };

// // ✅ HELPER: Get day name from number
// const getDayName = (dayNum) => {
//   const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
//   return days[dayNum] || 'Sunday';
// };

// // ✅ EMPLOYEE WEEKOFF MAPPING - TUMHARE ACTUAL DATA KE ACCORDING
// const EMPLOYEE_WEEKOFF_MAP = {
//   // ✅ Sunday weekoff wale employees (5 Sundays in Nov 2025)
//   'EMP001': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP002': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP003': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP004': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP005': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP008': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },

//   // ❌ Kisi aur din weekoff wale employees (Unka count wahi rahega)
//   'EMP006': { weekOffDay: 'Tuesday', dayNum: 2, weekOffType: '0+2', weekOffPerMonth: 2 }, // Example: 2 Tuesdays in Nov 2025
//   'EMP007': { weekOffDay: 'Friday', dayNum: 5, weekOffType: '0+4', weekOffPerMonth: 4 },  // Example: 4 Fridays in Nov 2025

//   // Add all your employees here with their ACTUAL weekoff days
//   // Default Sunday if not specified
// };

// /**
//  * 📌 Get All Attendance Records with Filters
//  */
// exports.getAllAttendance = async (req, res) => {
//   try {
//     const { fromDate, toDate, month, employeeId } = req.query;

//     let query = {};

//     // Date range filter
//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + 'T23:59:59.999Z')
//       };
//     }

//     // Month filter
//     if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     // Employee filter
//     if (employeeId) {
//       query.employeeId = employeeId;
//     }

//     const records = await Attendance.find(query)
//       .sort({ checkInTime: -1 })
//       .lean();

//     res.json({
//       success: true,
//       records: records,
//       count: records.length
//     });

//   } catch (error) {
//     console.error('❌ Error fetching attendance:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching attendance records',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Update Attendance Record (Hours, Region, Comment) - FIXED VERSION
//  */
// exports.updateAttendance = async (req, res) => {
//   try {
//     const { attendanceId, hours, region, reason, employeeId, date, checkInTime, checkOutTime, comment } = req.body;

//     console.log('📝 Update request received:', { attendanceId, hours, region, reason, employeeId, date, checkInTime, checkOutTime });

//     let updatedRecord;
//     let targetDate;

//     // ✅ CASE 1: Update Existing Record
//     if (attendanceId) {
//       const updateData = {};
//       if (hours !== undefined) updateData.totalHours = parseFloat(hours);
//       if (region !== undefined) updateData.region = region;
//       if (reason !== undefined) updateData.reason = reason;
//       if (comment !== undefined) updateData.comment = comment;

//       // Handle time updates
//       if (checkInTime) updateData.checkInTime = new Date(checkInTime);
//       if (checkOutTime) updateData.checkOutTime = new Date(checkOutTime);

//       // Recalculate total hours if times are provided
//       if (checkInTime && checkOutTime) {
//         const start = new Date(checkInTime);
//         const end = new Date(checkOutTime);
//         const diffMs = end - start;
//         const diffHours = diffMs / (1000 * 60 * 60);
//         updateData.totalHours = parseFloat(diffHours.toFixed(2));
//         updateData.status = "checked-out";
//       }

//       // Recalculate day type based on new hours
//       if (updateData.totalHours !== undefined) {
//         const calculatedDayType = calculateDayType(updateData.totalHours);
//         updateData.dayType = calculatedDayType;
//       }

//       updatedRecord = await Attendance.findByIdAndUpdate(
//         attendanceId,
//         updateData,
//         { new: true, runValidators: true }
//       );

//       if (!updatedRecord) {
//         return res.status(404).json({
//           success: false,
//           message: 'Attendance record not found'
//         });
//       }

//       targetDate = updatedRecord.checkInTime;
//     }
//     // ✅ CASE 2: Create New Record (Missing Day)
//     else if (employeeId && date && checkInTime) {
//       if (!checkInTime) {
//         return res.status(400).json({ success: false, message: "Check-in time is required for new record" });
//       }

//       const newCheckIn = new Date(checkInTime);
//       const newCheckOut = checkOutTime ? new Date(checkOutTime) : null;
//       let totalHours = 0;

//       if (newCheckOut) {
//         const diffMs = newCheckOut - newCheckIn;
//         totalHours = parseFloat((diffMs / (1000 * 60 * 60)).toFixed(2));
//       } else if (hours) {
//         totalHours = parseFloat(hours);
//       }

//       updatedRecord = await Attendance.create({
//         employeeId,
//         checkInTime: newCheckIn,
//         checkOutTime: newCheckOut,
//         totalHours: totalHours,
//         reason: reason || "Onsite",
//         comment: comment || "Admin created",
//         status: newCheckOut ? "checked-out" : "checked-in",
//         onsite: reason === "Onsite", // Default assumption
//         dayType: calculateDayType(totalHours)
//       });

//       targetDate = newCheckIn;
//     } else { // <-- YAHAN PEHLE '}' THA JISKE KAARAN ERROR AA RAHA THA
//       console.log("❌ Missing required fields for update/create:");
//       console.log("attendanceId:", attendanceId);
//       console.log("employeeId:", employeeId);
//       console.log("date:", date);
//       console.log("checkInTime:", checkInTime);

//       return res.status(400).json({
//         success: false,
//         message: 'Attendance ID OR (Employee ID + Date + Check-In) is required'
//       });
//     }

//     console.log('✅ Attendance record saved:', updatedRecord);

//     // 🔥 AUTO RECALCULATE SUMMARY FOR THAT MONTH
//     const d = new Date(targetDate);
//     const monthForSummary = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

//     console.log("🔁 Auto recalculating summary for:", monthForSummary);

//     // Delete old summary of that month
//     await AttendanceSummary.deleteMany({ month: monthForSummary });

//     // Recalculate summary
//     await exports.calculateSummary(
//       { body: { month: monthForSummary } },
//       { json: () => { } } // dummy response
//     );

//     res.json({
//       success: true,
//       message: 'Attendance record updated successfully',
//       record: updatedRecord
//     });

//   } catch (error) {
//     console.error('❌ Error updating attendance:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error updating attendance record',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Save Attendance Summary
//  */
// exports.saveSummary = async (req, res) => {
//   try {
//     const { summaries, fromDate, toDate, month } = req.body;

//     if (!summaries || !Array.isArray(summaries)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid summary data"
//       });
//     }

//     console.log('💾 Saving summary for:', {
//       month,
//       fromDate,
//       toDate,
//       employeeCount: summaries.length
//     });

//     // Remove existing summaries for the same period
//     let deleteQuery = {};
//     if (month) {
//       deleteQuery.month = month;
//     } else if (fromDate && toDate) {
//       deleteQuery.fromDate = fromDate;
//       deleteQuery.toDate = toDate;
//     }

//     if (Object.keys(deleteQuery).length > 0) {
//       await AttendanceSummary.deleteMany(deleteQuery);
//       console.log('🗑️ Cleared existing summaries for period');
//     }

//     // Prepare data for insertion with updated field names
//     const insertData = summaries.map((summary) => ({
//       employeeId: summary.employeeId,
//       name: summary.name,
//       month: summary.month,
//       presentDays: summary.presentDays || 0,
//       lateDays: summary.lateDays || 0,
//       onsiteDays: summary.onsiteDays || 0,
//       halfDayWorking: summary.halfDayWorking || summary.halfDayLeaves || 0,
//       fullDayNotWorking: summary.fullDayNotWorking || summary.fullDayLeaves || 0,
//       totalWorkingDays: summary.totalWorkingDays || 0,
//       fromDate: fromDate || null,
//       toDate: toDate || null,
//       calculatedSalary: summary.calculatedSalary || 0,
//       workingDays: summary.workingDays || 0,
//       overTimeHours: summary.overTimeHours || 0,
//       onsiteYesDays: summary.onsiteYesDays || 0,
//       onsiteNoDays: summary.onsiteNoDays || 0,
//       reasonCount: summary.reasonCount || {
//         onsite: 0,
//         fieldWork: 0,
//         workFromHome: 0
//       },
//       extraWork: summary.extraWork || {
//         extraDays: 0,
//         extraHours: 0,
//         bonus: 0,
//         deductions: 0,
//         reason: ""
//       },
//       createdAt: new Date()
//     }));

//     const result = await AttendanceSummary.insertMany(insertData);

//     console.log('✅ Summary saved successfully:', result.length, 'records');

//     res.json({
//       success: true,
//       message: "Summary saved successfully",
//       count: result.length,
//       data: result
//     });

//   } catch (err) {
//     console.error('❌ Error saving summary:', err);
//     res.status(500).json({
//       success: false,
//       message: err.message
//     });
//   }
// };

// /**
//  * 📌 Get Saved Summary - ✅ FIXED: Auto-correct wrong data
//  */
// exports.getSummary = async (req, res) => {
//   try {
//     const { month, fromDate, toDate, employeeId } = req.query;

//     console.log("📥 GetSummary API Called with:", { month, fromDate, toDate, employeeId });

//     let filter = {};

//     // Date range filter
//     if (fromDate && toDate) {
//       filter.createdAt = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59.999Z")
//       };
//     }

//     // Month filter
//     if (month) {
//       filter.month = month;
//     }

//     // Employee filter
//     if (employeeId) {
//       filter.employeeId = employeeId;
//     }

//     console.log("🔍 Database Filter:", filter);

//     let data = await AttendanceSummary.find(filter).sort({ createdAt: -1 });

//     console.log("✅ Found records:", data.length);

//     // ✅ FIXED: Auto-correct wrong data for current month (DISABLED TO RESPECT MANUAL EDITS)
//     const today = new Date();
//     // const currentYear = today.getFullYear();
//     // const currentMonth = today.getMonth() + 1;
//     // const currentDay = today.getDate();

//     const correctedData = data.map(summary => {
//       /* 
//       // ❌ DISABLE AUTO-CORRECT: Use DB values as truth (User edits are priority)
//       if (summary.month) {
//         const [year, monthNum] = summary.month.split('-').map(Number);

//         // Only correct if current month
//         if (year === currentYear && monthNum === currentMonth) {
//           const summaryObj = summary.toObject(); // Convert to plain object

//           // Get corrected values
//           const correctedPresent = Math.min(summary.presentDays, currentDay);
//           const correctedLate = Math.min(summary.lateDays, currentDay);
//           const correctedOnsite = Math.min(summary.onsiteDays, currentDay);
//           const correctedHalf = Math.min(summary.halfDayWorking, currentDay);
//           const correctedFullLeave = Math.min(summary.fullDayNotWorking, currentDay);
//           const correctedTotal = correctedPresent + (correctedHalf * 0.5);

//           return {
//             ...summaryObj,
//             presentDays: correctedPresent,
//             lateDays: correctedLate,
//             onsiteDays: correctedOnsite,
//             halfDayWorking: correctedHalf,
//             fullDayNotWorking: correctedFullLeave,
//             totalWorkingDays: correctedTotal
//           };
//         }
//       }
//       */
//       return summary;
//     });

//     res.json({
//       success: true,
//       count: data.length, // data.length is correct
//       summary: data,      // Return raw DB data
//       note: "Data from DB (Manual edits respected)"
//     });
//   } catch (err) {
//     console.error('❌ Error fetching summary:', err);
//     res.status(500).json({
//       success: false,
//       message: err.message
//     });
//   }
// };

// /**
//  * 📌 Calculate Summary from Raw Data - COMPLETELY FIXED VERSION (November-December Separate)
//  */
// exports.calculateSummaryLegacy = async (req, res) => {
//   try {
//     const { fromDate, toDate, month } = req.body;

//     let query = {};

//     console.log("📥 CalculateSummaryLegacy called with:", { month, fromDate, toDate });

//     // 🔍 Use a separate variable for processed month
//     let processedMonth = month;

//     // 🔍 STRICT MONTH FILTERING
//     if (processedMonth) {
//       const [year, m] = processedMonth.split("-");
//       const start = new Date(year, m - 1, 1);

//       // Month ka exact last day
//       let end = new Date(year, m, 0, 23, 59, 59, 999);

//       // Agar current month hai, toh sirf aaj tak
//       const today = new Date();
//       const currentYear = today.getFullYear();
//       const currentMonth = today.getMonth() + 1;

//       if (parseInt(year) === currentYear && parseInt(m) === currentMonth) {
//         end = new Date(today);
//         end.setHours(23, 59, 59, 999);
//         console.log("✅ Current month detected. Limiting to today:", end);
//       }

//       query.checkInTime = { $gte: start, $lte: end };
//       console.log("📅 STRICT Month filter applied:", processedMonth, "from", start, "to", end);

//     } else if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59.999Z")
//       };
//       console.log("📅 Date range filter applied:", fromDate, toDate);

//       // If no month but date range, calculate month from fromDate
//       if (fromDate) {
//         const date = new Date(fromDate);
//         processedMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
//       }
//     } else {
//       // Default: current month
//       const today = new Date();
//       const start = new Date(today.getFullYear(), today.getMonth(), 1);
//       const end = new Date(today);
//       end.setHours(23, 59, 59, 999);

//       query.checkInTime = { $gte: start, $lte: end };
//       processedMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
//       console.log("📅 No filter, using current month:", processedMonth);
//     }

//     console.log("🔍 MongoDB Query:", JSON.stringify(query));
//     console.log("📆 Processing month:", processedMonth);

//     // 🟦 Fetch attendance + employees
//     const attendanceRecords = await Attendance.find(query).sort({ checkInTime: -1 });
//     const employees = await Employee.find({});

//     console.log("📊 Attendance records found:", attendanceRecords.length);
//     console.log("👥 Employees found:", employees.length);

//     // DEBUG: Check months in fetched records
//     if (attendanceRecords.length > 0) {
//       const monthsInRecords = [...new Set(attendanceRecords.map(rec => {
//         const d = new Date(rec.checkInTime);
//         return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
//       }))];
//       console.log("📆 Months found in attendance records:", monthsInRecords);
//     }

//     // Constants
//     const FULL_DAY_THRESHOLD = 8.80;
//     const HALF_DAY_THRESHOLD = 4;

//     const calculateDayType = (hrs) => {
//       const h = parseFloat(hrs) || 0;

//       if (h > FULL_DAY_THRESHOLD) {
//         return "full";
//       } else if (h >= HALF_DAY_THRESHOLD) {
//         return "half";
//       } else {
//         return "full_leave";
//       }
//     };

//     const summaryMap = {};
//     const processedDates = {};

//     // 🔴 MAIN FIX: Strict month filtering during processing
//     attendanceRecords.forEach((rec) => {
//       if (!rec.employeeId || !rec.checkInTime) return;

//       const employeeId = rec.employeeId;
//       const checkInDate = new Date(rec.checkInTime);
//       const dateKey = checkInDate.toISOString().split("T")[0];

//       // ✅ STRICT CHECK: Record का month processedMonth से match होना चाहिए
//       const recordMonth = `${checkInDate.getFullYear()}-${String(checkInDate.getMonth() + 1).padStart(2, "0")}`;

//       if (processedMonth && recordMonth !== processedMonth) {
//         // Skip records from different months
//         console.log(`⏩ SKIPPING: ${employeeId} - Record from ${recordMonth}, but processing ${processedMonth}`);
//         return;
//       }

//       // Future date check
//       const today = new Date();
//       if (checkInDate > today) {
//         console.log(`⏭️ Skipping future date: ${employeeId} - ${checkInDate}`);
//         return;
//       }

//       // Initialize summary
//       if (!summaryMap[employeeId]) {
//         const emp = employees.find((e) => e.employeeId === employeeId) || {};

//         summaryMap[employeeId] = {
//           employeeId,
//           name: emp.name || `Employee ${employeeId}`,
//           month: processedMonth,

//           presentDays: 0,
//           lateDays: 0,
//           onsiteDays: 0,

//           onsiteYesDays: 0,
//           onsiteNoDays: 0,

//           reasonCount: {
//             onsite: 0,
//             fieldWork: 0,
//             workFromHome: 0
//           },

//           halfDayWorking: 0,
//           fullDayNotWorking: 0,
//           totalWorkingDays: 0,

//           overTimeHours: 0,

//           workingDays: 0,
//           calculatedSalary: 0,
//           totalRecords: 0
//         };

//         processedDates[employeeId] = new Set();
//       }

//       // Skip duplicate date
//       if (processedDates[employeeId].has(dateKey)) {
//         console.log(`⏩ Skipping duplicate date for ${employeeId}: ${dateKey}`);
//         return;
//       }
//       processedDates[employeeId].add(dateKey);

//       // Hours calculation
//       let hours = 0;
//       if (rec.totalHours !== undefined) {
//         hours = parseFloat(rec.totalHours);
//       } else if (rec.checkOutTime) {
//         hours = (new Date(rec.checkOutTime) - new Date(rec.checkInTime)) / (1000 * 60 * 60);
//       }

//       const STANDARD_HOURS = 9;
//       const extraHours = Math.max(hours - STANDARD_HOURS, 0);

//       // OT accumulate
//       summaryMap[employeeId].overTimeHours += Number(extraHours.toFixed(2));

//       // Day type
//       const type = calculateDayType(hours);

//       console.log(`📊 ${employeeId} - ${dateKey}: ${hours.toFixed(2)}h = ${type}`);

//       if (type === "full") {
//         summaryMap[employeeId].presentDays += 1;
//         summaryMap[employeeId].totalWorkingDays += 1;
//       } else if (type === "half") {
//         summaryMap[employeeId].halfDayWorking += 1;
//         summaryMap[employeeId].totalWorkingDays += 0.5;
//       } else if (type === "full_leave") {
//         summaryMap[employeeId].fullDayNotWorking += 1;
//       }

//       // Late check-in
//       const hour = checkInDate.getHours();
//       const minute = checkInDate.getMinutes();
//       if (hour > 10 || (hour === 10 && minute > 0)) {
//         summaryMap[employeeId].lateDays += 1;
//       }

//       // Onsite days
//       if (rec.onsite === true) {
//         summaryMap[employeeId].onsiteDays += 1;
//         summaryMap[employeeId].onsiteYesDays += 1;
//       } else {
//         summaryMap[employeeId].onsiteNoDays += 1;
//       }

//       summaryMap[employeeId].totalRecords += 1;
//     });

//     const summaryArray = Object.values(summaryMap);

//     console.log("📋 Summary calculated for", processedMonth + ":", summaryArray.length, "employees");

//     // Current month adjustment
//     if (processedMonth) {
//       const now = new Date();
//       const [selectedYear, selectedMonth] = processedMonth.split('-').map(Number);
//       const currentYear = now.getFullYear();
//       const currentMonth = now.getMonth() + 1;
//       const currentDay = now.getDate();

//       if (selectedYear === currentYear && selectedMonth === currentMonth) {
//         console.log("✅ Adjusting for current month, max days:", currentDay);

//         summaryArray.forEach(emp => {
//           const correctedPresent = Math.min(emp.presentDays, currentDay);
//           const correctedLate = Math.min(emp.lateDays, currentDay);
//           const correctedOnsite = Math.min(emp.onsiteDays, currentDay);
//           const correctedHalf = Math.min(emp.halfDayWorking, currentDay);
//           const correctedFullLeave = Math.min(emp.fullDayNotWorking, currentDay);
//           const correctedTotal = correctedPresent + (correctedHalf * 0.5);

//           emp.presentDays = correctedPresent;
//           emp.lateDays = correctedLate;
//           emp.onsiteDays = correctedOnsite;
//           emp.halfDayWorking = correctedHalf;
//           emp.fullDayNotWorking = correctedFullLeave;
//           emp.totalWorkingDays = correctedTotal;
//         });
//       }
//     }

//     // ✅ PRESERVE MANUAL EDITS (Extra Work)
//     // Before deleting, fetch existing summaries to keep 'extraWork' and specific manual overrides
//     let existingSummariesMap = {};
//     if (processedMonth) {
//       const existingData = await AttendanceSummary.find({ month: processedMonth });
//       existingData.forEach(doc => {
//         existingSummariesMap[doc.employeeId] = doc;
//       });
//       console.log(`💾 Preserving edits for ${existingData.length} employees`);
//     }

//     // ✅ SAVE TO DATABASE (ONLY for this month)
//     if (summaryArray.length > 0 && processedMonth) {
//       // Delete ONLY summaries for this specific month
//       const deleteFilter = { month: processedMonth };

//       console.log("🗑️ Deleting existing summaries for:", processedMonth);

//       const deleteResult = await AttendanceSummary.deleteMany(deleteFilter);
//       console.log(`🗑️ Deleted ${deleteResult.deletedCount} existing summaries for ${processedMonth}`);

//       // Save new summaries with CORRECT month
//       const summariesToSave = summaryArray.map(summary => {
//         const existing = existingSummariesMap[summary.employeeId];

//         // Merge preserved data
//         let preservedExtraWork = existing?.extraWork || {};

//         return {
//           ...summary,
//           month: processedMonth,
//           extraWork: preservedExtraWork, // ✅ Restore extra work
//           // potentially restore calculatedSalary if we want to lock it, 
//           // but better to let it re-calculate based on new days + preserved extra
//           // calculatedSalary: existing?.calculatedSalary || summary.calculatedSalary, 
//           fromDate: fromDate || null,
//           toDate: toDate || null,
//           calculatedAt: new Date(),
//           createdAt: new Date()
//         };
//       });

//       const savedSummaries = await AttendanceSummary.insertMany(summariesToSave);
//       console.log(`💾 Saved ${savedSummaries.length} summaries for ${processedMonth}`);

//       // Verify what was saved
//       const verifyData = await AttendanceSummary.find({ month: processedMonth });
//       console.log(`✅ Verification: ${verifyData.length} records now in DB for ${processedMonth}`);
//     }

//     res.json({
//       success: true,
//       count: summaryArray.length,
//       summary: summaryArray,
//       month: processedMonth,
//       message: `Summary calculated and saved successfully for ${processedMonth}`
//     });

//   } catch (err) {
//     console.error('❌ Error calculating summary:', err);
//     res.status(500).json({
//       success: false,
//       message: err.message
//     });
//   }
// };

// /**
//  * 📌 Get Employee Details for Specific Employee
//  */
// exports.getEmployeeDetails = async (req, res) => {
//   try {
//     const { employeeId, fromDate, toDate, month } = req.query;

//     if (!employeeId) {
//       return res.status(400).json({
//         success: false,
//         message: 'Employee ID is required'
//       });
//     }

//     console.log('🔍 Fetching details for employee:', employeeId, { fromDate, toDate, month });

//     let query = { employeeId };

//     // Date range filter
//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + 'T23:59:59.999Z')
//       };
//     }

//     // Month filter
//     if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     const details = await Attendance.find(query)
//       .sort({ checkInTime: -1 })
//       .lean();

//     console.log('📋 Details found:', details.length);

//     // Get employee info
//     const employee = await Employee.findOne({ employeeId });

//     res.json({
//       success: true,
//       employee: employee || { employeeId, name: 'Unknown' },
//       details: details,
//       count: details.length
//     });

//   } catch (error) {
//     console.error('❌ Error fetching employee details:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching employee details',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Fix Wrong Summary Data (Without Deleting) - ✅ NEW FUNCTION ADDED
//  */
// exports.fixSummaryData = async (req, res) => {
//   try {
//     const { month } = req.body;

//     if (!month) {
//       return res.status(400).json({
//         success: false,
//         message: "Month is required (e.g., 2025-12)"
//       });
//     }

//     const today = new Date();
//     const currentYear = today.getFullYear();
//     const currentMonth = today.getMonth() + 1;
//     const currentDay = today.getDate();

//     const [year, monthNum] = month.split('-').map(Number);

//     console.log(`🔧 Fixing summary data for ${month}, current day: ${currentDay}`);

//     let updateCount = 0;

//     if (year === currentYear && monthNum === currentMonth) {
//       // Current month hai - limit to current day
//       const summaries = await AttendanceSummary.find({ month });

//       for (const summary of summaries) {
//         // Calculate new correct values
//         const correctedPresent = Math.min(summary.presentDays, currentDay);
//         const correctedLate = Math.min(summary.lateDays, currentDay);
//         const correctedOnsite = Math.min(summary.onsiteDays, currentDay);
//         const correctedHalf = Math.min(summary.halfDayWorking, currentDay);
//         const correctedFullLeave = Math.min(summary.fullDayNotWorking, currentDay);
//         const correctedTotal = correctedPresent + (correctedHalf * 0.5);

//         // Update if needed
//         if (summary.presentDays !== correctedPresent ||
//           summary.lateDays !== correctedLate ||
//           summary.totalWorkingDays !== correctedTotal) {

//           await AttendanceSummary.findByIdAndUpdate(
//             summary._id,
//             {
//               presentDays: correctedPresent,
//               lateDays: correctedLate,
//               onsiteDays: correctedOnsite,
//               halfDayWorking: correctedHalf,
//               fullDayNotWorking: correctedFullLeave,
//               totalWorkingDays: correctedTotal
//             }
//           );

//           updateCount++;
//           console.log(`✅ Fixed ${summary.employeeId}: present ${summary.presentDays} → ${correctedPresent} days`);
//         }
//       }
//     } else {
//       // Past month hai - kuch mat karo
//       console.log(`ℹ️ ${month} is past month, no fix needed`);
//     }

//     res.json({
//       success: true,
//       message: `Fixed ${updateCount} summary records for ${month}`,
//       fixedCount: updateCount
//     });

//   } catch (error) {
//     console.error('❌ Error fixing summary:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fixing summary data',
//       error: error.message
//     });
//   }
// };


// /**
//  * 📌 Get Salaries - WITH EMPLOYEE-SPECIFIC WEEKOFF CALCULATION - UPDATED VERSION
//  */
// exports.getSalaries = async (req, res) => {
//   try {
//     let { month } = req.query;

//     if (!month || month.trim() === "") {
//       const today = new Date();
//       month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
//     }

//     month = month.trim();
//     console.log(`💰 Processing salaries for month: "${month}"`);

//     const [year, monthNum] = month.split("-").map(Number);

//     if (isNaN(year) || isNaN(monthNum)) {
//       return res.status(400).json({ success: false, message: "Invalid month" });
//     }

//     const start = new Date(year, monthNum - 1, 1);
//     const end = new Date(year, monthNum, 0, 23, 59, 59, 999);
//     const daysInMonth = new Date(year, monthNum, 0).getDate();

//     const employees = await Employee.find({});
//     const attendanceSummaries = await AttendanceSummary.find({ month });

//     // Fetch all approved leaves that might overlap with the month
//     // More robust query for string dates
//     const allApprovedLeaves = await Leave.find({
//       status: "approved",
//       $or: [
//         { startDate: { $regex: `^${month}` } },
//         { endDate: { $regex: `^${month}` } }
//       ]
//     });

//     console.log(`🔍 DEBUG: Found ${attendanceSummaries.length} summaries for month ${month}`);
//     if (attendanceSummaries.length > 0) {
//       const sample = attendanceSummaries[0];
//       console.log(`🔍 DEBUG SAMPLE (${sample.employeeId}): calculatedSalary=${sample.calculatedSalary}, extraWork=${JSON.stringify(sample.extraWork)}`);
//     }

//     const attendanceMap = {};
//     attendanceSummaries.forEach(a => {
//       attendanceMap[a.employeeId] = a;
//     });

//     const sundaysInMonth = calculateWeekOffsForDay(year, monthNum, 0);

//     const salaryMap = {};

//     employees.forEach(emp => {
//       let weekOffDay = emp.weekOffDay || "Sunday";
//       const dayMap = {
//         Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3,
//         Thursday: 4, Friday: 5, Saturday: 6
//       };
//       const weekOffDayNum = dayMap[weekOffDay] ?? 0;

//       let weekOffs = 0;
//       let weekOffSource = "default";

//       // ✅ UPDATED LOGIC - WeekOffType ke hisaab se
//       if (emp.weekOffType === '0+2') {
//         // Fixed 2 days
//         weekOffs = 2;
//         weekOffSource = "0+2_fixed";
//       }
//       else if (emp.weekOffType === '0+4') {
//         // Fixed 4 days
//         weekOffs = 4;
//         weekOffSource = "0+4_fixed";
//       }
//       else if (emp.weekOffType === 'manual') {
//         // Manual value
//         weekOffs = emp.weekOffPerMonth || 4;
//         weekOffSource = "manual";
//       }
//       // Legacy support for old data
//       else if (emp.weekOffPerMonth === 4 && weekOffDay === "Sunday") {
//         // ✅ 4 Sunday → 5 only if 5 Sundays exist
//         weekOffs = sundaysInMonth === 5 ? 5 : 4;
//         weekOffSource = "0+4_sunday_auto";
//       }
//       else if (emp.weekOffPerMonth === 2) {
//         // ❌ NEVER increase
//         weekOffs = 2;
//         weekOffSource = "0+2_fixed_no_increment";
//       }
//       else if (typeof emp.weekOffPerMonth === "number") {
//         // Any other fixed value
//         weekOffs = emp.weekOffPerMonth;
//         weekOffSource = "fixed_from_db";
//       }
//       else {
//         // Fully dynamic (fallback)
//         weekOffs = calculateWeekOffsForDay(year, monthNum, weekOffDayNum);
//         weekOffSource = "dynamic";
//       }

//       const empAttendance = attendanceMap[emp.employeeId];
//       const presentDays = empAttendance?.presentDays || 0;
//       const halfDays = empAttendance?.halfDayWorking || 0;
//       const effectiveWorkingDays = presentDays + (halfDays * 0.5);

//       const salaryPerMonth = emp.salaryPerMonth || 0;
//       const dailyRate = salaryPerMonth / daysInMonth;

//       // === NEW: LEAVE CALCULATION ===
//       // 1. Filter leaves for this month and employee
//       const empLeaves = allApprovedLeaves.filter(l => l.employeeId === emp.employeeId);

//       let paidLeaveDays = 0;
//       empLeaves.forEach(leave => {
//         // Parse dates
//         const leaveStart = new Date(leave.startDate);
//         const leaveEnd = new Date(leave.endDate);

//         // Count days in current month
//         const overlapStart = new Date(Math.max(leaveStart, start));
//         const overlapEnd = new Date(Math.min(leaveEnd, end));

//         if (overlapStart <= overlapEnd) {
//           const diffTime = Math.abs(overlapEnd - overlapStart);
//           const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

//           // Only paid leaves
//           if (["CL", "EL", "COFF", "Casual Leave", "Earned Leave", "Comp Off"].includes(leave.leaveType)) {
//             paidLeaveDays += diffDays;
//           }
//         }
//       });

//       const paidDays = effectiveWorkingDays + weekOffs + paidLeaveDays;

//       // ✅ CHECK FOR STORED PAYROLL DATA
//       const storedExtraWork = empAttendance?.extraWork || {
//         extraDays: 0,
//         extraHours: 0,
//         bonus: 0,
//         deductions: 0,
//         reason: ""
//       };

//       // Base calculated salary from attendance (including leaves)
//       let calculatedSalary = Math.round(paidDays * dailyRate);

//       // Add Extras if they exist
//       if (storedExtraWork) {
//         const extraDaysAmount = (storedExtraWork.extraDays || 0) * dailyRate;
//         const bonus = storedExtraWork.bonus || 0;
//         const deductions = storedExtraWork.deductions || 0;

//         calculatedSalary = Math.round(calculatedSalary + extraDaysAmount + bonus - deductions);
//       }

//       // If manual overwrite exists and it's higher/different? 
//       // User request: "mere edit ko bhi backend se lao"
//       // If we have a stored calculatedSalary which implies manual edit, maybe prefer it?
//       // But usually we want Dynamic Base + Fixed Extras. 
//       // The logic above (Dynamic Base + Saved Extras) is best for ongoing month.
//       // If stored salary is preferred (frozen):
//       if (empAttendance?.calculatedSalary) {
//         // Optionally prefer the stored one if it was manually "Saved"
//         calculatedSalary = empAttendance.calculatedSalary;
//       }

//       salaryMap[emp.employeeId] = {
//         employeeId: emp.employeeId,
//         name: emp.name,
//         month,
//         presentDays,
//         extraWork: storedExtraWork, // ✅ Return extra work details
//         halfDayWorking: halfDays,
//         totalWorkingDays: effectiveWorkingDays,
//         weekOffs,
//         weekOffDay,
//         weekOffType: emp.weekOffType || (emp.weekOffPerMonth === 2 ? '0+2' : '0+4'),
//         weekOffSource,
//         salaryPerMonth,
//         salaryPerDay: Number(dailyRate.toFixed(2)),
//         paidDays,
//         calculatedSalary,
//         calculatedSalaryDisplay: `₹${calculatedSalary}`,
//         monthDays: daysInMonth
//       };
//     });

//     res.json({
//       success: true,
//       month,
//       salaries: Object.values(salaryMap),
//       count: Object.values(salaryMap).length,
//       monthDays: daysInMonth, // ✅ Return total days in month
//       note: "0+2: 2 days | 0+4: 4 days | Manual: user defined"
//     });

//   } catch (error) {
//     console.error("❌ Error in getSalaries:", error);
//     res.status(500).json({ success: false, error: error.message });
//   }
// };


// /**
//  * 📌 Update Employee WeekOff Configuration - ENHANCED VERSION
//  */
// exports.updateWeekOffConfig = async (req, res) => {
//   try {
//     const { employeeId, weekOffDay, weekOffPerMonth, weekOffType } = req.body;

//     if (!employeeId || !weekOffDay) {
//       return res.status(400).json({
//         success: false,
//         message: "Employee ID and WeekOff Day are required"
//       });
//     }

//     // Day name to number mapping
//     const dayMap = {
//       'Sunday': 0,
//       'Monday': 1,
//       'Tuesday': 2,
//       'Wednesday': 3,
//       'Thursday': 4,
//       'Friday': 5,
//       'Saturday': 6
//     };

//     if (!dayMap.hasOwnProperty(weekOffDay)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid weekoff day. Use: Sunday, Monday, Tuesday, Wednesday, Thursday, Friday, Saturday"
//       });
//     }

//     const updateData = {
//       weekOffDay
//     };

//     // ✅ NEW LOGIC: weekOffType ke hisaab se weekOffPerMonth set karo
//     if (weekOffType === '0+2') {
//       updateData.weekOffPerMonth = 2;
//       updateData.weekOffType = '0+2';
//     }
//     else if (weekOffType === '0+4') {
//       updateData.weekOffPerMonth = 4;
//       updateData.weekOffType = '0+4';
//     }
//     else if (weekOffType === 'manual') {
//       // Agar manual value di gayi hai to use karo
//       if (typeof weekOffPerMonth === "number" && weekOffPerMonth > 0) {
//         updateData.weekOffPerMonth = weekOffPerMonth;
//         updateData.weekOffType = 'manual';
//       } else {
//         // Manual select kiya lekin value nahi di, to 4 by default
//         updateData.weekOffPerMonth = 4;
//         updateData.weekOffType = '0+4';
//       }
//     }
//     else if (typeof weekOffPerMonth === "number" && weekOffPerMonth > 0) {
//       // Old format support
//       updateData.weekOffPerMonth = weekOffPerMonth;
//       updateData.weekOffType = weekOffPerMonth === 2 ? '0+2' : '0+4';
//     }
//     else {
//       // Kuch nahi select kiya, to default 4
//       updateData.weekOffPerMonth = 4;
//       updateData.weekOffType = '0+4';
//     }

//     // Update the hardcoded mapping
//     EMPLOYEE_WEEKOFF_MAP[employeeId] = {
//       weekOffDay: weekOffDay,
//       dayNum: dayMap[weekOffDay],
//       weekOffPerMonth: updateData.weekOffPerMonth,
//       weekOffType: updateData.weekOffType
//     };

//     const updatedEmp = await Employee.findOneAndUpdate(
//       { employeeId },
//       updateData,
//       { new: true }
//     );

//     if (!updatedEmp) {
//       return res.status(404).json({
//         success: false,
//         message: "Employee not found"
//       });
//     }



//     console.log(`✅ Updated weekoff for ${employeeId}: ${weekOffDay}, type: ${updateData.weekOffType}, days: ${updateData.weekOffPerMonth}`);

//     res.json({
//       success: true,
//       message: `WeekOff updated for ${employeeId}`,
//       config: EMPLOYEE_WEEKOFF_MAP[employeeId],
//       updatedEmp: updatedEmp
//     });

//   } catch (error) {
//     console.error('❌ Error updating weekoff config:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error updating weekoff configuration',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Get WeekOff Configuration
//  */
// exports.getWeekOffConfig = async (req, res) => {
//   try {
//     res.json({
//       success: true,
//       config: EMPLOYEE_WEEKOFF_MAP,
//       count: Object.keys(EMPLOYEE_WEEKOFF_MAP).length,
//       note: "Current employee weekoff configuration"
//     });
//   } catch (error) {
//     console.error('❌ Error getting weekoff config:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching weekoff configuration',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Check Month Data - Diagnostic Function
//  */
// exports.checkMonthData = async (req, res) => {
//   try {
//     const { month1, month2 } = req.query;

//     console.log(`🔍 Checking data for months: ${month1} and ${month2}`);

//     // Get summaries for both months
//     const summaries1 = await AttendanceSummary.find({ month: month1 });
//     const summaries2 = await AttendanceSummary.find({ month: month2 });

//     // Get leaves for both months
//     const [year1, monthNum1] = month1.split("-").map(Number);
//     const start1 = new Date(year1, monthNum1 - 1, 1);
//     const end1 = new Date(year1, monthNum1, 0, 23, 59, 59, 999);

//     const [year2, monthNum2] = month2.split("-").map(Number);
//     const start2 = new Date(year2, monthNum2 - 1, 1);
//     const end2 = new Date(year2, monthNum2, 0, 23, 59, 59, 999);

//     const leaves1 = await Leave.find({
//       status: 'approved',
//       $or: [
//         { startDate: { $gte: start1, $lte: end1 } },
//         { endDate: { $gte: start1, $lte: end1 } },
//         {
//           $and: [
//             { startDate: { $lte: start1 } },
//             { endDate: { $gte: end1 } }
//           ]
//         }
//       ]
//     });

//     const leaves2 = await Leave.find({
//       status: 'approved',
//       $or: [
//         { startDate: { $gte: start2, $lte: end2 } },
//         { endDate: { $gte: start2, $lte: end2 } },
//         {
//           $and: [
//             { startDate: { $lte: start2 } },
//             { endDate: { $gte: end2 } }
//           ]
//         }
//       ]
//     });

//     // Find employees with data in both months
//     const employees = await Employee.find({});
//     const crossMonthEmployees = [];

//     employees.forEach(emp => {
//       const inMonth1 = summaries1.find(s => s.employeeId === emp.employeeId);
//       const inMonth2 = summaries2.find(s => s.employeeId === emp.employeeId);
//       const leavesIn1 = leaves1.filter(l => l.employeeId === emp.employeeId);
//       const leavesIn2 = leaves2.filter(l => l.employeeId === emp.employeeId);

//       if (inMonth1 && inMonth2) {
//         crossMonthEmployees.push({
//           employeeId: emp.employeeId,
//           name: emp.name,
//           [month1]: {
//             presentDays: inMonth1.presentDays,
//             totalWorkingDays: inMonth1.totalWorkingDays,
//             leaves: leavesIn1.length
//           },
//           [month2]: {
//             presentDays: inMonth2.presentDays,
//             totalWorkingDays: inMonth2.totalWorkingDays,
//             leaves: leavesIn2.length
//           }
//         });
//       }
//     });

//     res.json({
//       success: true,
//       months: { month1, month2 },
//       summaries: {
//         [month1]: summaries1.length,
//         [month2]: summaries2.length
//       },
//       leaves: {
//         [month1]: leaves1.length,
//         [month2]: leaves2.length
//       },
//       crossMonthEmployees: crossMonthEmployees.length > 0 ? crossMonthEmployees : "No cross-month data found",
//       note: "This is diagnostic only - no data changed"
//     });

//   } catch (error) {
//     console.error('❌ Check error:', error);
//     res.status(500).json({ success: false, error: error.message });
//   }
// };


// // ============================================================================
// // 🚀 DYNAMIC SHIFT LOGIC IMPLEMENTATION (Added by Assistant)
// // ============================================================================

// /**
//  * 🛠️ Helper: Get Default Shift Time
//  */
// const getDefaultShiftTime = (shiftType) => {
//   switch (shiftType) {
//     case "Morning": return { start: "06:00", end: "15:00" }; // 9 hours
//     case "Evening": return { start: "14:00", end: "23:00" }; // 9 hours
//     case "Night": return { start: "22:00", end: "07:00" }; // 9 hours
//     case "General": return { start: "10:00", end: "19:00" }; // 9 hours
//     default: return { start: "10:00", end: "19:00" };
//   }
// };

// /**
//  * 🛠️ Helper: Get Employee Shift
//  */
// const getEmployeeShift = (employeeId, shiftsData, masterShifts) => {
//   if (!shiftsData || !masterShifts) return null;

//   // Find assigned shift
//   let assignedShift = shiftsData.find(
//     (s) =>
//       s.employeeAssignment &&
//       (s.employeeAssignment.employeeId === employeeId || s.employeeAssignment.employeeId === String(employeeId))
//   );

//   let startTime = "10:00";
//   let endTime = "19:00";
//   let shiftName = "General";
//   let shiftType = "General";

//   if (assignedShift && assignedShift.employeeAssignment) {
//     shiftName = assignedShift.shiftName;
//     shiftType = assignedShift.shiftType;

//     const empAssign = assignedShift.employeeAssignment;

//     if (empAssign.startTime && empAssign.endTime) {
//       startTime = empAssign.startTime;
//       endTime = empAssign.endTime;
//     } else if (empAssign.selectedTimeRange) {
//       // Parse "10:00 - 19:00"
//       const parts = empAssign.selectedTimeRange.split("-").map(p => p.trim());
//       if (parts.length === 2) {
//         startTime = parts[0];
//         endTime = parts[1];
//       }
//     }
//   }

//   // Calculate Duration
//   let duration = 9;
//   if (startTime && endTime) {
//     const start = new Date(`2000-01-01T${startTime}`);
//     const end = new Date(`2000-01-01T${endTime}`);
//     if (end < start) end.setDate(end.getDate() + 1); // Cross midnight

//     const diff = (end - start) / (1000 * 60 * 60);
//     duration = Number(diff.toFixed(2));
//   }

//   return {
//     name: shiftName,
//     type: shiftType,
//     startTime: startTime,
//     endTime: endTime,
//     duration: duration
//   };
// };

// /**
//  * 🛠️ Helper: Calculate Day Type
//  */
// const calculateShiftDayType = (hours, shiftDuration) => {
//   const h = parseFloat(hours) || 0;

//   // 🟢 SHORT SHIFTS (3 - 6 Hours)
//   if (shiftDuration >= 3 && shiftDuration <= 6) {
//     if (h < 2.25) return "full_leave";
//     if (h >= 2.25 && h <= 3.49) return "half";  // Use <= 3.49 for strict compliance
//     return "full"; // 3.5+
//   }

//   // 🟣 STANDARD SHIFTS (8 - 12 Hours)
//   // Note: What about 7 hours? Assuming standard logic applies or falls through.
//   // User specified 8-12. Let's make the fallback standard.
//   else {
//     if (h < 4.5) return "full_leave";
//     if (h >= 4.5 && h <= 8.79) return "half"; // Use <= 8.79
//     return "full"; // 8.8+
//   }
// };

// /**
//  * 🛠️ Helper: Calculate Overtime (Based on Shift End Time)
//  */
// const calculateShiftOT = (checkOutTime, shiftEndTimeStr, checkInTime) => {
//   if (!checkOutTime || !shiftEndTimeStr) return 0;

//   const checkOut = new Date(checkOutTime);
//   const checkIn = new Date(checkInTime);

//   // Construct Shift End Date
//   // We assume Shift End is on the same day as CheckIn, UNLESS it crosses midnight or is earlier than checkin?
//   // Safer approach: Construct shift start/end based on CheckIn Date

//   // Parse Shift End Time
//   const [endH, endM] = shiftEndTimeStr.split(":").map(Number);

//   let shiftEnd = new Date(checkIn); // Start with CheckIn Date
//   shiftEnd.setHours(endH, endM, 0, 0);

//   // Handle crossing midnight
//   // If shiftEnd is significantly before checkIn (more than 12 hours?), it's probably next day.
//   // Actually, we should rely on the shift's generic duration or type.
//   // Let's use duration from getEmployeeShift if possible, but here we just have strings.

//   // Simple check: If checkOut is *after* strict shiftEnd, it's OT.
//   // But we need the correct shiftEnd Date.

//   // If CheckOut is before ShiftEnd (same day assumption), diff is negative -> 0 OT.
//   // If CheckOut is after ShiftEnd, diff is positive.

//   // Special case: Night shift.
//   // If checkIn is PM and shiftEnd is AM, shiftEnd is tomorrow.
//   if (checkIn.getHours() > 12 && endH < 12) {
//     shiftEnd.setDate(shiftEnd.getDate() + 1);
//   }

//   // Calculate difference in hours
//   const diffMs = checkOut - shiftEnd;
//   if (diffMs > 0) {
//     return Number((diffMs / (1000 * 60 * 60)).toFixed(2));
//   }

//   return 0;
// };


// /**
//  * 📌 Calculate Summary from Raw Data (DYNAMIC VERSION)
//  * Overwrites previous definition
//  */
// exports.calculateSummary = async (req, res) => {
//   try {
//     const { fromDate, toDate, month } = req.body;

//     console.log("📥 Dynamic CalculateSummary called with:", { month, fromDate, toDate });

//     let query = {};
//     let processedMonth = month;

//     // Filter Logic
//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59.999Z")
//       };
//       if (!month) {
//         const d = new Date(fromDate);
//         processedMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
//       }
//     } else if (month) {
//       const [year, m] = month.split("-");
//       const start = new Date(year, m - 1, 1);
//       const end = new Date(year, m, 0, 23, 59, 59, 999);

//       const today = new Date();
//       if (parseInt(year) === today.getFullYear() && parseInt(m) === (today.getMonth() + 1)) {
//         end.setHours(23, 59, 59, 999);
//       }
//       query.checkInTime = { $gte: start, $lte: end };
//     } else {
//       const today = new Date();
//       const start = new Date(today.getFullYear(), today.getMonth(), 1);
//       const end = new Date(today);
//       end.setHours(23, 59, 59, 999);
//       query.checkInTime = { $gte: start, $lte: end };
//       processedMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
//     }

//     // Fetch Data
//     const attendanceRecords = await Attendance.find(query).sort({ checkInTime: -1 });
//     const employees = await Employee.find({});
//     const allShifts = await Shift.find({});
//     const masterShifts = allShifts.filter(s => s.isMasterShift);

//     const summaryMap = {};
//     const processedDates = {};

//     attendanceRecords.forEach((rec) => {
//       if (!rec.employeeId || !rec.checkInTime) return;
//       const employeeId = rec.employeeId;
//       const checkInDate = new Date(rec.checkInTime);
//       const dateKey = checkInDate.toISOString().split("T")[0];

//       const recordMonth = `${checkInDate.getFullYear()}-${String(checkInDate.getMonth() + 1).padStart(2, "0")}`;
//       if (processedMonth && recordMonth !== processedMonth) return;

//       if (checkInDate > new Date()) return;

//       if (!summaryMap[employeeId]) {
//         const emp = employees.find(e => e.employeeId === employeeId) || {};
//         const shiftInfo = getEmployeeShift(employeeId, allShifts, masterShifts);

//         summaryMap[employeeId] = {
//           employeeId,
//           name: emp.name || `Employee ${employeeId}`,
//           month: processedMonth,
//           presentDays: 0,
//           lateDays: 0,
//           onsiteDays: 0,
//           halfDayWorking: 0,
//           fullDayNotWorking: 0,
//           totalWorkingDays: 0,
//           overTimeHours: 0,
//           onsiteYesDays: 0,
//           onsiteNoDays: 0,
//           shiftName: shiftInfo.name,
//           shiftDuration: shiftInfo.duration,
//           shiftStartTime: shiftInfo.startTime, // Store for late check
//           shiftEndTime: shiftInfo.endTime,     // Store for OT check
//           salaryPerMonth: emp.salaryPerMonth || 0,
//           calculatedSalary: 0,
//           workingDays: 0,
//           reasonCount: { onsite: 0, fieldWork: 0, workFromHome: 0 }
//         };
//         processedDates[employeeId] = new Set();
//       }

//       if (processedDates[employeeId].has(dateKey)) return;
//       processedDates[employeeId].add(dateKey);

//       const empSum = summaryMap[employeeId];

//       // 1. Calculate Hours
//       let hours = 0;
//       if (rec.totalHours !== undefined) {
//         hours = parseFloat(rec.totalHours);
//       } else if (rec.checkOutTime) {
//         hours = (new Date(rec.checkOutTime) - new Date(rec.checkInTime)) / (1000 * 60 * 60);
//       }

//       // 2. Determine Day Type (Hours based)
//       const type = calculateShiftDayType(hours, empSum.shiftDuration);

//       let isWorkingDay = false;

//       if (type === "full") {
//         empSum.presentDays += 1;
//         isWorkingDay = true;
//         empSum.totalWorkingDays += 1;
//       } else if (type === "half") {
//         empSum.halfDayWorking += 1;
//         isWorkingDay = false; // Half day logic handled separately? 
//         // Wait, backend totalWorkingDays adds 0.5.
//         empSum.totalWorkingDays += 0.5;
//       } else {
//         empSum.fullDayNotWorking += 1;
//       }

//       // 3. Calculate OT (Based on Shift End Time if available)
//       if (empSum.shiftEndTime && rec.checkOutTime) {
//         const ot = calculateShiftOT(rec.checkOutTime, empSum.shiftEndTime, rec.checkInTime);
//         empSum.overTimeHours += ot;
//       } else if (type !== "full_leave") {
//         // Fallback: Duration based if no shift times (legacy logic)
//         const ot = Math.max(hours - empSum.shiftDuration, 0);
//         // Only add if explicitly calculated differently? 
//         // If we have strict shift times, we used the block above.
//         // If we don't, we assume 0 or legacy.
//         // Let's stick to strict shift end time OT as requested.
//       }

//       // 4. Late Check (Based on Shift Start Time)
//       if (empSum.shiftStartTime) {
//         const [startH, startM] = empSum.shiftStartTime.split(":").map(Number);
//         const checkInH = checkInDate.getHours();
//         const checkInM = checkInDate.getMinutes();

//         // Late if CheckIn > StartTime
//         if (checkInH > startH || (checkInH === startH && checkInM > startM)) {
//           empSum.lateDays += 1;
//         }
//       } else {
//         // Legacy Default 10:00 AM
//         const h = checkInDate.getHours();
//         const m = checkInDate.getMinutes();
//         if (h > 10 || (h === 10 && m > 0)) {
//           empSum.lateDays += 1;
//         }
//       }

//       // 5. Onsite
//       if (rec.onsite) {
//         empSum.onsiteDays += 1;
//         empSum.onsiteYesDays += 1;
//         empSum.reasonCount.onsite += 1;

//         // SPECIAL LOGIC: If Onsite and NOT already Full Day Present, add to working days?
//         // User's image shows Working Days 7.5 when Present is 0 but Onsite is 8.
//         // This implies Onsite counts as a working day even if hours are low (Full Leave).
//         // Let's implement: If (DayType == "full_leave" AND Onsite == true) -> Consider it working?

//         if (type === "full_leave") {
//           // It was counted as NotWorking above. 
//           // We should effectively convert it to "Present" for working days count calculation?
//           // Or explicitly add 1 to totalWorkingDays?
//           empSum.totalWorkingDays += 1;
//           // Do we valid salary for this? likely yes.
//         }
//         // If "half", it added 0.5. Should Onsite make it 1.0? 
//         // Assuming Onsite overrides hour shortage.
//         else if (type === "half") {
//           empSum.totalWorkingDays += 0.5; // Add remaining 0.5 to make it 1?
//         }

//       } else {
//         empSum.onsiteNoDays += 1;

//         // ✅ Track specific reasons for non-onsite records
//         if (rec.reason === "Work From Home") {
//           empSum.reasonCount.workFromHome += 1;
//         } else if (rec.reason === "Field Work") {
//           empSum.reasonCount.fieldWork += 1;
//         }
//       }
//     });

//     // Convert to Array
//     const summaryArray = Object.values(summaryMap);

//     // Save to DB
//     if (summaryArray.length > 0 && processedMonth) {
//       await AttendanceSummary.deleteMany({ month: processedMonth });

//       const summariesToSave = summaryArray.map(s => ({
//         ...s,
//         month: processedMonth,
//         calculatedAt: new Date(),
//         createdAt: new Date()
//       }));

//       await AttendanceSummary.insertMany(summariesToSave);
//       console.log(`✅ Saved ${summariesToSave.length} summaries for ${processedMonth}`);
//     }

//     res.json({
//       success: true,
//       summary: summaryArray,
//       month: processedMonth
//     });

//   } catch (err) {
//     console.error("❌ Error in calculating summary:", err);
//     res.status(500).json({ success: false, message: err.message });
//   }
// };


// /**
//  * 📌 Update Attendance Record (Dynamic Update)
//  * Overwrites previous definition
//  */
// exports.updateAttendanceDynamic = async (req, res) => {
//   try {
//     const { attendanceId, hours, region, reason } = req.body;

//     if (!attendanceId) return res.status(400).json({ success: false, message: "ID required" });

//     const updateData = {};
//     if (hours !== undefined) updateData.totalHours = parseFloat(hours);
//     if (region !== undefined) updateData.region = region;
//     if (reason !== undefined) {
//       updateData.reason = reason;
//       updateData.comment = reason;
//     }

//     // Recalculate Day Type dynamically if hours changed
//     if (hours !== undefined) {
//       // Need to fetch employee shift for this?
//       // For simplicity, we fetch the record first
//       const record = await Attendance.findById(attendanceId);
//       if (record) {
//         const allShifts = await Shift.find({});
//         const masterShifts = allShifts.filter(s => s.isMasterShift);
//         const shiftInfo = getEmployeeShift(record.employeeId, allShifts, masterShifts);

//         updateData.dayType = calculateShiftDayType(parseFloat(hours), shiftInfo.duration);
//       }
//     }

//     const updatedRecord = await Attendance.findByIdAndUpdate(attendanceId, updateData, { new: true });

//     // Auto Recalculate Summary
//     if (updatedRecord) {
//       const d = new Date(updatedRecord.checkInTime);
//       const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

//       // Call the NEW calculateSummary logic if needed
//     }

//     res.json({
//       success: true,
//       message: "Updated successfully",
//       record: updatedRecord
//     });
//   } catch (error) {
//     res.status(500).json({ success: false, message: error.message });
//   }
// };

// /**
//  * 📌 Update Payroll Details (Bonus, Deductions, etc.) - ✅ NEW FUNCTION
//  */
// exports.updatePayrollDetails = async (req, res) => {
//   try {
//     const { employeeId, month, calculatedSalary, extraWork, presentDays, workingDays, halfDayWorking, fullDayNotWorking, weekOffDays, holidays } = req.body;

//     if (!employeeId || !month) {
//       return res.status(400).json({
//         success: false,
//         message: "Employee ID and Month are required"
//       });
//     }

//     console.log(`💰 Updating payroll for ${employeeId} (${month})`, extraWork);

//     // Find ALL existing summaries (to handle duplicates)
//     const summaries = await AttendanceSummary.find({ employeeId, month });
//     let summary;

//     if (summaries.length === 0) {
//       // If no summary exists (rare if attendance exists), create one
//       summary = new AttendanceSummary({
//         employeeId,
//         month,
//         presentDays: presentDays || 0,
//         totalWorkingDays: workingDays || 0, // Approximate
//         calculatedSalary: calculatedSalary || 0
//       });
//     } else if (summaries.length === 1) {
//       summary = summaries[0];
//     } else {
//       // ⚠️ DUPLICATES FOUND - Merge and Clean
//       console.warn(`⚠️ Found ${summaries.length} duplicate summaries for ${employeeId} - ${month}. Merging...`);

//       // Sort by last updated (createdAt as proxy)
//       summaries.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

//       summary = summaries[0]; // Keep the newest one

//       // Delete others
//       const idsToDelete = summaries.slice(1).map(s => s._id);
//       await AttendanceSummary.deleteMany({ _id: { $in: idsToDelete } });
//       console.log(`🗑️ Deleted ${idsToDelete.length} duplicates.`);
//     }

//     // Update fields
//     if (calculatedSalary !== undefined) summary.calculatedSalary = calculatedSalary;
//     if (extraWork) {
//       console.log(`📝 Saving extraWork for ${employeeId}:`, JSON.stringify(extraWork));
//       summary.extraWork = extraWork;
//     }

//     // Also update day counts if provided (allowing manual override of days)
//     if (presentDays !== undefined) summary.presentDays = presentDays;
//     if (workingDays !== undefined) summary.workingDays = workingDays; // legacy field
//     if (workingDays !== undefined) summary.totalWorkingDays = workingDays;
//     if (halfDayWorking !== undefined) summary.halfDayWorking = halfDayWorking;
//     if (fullDayNotWorking !== undefined) summary.fullDayNotWorking = fullDayNotWorking;
//     if (weekOffDays !== undefined) summary.weekOffDays = weekOffDays;
//     if (holidays !== undefined) summary.holidays = holidays;

//     const savedSummary = await summary.save();
//     console.log(`✅ MongoDB Save Result for ${employeeId}:`, JSON.stringify(savedSummary.extraWork));

//     res.json({
//       success: true,
//       message: "Payroll details updated successfully",
//       summary: savedSummary
//     });

//   } catch (error) {
//     console.error("❌ Error updating payroll:", error);
//     res.status(500).json({
//       success: false,
//       message: "Error updating payroll details",
//       error: error.message
//     });
//   }
// };


// const Attendance = require("../models/Attendance");
// const AttendanceSummary = require("../models/AttendanceSummary");
// const Employee = require("../models/Employee");
// const Leave = require("../models/Leave");
// const Shift = require("../models/Shift"); // ✅ Uncomment karo

// // ✅ YEHI ADD KARNA HAI - Calculate Day Type Function
// const calculateDayType = (hours) => {
//   const h = parseFloat(hours) || 0;

//   const FULL_DAY_THRESHOLD = 8.80;
//   const HALF_DAY_THRESHOLD = 4;

//   if (h > FULL_DAY_THRESHOLD) {
//     return "full";
//   } else if (h >= HALF_DAY_THRESHOLD) {
//     return "half";
//   } else {
//     return "full_leave";
//   }
// };

// // ✅ HELPER FUNCTION: Calculate dynamic weekoffs for specific day
// const calculateWeekOffsForDay = (year, month, targetDay) => {
//   const monthIndex = month - 1;
//   const daysInMonth = new Date(year, month, 0).getDate();

//   let count = 0;
//   for (let day = 1; day <= daysInMonth; day++) {
//     const currentDate = new Date(year, monthIndex, day);
//     if (currentDate.getDay() === targetDay) {
//       count++;
//     }
//   }
//   return count;
// };

// // ✅ EMPLOYEE WEEKOFF MAPPING
// const EMPLOYEE_WEEKOFF_MAP = {
//   'EMP001': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP002': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP003': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP004': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP005': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP008': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP006': { weekOffDay: 'Tuesday', dayNum: 2, weekOffType: '0+2', weekOffPerMonth: 2 },
//   'EMP007': { weekOffDay: 'Friday', dayNum: 5, weekOffType: '0+4', weekOffPerMonth: 4 },
// };

// /**
//  * 📌 Get All Attendance Records with Filters
//  */
// exports.getAllAttendance = async (req, res) => {
//   try {
//     const { fromDate, toDate, month, employeeId } = req.query;

//     let query = {};

//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + 'T23:59:59.999Z')
//       };
//     }

//     if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     if (employeeId) {
//       query.employeeId = employeeId;
//     }

//     const records = await Attendance.find(query)
//       .sort({ checkInTime: -1 })
//       .lean();

//     res.json({
//       success: true,
//       records: records,
//       count: records.length
//     });

//   } catch (error) {
//     console.error('❌ Error fetching attendance:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching attendance records',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Update Attendance Record - ✅ FIXED COMMENT FIELD
//  */
// exports.updateAttendance = async (req, res) => {
//   try {
//     const { attendanceId, hours, region, reason, employeeId, date, checkInTime, checkOutTime, comment } = req.body;

//     console.log('📝 Update request received:', { 
//       attendanceId, 
//       hours, 
//       region, 
//       reason, 
//       employeeId, 
//       date, 
//       checkInTime, 
//       checkOutTime,
//       comment // ✅ Comment bhi log karo
//     });

//     let updatedRecord;
//     let targetDate;

//     // ✅ CASE 1: Update Existing Record
//     if (attendanceId) {
//       const updateData = {};
//       if (hours !== undefined) updateData.totalHours = parseFloat(hours);
//       if (region !== undefined) updateData.region = region;
//       if (reason !== undefined) updateData.reason = reason;
//       if (comment !== undefined) updateData.comment = comment; // ✅ YAHAN COMMENT SAVE HO RAHA HAI

//       if (checkInTime) updateData.checkInTime = new Date(checkInTime);
//       if (checkOutTime) updateData.checkOutTime = new Date(checkOutTime);

//       if (checkInTime && checkOutTime) {
//         const start = new Date(checkInTime);
//         const end = new Date(checkOutTime);
//         const diffMs = end - start;
//         const diffHours = diffMs / (1000 * 60 * 60);
//         updateData.totalHours = parseFloat(diffHours.toFixed(2));
//         updateData.status = "checked-out";
//       }

//       if (updateData.totalHours !== undefined) {
//         updateData.dayType = calculateDayType(updateData.totalHours);
//       }

//       updatedRecord = await Attendance.findByIdAndUpdate(
//         attendanceId,
//         updateData,
//         { new: true, runValidators: true }
//       );

//       if (!updatedRecord) {
//         return res.status(404).json({
//           success: false,
//           message: 'Attendance record not found'
//         });
//       }

//       targetDate = updatedRecord.checkInTime;
//     }
//     // ✅ CASE 2: Create New Record
//     else if (employeeId && date && checkInTime) {
//       if (!checkInTime) {
//         return res.status(400).json({ success: false, message: "Check-in time is required for new record" });
//       }

//       const newCheckIn = new Date(checkInTime);
//       const newCheckOut = checkOutTime ? new Date(checkOutTime) : null;
//       let totalHours = 0;

//       if (newCheckOut) {
//         const diffMs = newCheckOut - newCheckIn;
//         totalHours = parseFloat((diffMs / (1000 * 60 * 60)).toFixed(2));
//       } else if (hours) {
//         totalHours = parseFloat(hours);
//       }

//       updatedRecord = await Attendance.create({
//         employeeId,
//         checkInTime: newCheckIn,
//         checkOutTime: newCheckOut,
//         totalHours: totalHours,
//         reason: reason || "Onsite",
//         comment: comment || "Admin created", // ✅ COMMENT SAVE KARO
//         status: newCheckOut ? "checked-out" : "checked-in",
//         onsite: reason === "Onsite",
//         dayType: calculateDayType(totalHours)
//       });

//       targetDate = newCheckIn;
//     } else {
//       console.log("❌ Missing required fields for update/create:");
//       return res.status(400).json({
//         success: false,
//         message: 'Attendance ID OR (Employee ID + Date + Check-In) is required'
//       });
//     }

//     console.log('✅ Attendance record saved. Comment:', updatedRecord.comment);

//     // 🔥 AUTO RECALCULATE SUMMARY
//     const d = new Date(targetDate);
//     const monthForSummary = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

//     await AttendanceSummary.deleteMany({ month: monthForSummary });
//     await exports.calculateSummary(
//       { body: { month: monthForSummary } },
//       { json: () => { } }
//     );

//     res.json({
//       success: true,
//       message: 'Attendance record updated successfully',
//       record: updatedRecord
//     });

//   } catch (error) {
//     console.error('❌ Error updating attendance:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error updating attendance record',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Save Attendance Summary
//  */
// exports.saveSummary = async (req, res) => {
//   try {
//     const { summaries, fromDate, toDate, month } = req.body;

//     if (!summaries || !Array.isArray(summaries)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid summary data"
//       });
//     }

//     let deleteQuery = {};
//     if (month) {
//       deleteQuery.month = month;
//     } else if (fromDate && toDate) {
//       deleteQuery.fromDate = fromDate;
//       deleteQuery.toDate = toDate;
//     }

//     if (Object.keys(deleteQuery).length > 0) {
//       await AttendanceSummary.deleteMany(deleteQuery);
//     }

//     const insertData = summaries.map((summary) => ({
//       employeeId: summary.employeeId,
//       name: summary.name,
//       month: summary.month,
//       presentDays: summary.presentDays || 0,
//       lateDays: summary.lateDays || 0,
//       onsiteDays: summary.onsiteDays || 0,
//       halfDayWorking: summary.halfDayWorking || summary.halfDayLeaves || 0,
//       fullDayNotWorking: summary.fullDayNotWorking || summary.fullDayLeaves || 0,
//       totalWorkingDays: summary.totalWorkingDays || 0,
//       fromDate: fromDate || null,
//       toDate: toDate || null,
//       calculatedSalary: summary.calculatedSalary || 0,
//       workingDays: summary.workingDays || 0,
//       overTimeHours: summary.overTimeHours || 0,
//       onsiteYesDays: summary.onsiteYesDays || 0,
//       onsiteNoDays: summary.onsiteNoDays || 0,
//       reasonCount: summary.reasonCount || {
//         onsite: 0,
//         fieldWork: 0,
//         workFromHome: 0
//       },
//       extraWork: summary.extraWork || {
//         extraDays: 0,
//         extraHours: 0,
//         bonus: 0,
//         deductions: 0,
//         reason: ""
//       },
//       createdAt: new Date()
//     }));

//     const result = await AttendanceSummary.insertMany(insertData);

//     res.json({
//       success: true,
//       message: "Summary saved successfully",
//       count: result.length,
//       data: result
//     });

//   } catch (err) {
//     console.error('❌ Error saving summary:', err);
//     res.status(500).json({
//       success: false,
//       message: err.message
//     });
//   }
// };

// /**
//  * 📌 Get Saved Summary
//  */
// exports.getSummary = async (req, res) => {
//   try {
//     const { month, fromDate, toDate, employeeId } = req.query;

//     let filter = {};

//     if (fromDate && toDate) {
//       filter.createdAt = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59.999Z")
//       };
//     }

//     if (month) {
//       filter.month = month;
//     }

//     if (employeeId) {
//       filter.employeeId = employeeId;
//     }

//     let data = await AttendanceSummary.find(filter).sort({ createdAt: -1 });

//     res.json({
//       success: true,
//       count: data.length,
//       summary: data,
//       note: "Data from DB (Manual edits respected)"
//     });
//   } catch (err) {
//     console.error('❌ Error fetching summary:', err);
//     res.status(500).json({
//       success: false,
//       message: err.message
//     });
//   }
// };

// /**
//  * 📌 Get Employee Details for Specific Employee - ✅ COMMENT FIELD INCLUDED
//  */
// exports.getEmployeeDetails = async (req, res) => {
//   try {
//     const { employeeId, fromDate, toDate, month } = req.query;

//     if (!employeeId) {
//       return res.status(400).json({
//         success: false,
//         message: 'Employee ID is required'
//       });
//     }

//     let query = { employeeId };

//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + 'T23:59:59.999Z')
//       };
//     }

//     if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     const details = await Attendance.find(query)
//       .sort({ checkInTime: 1 }) // ✅ Ascending order (oldest first)
//       .lean();

//     const employee = await Employee.findOne({ employeeId });

//     res.json({
//       success: true,
//       employee: employee || { employeeId, name: 'Unknown' },
//       details: details,
//       count: details.length
//     });

//   } catch (error) {
//     console.error('❌ Error fetching employee details:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching employee details',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Fix Wrong Summary Data
//  */
// exports.fixSummaryData = async (req, res) => {
//   try {
//     const { month } = req.body;

//     if (!month) {
//       return res.status(400).json({
//         success: false,
//         message: "Month is required (e.g., 2025-12)"
//       });
//     }

//     const today = new Date();
//     const currentYear = today.getFullYear();
//     const currentMonth = today.getMonth() + 1;
//     const currentDay = today.getDate();

//     const [year, monthNum] = month.split('-').map(Number);

//     let updateCount = 0;

//     if (year === currentYear && monthNum === currentMonth) {
//       const summaries = await AttendanceSummary.find({ month });

//       for (const summary of summaries) {
//         const correctedPresent = Math.min(summary.presentDays, currentDay);
//         const correctedLate = Math.min(summary.lateDays, currentDay);
//         const correctedOnsite = Math.min(summary.onsiteDays, currentDay);
//         const correctedHalf = Math.min(summary.halfDayWorking, currentDay);
//         const correctedFullLeave = Math.min(summary.fullDayNotWorking, currentDay);
//         const correctedTotal = correctedPresent + (correctedHalf * 0.5);

//         if (summary.presentDays !== correctedPresent ||
//           summary.lateDays !== correctedLate ||
//           summary.totalWorkingDays !== correctedTotal) {

//           await AttendanceSummary.findByIdAndUpdate(
//             summary._id,
//             {
//               presentDays: correctedPresent,
//               lateDays: correctedLate,
//               onsiteDays: correctedOnsite,
//               halfDayWorking: correctedHalf,
//               fullDayNotWorking: correctedFullLeave,
//               totalWorkingDays: correctedTotal
//             }
//           );

//           updateCount++;
//         }
//       }
//     }

//     res.json({
//       success: true,
//       message: `Fixed ${updateCount} summary records for ${month}`,
//       fixedCount: updateCount
//     });

//   } catch (error) {
//     console.error('❌ Error fixing summary:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fixing summary data',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Get Salaries
//  */
// exports.getSalaries = async (req, res) => {
//   try {
//     let { month } = req.query;

//     if (!month || month.trim() === "") {
//       const today = new Date();
//       month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
//     }

//     month = month.trim();

//     const [year, monthNum] = month.split("-").map(Number);

//     if (isNaN(year) || isNaN(monthNum)) {
//       return res.status(400).json({ success: false, message: "Invalid month" });
//     }

//     const start = new Date(year, monthNum - 1, 1);
//     const end = new Date(year, monthNum, 0, 23, 59, 59, 999);
//     const daysInMonth = new Date(year, monthNum, 0).getDate();

//     const employees = await Employee.find({});
//     const attendanceSummaries = await AttendanceSummary.find({ month });

//     const allApprovedLeaves = await Leave.find({
//       status: "approved",
//       $or: [
//         { startDate: { $regex: `^${month}` } },
//         { endDate: { $regex: `^${month}` } }
//       ]
//     });

//     const attendanceMap = {};
//     attendanceSummaries.forEach(a => {
//       attendanceMap[a.employeeId] = a;
//     });

//     const sundaysInMonth = calculateWeekOffsForDay(year, monthNum, 0);

//     const salaryMap = {};

//     employees.forEach(emp => {
//       let weekOffDay = emp.weekOffDay || "Sunday";
//       const dayMap = {
//         Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3,
//         Thursday: 4, Friday: 5, Saturday: 6
//       };
//       const weekOffDayNum = dayMap[weekOffDay] ?? 0;

//       let weekOffs = 0;
//       let weekOffSource = "default";

//       if (emp.weekOffType === '0+2') {
//         weekOffs = 2;
//         weekOffSource = "0+2_fixed";
//       }
//       else if (emp.weekOffType === '0+4') {
//         weekOffs = 4;
//         weekOffSource = "0+4_fixed";
//       }
//       else if (emp.weekOffType === 'manual') {
//         weekOffs = emp.weekOffPerMonth || 4;
//         weekOffSource = "manual";
//       }
//       else if (emp.weekOffPerMonth === 4 && weekOffDay === "Sunday") {
//         weekOffs = sundaysInMonth === 5 ? 5 : 4;
//         weekOffSource = "0+4_sunday_auto";
//       }
//       else if (emp.weekOffPerMonth === 2) {
//         weekOffs = 2;
//         weekOffSource = "0+2_fixed_no_increment";
//       }
//       else if (typeof emp.weekOffPerMonth === "number") {
//         weekOffs = emp.weekOffPerMonth;
//         weekOffSource = "fixed_from_db";
//       }
//       else {
//         weekOffs = calculateWeekOffsForDay(year, monthNum, weekOffDayNum);
//         weekOffSource = "dynamic";
//       }

//       const empAttendance = attendanceMap[emp.employeeId];
//       const presentDays = empAttendance?.presentDays || 0;
//       const halfDays = empAttendance?.halfDayWorking || 0;
//       const effectiveWorkingDays = presentDays + (halfDays * 0.5);

//       const salaryPerMonth = emp.salaryPerMonth || 0;
//       const dailyRate = salaryPerMonth / daysInMonth;

//       const empLeaves = allApprovedLeaves.filter(l => l.employeeId === emp.employeeId);

//       let paidLeaveDays = 0;
//       empLeaves.forEach(leave => {
//         const leaveStart = new Date(leave.startDate);
//         const leaveEnd = new Date(leave.endDate);

//         const overlapStart = new Date(Math.max(leaveStart, start));
//         const overlapEnd = new Date(Math.min(leaveEnd, end));

//         if (overlapStart <= overlapEnd) {
//           const diffTime = Math.abs(overlapEnd - overlapStart);
//           const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

//           if (["CL", "EL", "COFF", "Casual Leave", "Earned Leave", "Comp Off"].includes(leave.leaveType)) {
//             paidLeaveDays += diffDays;
//           }
//         }
//       });

//       const paidDays = effectiveWorkingDays + weekOffs + paidLeaveDays;

//       const storedExtraWork = empAttendance?.extraWork || {
//         extraDays: 0,
//         extraHours: 0,
//         bonus: 0,
//         deductions: 0,
//         reason: ""
//       };

//       let calculatedSalary = Math.round(paidDays * dailyRate);

//       if (storedExtraWork) {
//         const extraDaysAmount = (storedExtraWork.extraDays || 0) * dailyRate;
//         const bonus = storedExtraWork.bonus || 0;
//         const deductions = storedExtraWork.deductions || 0;

//         calculatedSalary = Math.round(calculatedSalary + extraDaysAmount + bonus - deductions);
//       }

//       if (empAttendance?.calculatedSalary) {
//         calculatedSalary = empAttendance.calculatedSalary;
//       }

//       salaryMap[emp.employeeId] = {
//         employeeId: emp.employeeId,
//         name: emp.name,
//         month,
//         presentDays,
//         extraWork: storedExtraWork,
//         halfDayWorking: halfDays,
//         totalWorkingDays: effectiveWorkingDays,
//         weekOffs,
//         weekOffDay,
//         weekOffType: emp.weekOffType || (emp.weekOffPerMonth === 2 ? '0+2' : '0+4'),
//         weekOffSource,
//         salaryPerMonth,
//         salaryPerDay: Number(dailyRate.toFixed(2)),
//         paidDays,
//         calculatedSalary,
//         calculatedSalaryDisplay: `₹${calculatedSalary}`,
//         monthDays: daysInMonth
//       };
//     });

//     res.json({
//       success: true,
//       month,
//       salaries: Object.values(salaryMap),
//       count: Object.values(salaryMap).length,
//       monthDays: daysInMonth,
//       note: "0+2: 2 days | 0+4: 4 days | Manual: user defined"
//     });

//   } catch (error) {
//     console.error("❌ Error in getSalaries:", error);
//     res.status(500).json({ success: false, error: error.message });
//   }
// };

// /**
//  * 📌 Update Employee WeekOff Configuration
//  */
// exports.updateWeekOffConfig = async (req, res) => {
//   try {
//     const { employeeId, weekOffDay, weekOffPerMonth, weekOffType } = req.body;

//     if (!employeeId || !weekOffDay) {
//       return res.status(400).json({
//         success: false,
//         message: "Employee ID and WeekOff Day are required"
//       });
//     }

//     const dayMap = {
//       'Sunday': 0,
//       'Monday': 1,
//       'Tuesday': 2,
//       'Wednesday': 3,
//       'Thursday': 4,
//       'Friday': 5,
//       'Saturday': 6
//     };

//     if (!dayMap.hasOwnProperty(weekOffDay)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid weekoff day. Use: Sunday, Monday, Tuesday, Wednesday, Thursday, Friday, Saturday"
//       });
//     }

//     const updateData = {
//       weekOffDay
//     };

//     if (weekOffType === '0+2') {
//       updateData.weekOffPerMonth = 2;
//       updateData.weekOffType = '0+2';
//     }
//     else if (weekOffType === '0+4') {
//       updateData.weekOffPerMonth = 4;
//       updateData.weekOffType = '0+4';
//     }
//     else if (weekOffType === 'manual') {
//       if (typeof weekOffPerMonth === "number" && weekOffPerMonth > 0) {
//         updateData.weekOffPerMonth = weekOffPerMonth;
//         updateData.weekOffType = 'manual';
//       } else {
//         updateData.weekOffPerMonth = 4;
//         updateData.weekOffType = '0+4';
//       }
//     }
//     else if (typeof weekOffPerMonth === "number" && weekOffPerMonth > 0) {
//       updateData.weekOffPerMonth = weekOffPerMonth;
//       updateData.weekOffType = weekOffPerMonth === 2 ? '0+2' : '0+4';
//     }
//     else {
//       updateData.weekOffPerMonth = 4;
//       updateData.weekOffType = '0+4';
//     }

//     EMPLOYEE_WEEKOFF_MAP[employeeId] = {
//       weekOffDay: weekOffDay,
//       dayNum: dayMap[weekOffDay],
//       weekOffPerMonth: updateData.weekOffPerMonth,
//       weekOffType: updateData.weekOffType
//     };

//     const updatedEmp = await Employee.findOneAndUpdate(
//       { employeeId },
//       updateData,
//       { new: true }
//     );

//     if (!updatedEmp) {
//       return res.status(404).json({
//         success: false,
//         message: "Employee not found"
//       });
//     }

//     res.json({
//       success: true,
//       message: `WeekOff updated for ${employeeId}`,
//       config: EMPLOYEE_WEEKOFF_MAP[employeeId],
//       updatedEmp: updatedEmp
//     });

//   } catch (error) {
//     console.error('❌ Error updating weekoff config:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error updating weekoff configuration',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Get WeekOff Configuration
//  */
// exports.getWeekOffConfig = async (req, res) => {
//   try {
//     res.json({
//       success: true,
//       config: EMPLOYEE_WEEKOFF_MAP,
//       count: Object.keys(EMPLOYEE_WEEKOFF_MAP).length,
//       note: "Current employee weekoff configuration"
//     });
//   } catch (error) {
//     console.error('❌ Error getting weekoff config:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching weekoff configuration',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Check Month Data - Diagnostic Function
//  */
// exports.checkMonthData = async (req, res) => {
//   try {
//     const { month1, month2 } = req.query;

//     const summaries1 = await AttendanceSummary.find({ month: month1 });
//     const summaries2 = await AttendanceSummary.find({ month: month2 });

//     const [year1, monthNum1] = month1.split("-").map(Number);
//     const start1 = new Date(year1, monthNum1 - 1, 1);
//     const end1 = new Date(year1, monthNum1, 0, 23, 59, 59, 999);

//     const [year2, monthNum2] = month2.split("-").map(Number);
//     const start2 = new Date(year2, monthNum2 - 1, 1);
//     const end2 = new Date(year2, monthNum2, 0, 23, 59, 59, 999);

//     const leaves1 = await Leave.find({
//       status: 'approved',
//       $or: [
//         { startDate: { $gte: start1, $lte: end1 } },
//         { endDate: { $gte: start1, $lte: end1 } },
//         {
//           $and: [
//             { startDate: { $lte: start1 } },
//             { endDate: { $gte: end1 } }
//           ]
//         }
//       ]
//     });

//     const leaves2 = await Leave.find({
//       status: 'approved',
//       $or: [
//         { startDate: { $gte: start2, $lte: end2 } },
//         { endDate: { $gte: start2, $lte: end2 } },
//         {
//           $and: [
//             { startDate: { $lte: start2 } },
//             { endDate: { $gte: end2 } }
//           ]
//         }
//       ]
//     });

//     const employees = await Employee.find({});
//     const crossMonthEmployees = [];

//     employees.forEach(emp => {
//       const inMonth1 = summaries1.find(s => s.employeeId === emp.employeeId);
//       const inMonth2 = summaries2.find(s => s.employeeId === emp.employeeId);
//       const leavesIn1 = leaves1.filter(l => l.employeeId === emp.employeeId);
//       const leavesIn2 = leaves2.filter(l => l.employeeId === emp.employeeId);

//       if (inMonth1 && inMonth2) {
//         crossMonthEmployees.push({
//           employeeId: emp.employeeId,
//           name: emp.name,
//           [month1]: {
//             presentDays: inMonth1.presentDays,
//             totalWorkingDays: inMonth1.totalWorkingDays,
//             leaves: leavesIn1.length
//           },
//           [month2]: {
//             presentDays: inMonth2.presentDays,
//             totalWorkingDays: inMonth2.totalWorkingDays,
//             leaves: leavesIn2.length
//           }
//         });
//       }
//     });

//     res.json({
//       success: true,
//       months: { month1, month2 },
//       summaries: {
//         [month1]: summaries1.length,
//         [month2]: summaries2.length
//       },
//       leaves: {
//         [month1]: leaves1.length,
//         [month2]: leaves2.length
//       },
//       crossMonthEmployees: crossMonthEmployees.length > 0 ? crossMonthEmployees : "No cross-month data found",
//       note: "This is diagnostic only - no data changed"
//     });

//   } catch (error) {
//     console.error('❌ Check error:', error);
//     res.status(500).json({ success: false, error: error.message });
//   }
// };

// // ============================================================================
// // 🚀 DYNAMIC SHIFT LOGIC IMPLEMENTATION
// // ============================================================================

// /**
//  * 🛠️ Helper: Get Default Shift Time
//  */
// const getDefaultShiftTime = (shiftType) => {
//   switch (shiftType) {
//     case "Morning": return { start: "06:00", end: "15:00" };
//     case "Evening": return { start: "14:00", end: "23:00" };
//     case "Night": return { start: "22:00", end: "07:00" };
//     case "General": return { start: "10:00", end: "19:00" };
//     default: return { start: "10:00", end: "19:00" };
//   }
// };

// /**
//  * 🛠️ Helper: Get Employee Shift
//  */
// const getEmployeeShift = (employeeId, shiftsData, masterShifts) => {
//   if (!shiftsData || !masterShifts) return null;

//   let assignedShift = shiftsData.find(
//     (s) =>
//       s.employeeAssignment &&
//       (s.employeeAssignment.employeeId === employeeId || s.employeeAssignment.employeeId === String(employeeId))
//   );

//   let startTime = "10:00";
//   let endTime = "19:00";
//   let shiftName = "General";
//   let shiftType = "General";

//   if (assignedShift && assignedShift.employeeAssignment) {
//     shiftName = assignedShift.shiftName;
//     shiftType = assignedShift.shiftType;

//     const empAssign = assignedShift.employeeAssignment;

//     if (empAssign.startTime && empAssign.endTime) {
//       startTime = empAssign.startTime;
//       endTime = empAssign.endTime;
//     } else if (empAssign.selectedTimeRange) {
//       const parts = empAssign.selectedTimeRange.split("-").map(p => p.trim());
//       if (parts.length === 2) {
//         startTime = parts[0];
//         endTime = parts[1];
//       }
//     }
//   }

//   let duration = 9;
//   if (startTime && endTime) {
//     const start = new Date(`2000-01-01T${startTime}`);
//     const end = new Date(`2000-01-01T${endTime}`);
//     if (end < start) end.setDate(end.getDate() + 1);

//     const diff = (end - start) / (1000 * 60 * 60);
//     duration = Number(diff.toFixed(2));
//   }

//   return {
//     name: shiftName,
//     type: shiftType,
//     startTime: startTime,
//     endTime: endTime,
//     duration: duration
//   };
// };

// /**
//  * 🛠️ Helper: Calculate Day Type
//  */
// const calculateShiftDayType = (hours, shiftDuration) => {
//   const h = parseFloat(hours) || 0;

//   if (shiftDuration >= 3 && shiftDuration <= 6) {
//     if (h < 2.25) return "full_leave";
//     if (h >= 2.25 && h <= 3.49) return "half";
//     return "full";
//   } else {
//     if (h < 4.5) return "full_leave";
//     if (h >= 4.5 && h <= 8.79) return "half";
//     return "full";
//   }
// };

// /**
//  * 🛠️ Helper: Calculate Overtime
//  */
// const calculateShiftOT = (checkOutTime, shiftEndTimeStr, checkInTime) => {
//   if (!checkOutTime || !shiftEndTimeStr) return 0;

//   const checkOut = new Date(checkOutTime);
//   const checkIn = new Date(checkInTime);

//   const [endH, endM] = shiftEndTimeStr.split(":").map(Number);

//   let shiftEnd = new Date(checkIn);
//   shiftEnd.setHours(endH, endM, 0, 0);

//   if (checkIn.getHours() > 12 && endH < 12) {
//     shiftEnd.setDate(shiftEnd.getDate() + 1);
//   }

//   const diffMs = checkOut - shiftEnd;
//   if (diffMs > 0) {
//     return Number((diffMs / (1000 * 60 * 60)).toFixed(2));
//   }

//   return 0;
// };

// /**
//  * 📌 Calculate Summary from Raw Data (DYNAMIC VERSION)
//  */
// exports.calculateSummary = async (req, res) => {
//   try {
//     const { fromDate, toDate, month } = req.body;

//     let query = {};
//     let processedMonth = month;

//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59.999Z")
//       };
//       if (!month) {
//         const d = new Date(fromDate);
//         processedMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
//       }
//     } else if (month) {
//       const [year, m] = month.split("-");
//       const start = new Date(year, m - 1, 1);
//       const end = new Date(year, m, 0, 23, 59, 59, 999);

//       const today = new Date();
//       if (parseInt(year) === today.getFullYear() && parseInt(m) === (today.getMonth() + 1)) {
//         end.setHours(23, 59, 59, 999);
//       }
//       query.checkInTime = { $gte: start, $lte: end };
//     } else {
//       const today = new Date();
//       const start = new Date(today.getFullYear(), today.getMonth(), 1);
//       const end = new Date(today);
//       end.setHours(23, 59, 59, 999);
//       query.checkInTime = { $gte: start, $lte: end };
//       processedMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
//     }

//     const attendanceRecords = await Attendance.find(query).sort({ checkInTime: -1 });
//     const employees = await Employee.find({});
//     const allShifts = await Shift.find({});
//     const masterShifts = allShifts.filter(s => s.isMasterShift);

//     const summaryMap = {};
//     const processedDates = {};

//     attendanceRecords.forEach((rec) => {
//       if (!rec.employeeId || !rec.checkInTime) return;
//       const employeeId = rec.employeeId;
//       const checkInDate = new Date(rec.checkInTime);
//       const dateKey = checkInDate.toISOString().split("T")[0];

//       const recordMonth = `${checkInDate.getFullYear()}-${String(checkInDate.getMonth() + 1).padStart(2, "0")}`;
//       if (processedMonth && recordMonth !== processedMonth) return;

//       if (checkInDate > new Date()) return;

//       if (!summaryMap[employeeId]) {
//         const emp = employees.find(e => e.employeeId === employeeId) || {};
//         const shiftInfo = getEmployeeShift(employeeId, allShifts, masterShifts);

//         summaryMap[employeeId] = {
//           employeeId,
//           name: emp.name || `Employee ${employeeId}`,
//           month: processedMonth,
//           presentDays: 0,
//           lateDays: 0,
//           onsiteDays: 0,
//           halfDayWorking: 0,
//           fullDayNotWorking: 0,
//           totalWorkingDays: 0,
//           overTimeHours: 0,
//           onsiteYesDays: 0,
//           onsiteNoDays: 0,
//           shiftName: shiftInfo.name,
//           shiftDuration: shiftInfo.duration,
//           shiftStartTime: shiftInfo.startTime,
//           shiftEndTime: shiftInfo.endTime,
//           salaryPerMonth: emp.salaryPerMonth || 0,
//           calculatedSalary: 0,
//           workingDays: 0,
//           reasonCount: { onsite: 0, fieldWork: 0, workFromHome: 0 }
//         };
//         processedDates[employeeId] = new Set();
//       }

//       if (processedDates[employeeId].has(dateKey)) return;
//       processedDates[employeeId].add(dateKey);

//       const empSum = summaryMap[employeeId];

//       let hours = 0;
//       if (rec.totalHours !== undefined) {
//         hours = parseFloat(rec.totalHours);
//       } else if (rec.checkOutTime) {
//         hours = (new Date(rec.checkOutTime) - new Date(rec.checkInTime)) / (1000 * 60 * 60);
//       }

//       const type = calculateShiftDayType(hours, empSum.shiftDuration);

//       if (type === "full") {
//         empSum.presentDays += 1;
//         empSum.totalWorkingDays += 1;
//       } else if (type === "half") {
//         empSum.halfDayWorking += 1;
//         empSum.totalWorkingDays += 0.5;
//       } else {
//         empSum.fullDayNotWorking += 1;
//       }

//       if (empSum.shiftEndTime && rec.checkOutTime) {
//         const ot = calculateShiftOT(rec.checkOutTime, empSum.shiftEndTime, rec.checkInTime);
//         empSum.overTimeHours += ot;
//       }

//       if (empSum.shiftStartTime) {
//         const [startH, startM] = empSum.shiftStartTime.split(":").map(Number);
//         const checkInH = checkInDate.getHours();
//         const checkInM = checkInDate.getMinutes();

//         if (checkInH > startH || (checkInH === startH && checkInM > startM)) {
//           empSum.lateDays += 1;
//         }
//       } else {
//         const h = checkInDate.getHours();
//         const m = checkInDate.getMinutes();
//         if (h > 10 || (h === 10 && m > 0)) {
//           empSum.lateDays += 1;
//         }
//       }

//       if (rec.onsite) {
//         empSum.onsiteDays += 1;
//         empSum.onsiteYesDays += 1;
//         empSum.reasonCount.onsite += 1;

//         if (type === "full_leave") {
//           empSum.totalWorkingDays += 1;
//         } else if (type === "half") {
//           empSum.totalWorkingDays += 0.5;
//         }
//       } else {
//         empSum.onsiteNoDays += 1;

//         if (rec.reason === "Work From Home") {
//           empSum.reasonCount.workFromHome += 1;
//         } else if (rec.reason === "Field Work") {
//           empSum.reasonCount.fieldWork += 1;
//         }
//       }
//     });

//     const summaryArray = Object.values(summaryMap);

//     if (summaryArray.length > 0 && processedMonth) {
//       await AttendanceSummary.deleteMany({ month: processedMonth });

//       const summariesToSave = summaryArray.map(s => ({
//         ...s,
//         month: processedMonth,
//         calculatedAt: new Date(),
//         createdAt: new Date()
//       }));

//       await AttendanceSummary.insertMany(summariesToSave);
//     }

//     res.json({
//       success: true,
//       summary: summaryArray,
//       month: processedMonth
//     });

//   } catch (err) {
//     console.error("❌ Error in calculating summary:", err);
//     res.status(500).json({ success: false, message: err.message });
//   }
// };

// /**
//  * 📌 Update Attendance Record (Dynamic Update) - ✅ FIXED COMMENT FIELD
//  */
// exports.updateAttendanceDynamic = async (req, res) => {
//   try {
//     const { attendanceId, hours, region, reason, comment } = req.body; // ✅ comment field include kiya

//     if (!attendanceId) return res.status(400).json({ success: false, message: "ID required" });

//     const updateData = {};
//     if (hours !== undefined) updateData.totalHours = parseFloat(hours);
//     if (region !== undefined) updateData.region = region;
//     if (reason !== undefined) updateData.reason = reason;
//     if (comment !== undefined) updateData.comment = comment; // ✅ Alag se comment save karo, reason se overwrite mat karo

//     if (hours !== undefined) {
//       const record = await Attendance.findById(attendanceId);
//       if (record) {
//         const allShifts = await Shift.find({});
//         const masterShifts = allShifts.filter(s => s.isMasterShift);
//         const shiftInfo = getEmployeeShift(record.employeeId, allShifts, masterShifts);

//         updateData.dayType = calculateShiftDayType(parseFloat(hours), shiftInfo.duration);
//       }
//     }

//     const updatedRecord = await Attendance.findByIdAndUpdate(attendanceId, updateData, { new: true });

//     res.json({
//       success: true,
//       message: "Updated successfully",
//       record: updatedRecord
//     });
//   } catch (error) {
//     res.status(500).json({ success: false, message: error.message });
//   }
// };

// /**
//  * 📌 Update Payroll Details
//  */
// exports.updatePayrollDetails = async (req, res) => {
//   try {
//     const { employeeId, month, calculatedSalary, extraWork, presentDays, workingDays, halfDayWorking, fullDayNotWorking, weekOffDays, holidays } = req.body;

//     if (!employeeId || !month) {
//       return res.status(400).json({
//         success: false,
//         message: "Employee ID and Month are required"
//       });
//     }

//     const summaries = await AttendanceSummary.find({ employeeId, month });
//     let summary;

//     if (summaries.length === 0) {
//       summary = new AttendanceSummary({
//         employeeId,
//         month,
//         presentDays: presentDays || 0,
//         totalWorkingDays: workingDays || 0,
//         calculatedSalary: calculatedSalary || 0
//       });
//     } else if (summaries.length === 1) {
//       summary = summaries[0];
//     } else {
//       summaries.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
//       summary = summaries[0];
//       const idsToDelete = summaries.slice(1).map(s => s._id);
//       await AttendanceSummary.deleteMany({ _id: { $in: idsToDelete } });
//     }

//     if (calculatedSalary !== undefined) summary.calculatedSalary = calculatedSalary;
//     if (extraWork) {
//       summary.extraWork = extraWork;
//     }

//     if (presentDays !== undefined) summary.presentDays = presentDays;
//     if (workingDays !== undefined) summary.workingDays = workingDays;
//     if (workingDays !== undefined) summary.totalWorkingDays = workingDays;
//     if (halfDayWorking !== undefined) summary.halfDayWorking = halfDayWorking;
//     if (fullDayNotWorking !== undefined) summary.fullDayNotWorking = fullDayNotWorking;
//     if (weekOffDays !== undefined) summary.weekOffDays = weekOffDays;
//     if (holidays !== undefined) summary.holidays = holidays;

//     const savedSummary = await summary.save();

//     res.json({
//       success: true,
//       message: "Payroll details updated successfully",
//       summary: savedSummary
//     });

//   } catch (error) {
//     console.error("❌ Error updating payroll:", error);
//     res.status(500).json({
//       success: false,
//       message: "Error updating payroll details",
//       error: error.message
//     });
//   }
// };


// const Attendance = require("../models/Attendance");
// const AttendanceSummary = require("../models/AttendanceSummary");
// const Employee = require("../models/Employee");
// const Leave = require("../models/Leave");
// const Shift = require("../models/Shift");

// // ✅ YEHI ADD KARNA HAI - Calculate Day Type Function
// const calculateDayType = (hours) => {
//   const h = parseFloat(hours) || 0;

//   const FULL_DAY_THRESHOLD = 8.80;
//   const HALF_DAY_THRESHOLD = 4;

//   if (h > FULL_DAY_THRESHOLD) {
//     return "full";
//   } else if (h >= HALF_DAY_THRESHOLD) {
//     return "half";
//   } else {
//     return "full_leave";
//   }
// };

// // ✅ HELPER FUNCTION: Calculate dynamic weekoffs for specific day
// const calculateWeekOffsForDay = (year, month, targetDay) => {
//   const monthIndex = month - 1;
//   const daysInMonth = new Date(year, month, 0).getDate();

//   let count = 0;
//   for (let day = 1; day <= daysInMonth; day++) {
//     const currentDate = new Date(year, monthIndex, day);
//     if (currentDate.getDay() === targetDay) {
//       count++;
//     }
//   }
//   return count;
// };

// // ✅ EMPLOYEE WEEKOFF MAPPING
// const EMPLOYEE_WEEKOFF_MAP = {
//   'EMP001': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP002': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP003': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP004': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP005': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP008': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
//   'EMP006': { weekOffDay: 'Tuesday', dayNum: 2, weekOffType: '0+2', weekOffPerMonth: 2 },
//   'EMP007': { weekOffDay: 'Friday', dayNum: 5, weekOffType: '0+4', weekOffPerMonth: 4 },
//   // ✅ Subir - 3 working days per week (Tuesday, Wednesday, Thursday)
//   'SUB001': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4, workingDaysPerWeek: 3 }
// };

// // ============================================================================
// // 🚀 DYNAMIC SHIFT LOGIC IMPLEMENTATION
// // ============================================================================

// /**
//  * 🛠️ Helper: Get Default Shift Time
//  */
// const getDefaultShiftTime = (shiftType) => {
//   switch (shiftType) {
//     case "Morning": return { start: "06:00", end: "15:00" };
//     case "Evening": return { start: "14:00", end: "23:00" };
//     case "Night": return { start: "22:00", end: "07:00" };
//     case "General": return { start: "10:00", end: "19:00" };
//     default: return { start: "10:00", end: "19:00" };
//   }
// };

// /**
//  * 🛠️ Helper: Get Employee Shift
//  */
// const getEmployeeShift = (employeeId, shiftsData, masterShifts) => {
//   if (!shiftsData || !masterShifts) return null;

//   let assignedShift = shiftsData.find(
//     (s) =>
//       s.employeeAssignment &&
//       (s.employeeAssignment.employeeId === employeeId || s.employeeAssignment.employeeId === String(employeeId))
//   );

//   let startTime = "10:00";
//   let endTime = "19:00";
//   let shiftName = "General";
//   let shiftType = "General";

//   if (assignedShift && assignedShift.employeeAssignment) {
//     shiftName = assignedShift.shiftName;
//     shiftType = assignedShift.shiftType;

//     const empAssign = assignedShift.employeeAssignment;

//     if (empAssign.startTime && empAssign.endTime) {
//       startTime = empAssign.startTime;
//       endTime = empAssign.endTime;
//     } else if (empAssign.selectedTimeRange) {
//       const parts = empAssign.selectedTimeRange.split("-").map(p => p.trim());
//       if (parts.length === 2) {
//         startTime = parts[0];
//         endTime = parts[1];
//       }
//     }
//   }

//   let duration = 9;
//   if (startTime && endTime) {
//     const start = new Date(`2000-01-01T${startTime}`);
//     const end = new Date(`2000-01-01T${endTime}`);
//     if (end < start) end.setDate(end.getDate() + 1);

//     const diff = (end - start) / (1000 * 60 * 60);
//     duration = Number(diff.toFixed(2));
//   }

//   return {
//     name: shiftName,
//     type: shiftType,
//     startTime: startTime,
//     endTime: endTime,
//     duration: duration
//   };
// };

// /**
//  * 🛠️ Helper: Calculate Day Type Based on Shift Duration
//  */
// const calculateShiftDayType = (hours, shiftDuration) => {
//   const h = parseFloat(hours) || 0;

//   // 🟢 SHORT SHIFTS (3 - 6 Hours)
//   if (shiftDuration >= 3 && shiftDuration <= 6) {
//     if (h < 2.25) return "full_leave";
//     if (h >= 2.25 && h <= 3.49) return "half";
//     return "full";
//   }
//   // 🟣 STANDARD SHIFTS (7 - 12 Hours)
//   else {
//     if (h < 4.5) return "full_leave";
//     if (h >= 4.5 && h <= 8.79) return "half";
//     return "full";
//   }
// };

// /**
//  * 🛠️ Helpers: Calculate Overtime (Based on Shift End Time)
//  */
// const calculateShiftOT = (checkOutTime, shiftEndTimeStr, checkInTime) => {
//   if (!checkOutTime || !shiftEndTimeStr) return 0;

//   const checkOut = new Date(checkOutTime);
//   const checkIn = new Date(checkInTime);

//   const [endH, endM] = shiftEndTimeStr.split(":").map(Number);

//   let shiftEnd = new Date(checkIn);
//   shiftEnd.setHours(endH, endM, 0, 0);

//   if (checkIn.getHours() > 12 && endH < 12) {
//     shiftEnd.setDate(shiftEnd.getDate() + 1);
//   }

//   const diffMs = checkOut - shiftEnd;
//   if (diffMs > 0) {
//     return Number((diffMs / (1000 * 60 * 60)).toFixed(2));
//   }

//   return 0;
// };

// /**
//  * 📌 Calculate Summary from Raw Data (DYNAMIC VERSION - SHIFT BASED)
//  */
// exports.calculateSummary = async (req, res) => {
//   try {
//     const { fromDate, toDate, month } = req.body;

//     let query = {};
//     let processedMonth = month;

//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59.999Z")
//       };
//       if (!month) {
//         const d = new Date(fromDate);
//         processedMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
//       }
//     } else if (month) {
//       const [year, m] = month.split("-");
//       const start = new Date(year, m - 1, 1);
//       const end = new Date(year, m, 0, 23, 59, 59, 999);

//       const today = new Date();
//       if (parseInt(year) === today.getFullYear() && parseInt(m) === (today.getMonth() + 1)) {
//         end.setHours(23, 59, 59, 999);
//       }
//       query.checkInTime = { $gte: start, $lte: end };
//     } else {
//       const today = new Date();
//       const start = new Date(today.getFullYear(), today.getMonth(), 1);
//       const end = new Date(today);
//       end.setHours(23, 59, 59, 999);
//       query.checkInTime = { $gte: start, $lte: end };
//       processedMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
//     }

//     const attendanceRecords = await Attendance.find(query).sort({ checkInTime: -1 });
//     const employees = await Employee.find({});
//     const allShifts = await Shift.find({});
//     const masterShifts = allShifts.filter(s => s.isMasterShift);

//     const summaryMap = {};
//     const processedDates = {};

//     attendanceRecords.forEach((rec) => {
//       if (!rec.employeeId || !rec.checkInTime) return;
//       const employeeId = rec.employeeId;
//       const checkInDate = new Date(rec.checkInTime);
//       const dateKey = checkInDate.toISOString().split("T")[0];

//       const recordMonth = `${checkInDate.getFullYear()}-${String(checkInDate.getMonth() + 1).padStart(2, "0")}`;
//       if (processedMonth && recordMonth !== processedMonth) return;

//       if (checkInDate > new Date()) return;

//       if (!summaryMap[employeeId]) {
//         const emp = employees.find(e => e.employeeId === employeeId) || {};
//         const shiftInfo = getEmployeeShift(employeeId, allShifts, masterShifts);

//         summaryMap[employeeId] = {
//           employeeId,
//           name: emp.name || `Employee ${employeeId}`,
//           month: processedMonth,
//           presentDays: 0,
//           lateDays: 0,
//           onsiteDays: 0,
//           halfDayWorking: 0,
//           fullDayNotWorking: 0,
//           totalWorkingDays: 0,
//           overTimeHours: 0,
//           onsiteYesDays: 0,
//           onsiteNoDays: 0,
//           shiftName: shiftInfo.name,
//           shiftDuration: shiftInfo.duration,
//           shiftStartTime: shiftInfo.startTime,
//           shiftEndTime: shiftInfo.endTime,
//           salaryPerMonth: emp.salaryPerMonth || 0,
//           calculatedSalary: 0,
//           workingDays: 0,
//           reasonCount: { onsite: 0, fieldWork: 0, workFromHome: 0 }
//         };
//         processedDates[employeeId] = new Set();
//       }

//       if (processedDates[employeeId].has(dateKey)) return;
//       processedDates[employeeId].add(dateKey);

//       const empSum = summaryMap[employeeId];

//       let hours = 0;
//       if (rec.totalHours !== undefined) {
//         hours = parseFloat(rec.totalHours);
//       } else if (rec.checkOutTime) {
//         hours = (new Date(rec.checkOutTime) - new Date(rec.checkInTime)) / (1000 * 60 * 60);
//       }

//       // ✅ SHIFT BASED DAY TYPE CALCULATION
//       const type = calculateShiftDayType(hours, empSum.shiftDuration);

//       if (type === "full") {
//         empSum.presentDays += 1;
//         empSum.totalWorkingDays += 1;
//       } else if (type === "half") {
//         empSum.halfDayWorking += 1;
//         empSum.totalWorkingDays += 0.5;
//       } else {
//         empSum.fullDayNotWorking += 1;
//       }

//       // ✅ SHIFT BASED OVERTIME CALCULATION
//       if (empSum.shiftEndTime && rec.checkOutTime) {
//         const ot = calculateShiftOT(rec.checkOutTime, empSum.shiftEndTime, rec.checkInTime);
//         empSum.overTimeHours += ot;
//       }

//       // ✅ SHIFT BASED LATE CHECK CALCULATION
//       if (empSum.shiftStartTime) {
//         const [startH, startM] = empSum.shiftStartTime.split(":").map(Number);
//         const checkInH = checkInDate.getHours();
//         const checkInM = checkInDate.getMinutes();

//         if (checkInH > startH || (checkInH === startH && checkInM > startM)) {
//           empSum.lateDays += 1;
//         }
//       } else {
//         const h = checkInDate.getHours();
//         const m = checkInDate.getMinutes();
//         if (h > 10 || (h === 10 && m > 0)) {
//           empSum.lateDays += 1;
//         }
//       }

//       if (rec.onsite) {
//         empSum.onsiteDays += 1;
//         empSum.onsiteYesDays += 1;
//         empSum.reasonCount.onsite += 1;

//         if (type === "full_leave") {
//           empSum.totalWorkingDays += 1;
//         } else if (type === "half") {
//           empSum.totalWorkingDays += 0.5;
//         }
//       } else {
//         empSum.onsiteNoDays += 1;

//         if (rec.reason === "Work From Home") {
//           empSum.reasonCount.workFromHome += 1;
//         } else if (rec.reason === "Field Work") {
//           empSum.reasonCount.fieldWork += 1;
//         }
//       }
//     });

//     const summaryArray = Object.values(summaryMap);

//     if (summaryArray.length > 0 && processedMonth) {
//       await AttendanceSummary.deleteMany({ month: processedMonth });

//       const summariesToSave = summaryArray.map(s => ({
//         ...s,
//         month: processedMonth,
//         calculatedAt: new Date(),
//         createdAt: new Date()
//       }));

//       await AttendanceSummary.insertMany(summariesToSave);
//     }

//     res.json({
//       success: true,
//       summary: summaryArray,
//       month: processedMonth
//     });

//   } catch (err) {
//     console.error("❌ Error in calculating summary:", err);
//     res.status(500).json({ success: false, message: err.message });
//   }
// };

// /**
//  * 📌 Get All Attendance Records with Filters
//  */
// exports.getAllAttendance = async (req, res) => {
//   try {
//     const { fromDate, toDate, month, employeeId } = req.query;

//     let query = {};

//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + 'T23:59:59.999Z')
//       };
//     }

//     if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     if (employeeId) {
//       query.employeeId = employeeId;
//     }

//     const records = await Attendance.find(query)
//       .sort({ checkInTime: -1 })
//       .lean();

//     res.json({
//       success: true,
//       records: records,
//       count: records.length
//     });

//   } catch (error) {
//     console.error('❌ Error fetching attendance:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching attendance records',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Update Attendance Record
//  */
// exports.updateAttendance = async (req, res) => {
//   try {
//     const { attendanceId, hours, region, reason, employeeId, date, checkInTime, checkOutTime, comment } = req.body;

//     console.log('📝 Update request received:', { 
//       attendanceId, 
//       hours, 
//       region, 
//       reason, 
//       employeeId, 
//       date, 
//       checkInTime, 
//       checkOutTime,
//       comment
//     });

//     let updatedRecord;
//     let targetDate;

//     if (attendanceId) {
//       const updateData = {};
//       if (hours !== undefined) updateData.totalHours = parseFloat(hours);
//       if (region !== undefined) updateData.region = region;
//       if (reason !== undefined) updateData.reason = reason;
//       if (comment !== undefined) updateData.comment = comment;

//       if (checkInTime) updateData.checkInTime = new Date(checkInTime);
//       if (checkOutTime) updateData.checkOutTime = new Date(checkOutTime);

//       if (checkInTime && checkOutTime) {
//         const start = new Date(checkInTime);
//         const end = new Date(checkOutTime);
//         const diffMs = end - start;
//         const diffHours = diffMs / (1000 * 60 * 60);
//         updateData.totalHours = parseFloat(diffHours.toFixed(2));
//         updateData.status = "checked-out";
//       }

//       if (updateData.totalHours !== undefined) {
//         const record = await Attendance.findById(attendanceId);
//         if (record) {
//           const allShifts = await Shift.find({});
//           const masterShifts = allShifts.filter(s => s.isMasterShift);
//           const shiftInfo = getEmployeeShift(record.employeeId, allShifts, masterShifts);
//           updateData.dayType = calculateShiftDayType(updateData.totalHours, shiftInfo.duration);
//         }
//       }

//       updatedRecord = await Attendance.findByIdAndUpdate(
//         attendanceId,
//         updateData,
//         { new: true, runValidators: true }
//       );

//       if (!updatedRecord) {
//         return res.status(404).json({
//           success: false,
//           message: 'Attendance record not found'
//         });
//       }

//       targetDate = updatedRecord.checkInTime;
//     }
//     else if (employeeId && date && checkInTime) {
//       if (!checkInTime) {
//         return res.status(400).json({ success: false, message: "Check-in time is required for new record" });
//       }

//       const newCheckIn = new Date(checkInTime);
//       const newCheckOut = checkOutTime ? new Date(checkOutTime) : null;
//       let totalHours = 0;

//       if (newCheckOut) {
//         const diffMs = newCheckOut - newCheckIn;
//         totalHours = parseFloat((diffMs / (1000 * 60 * 60)).toFixed(2));
//       } else if (hours) {
//         totalHours = parseFloat(hours);
//       }

//       const allShifts = await Shift.find({});
//       const masterShifts = allShifts.filter(s => s.isMasterShift);
//       const shiftInfo = getEmployeeShift(employeeId, allShifts, masterShifts);

//       updatedRecord = await Attendance.create({
//         employeeId,
//         checkInTime: newCheckIn,
//         checkOutTime: newCheckOut,
//         totalHours: totalHours,
//         reason: reason || "Onsite",
//         comment: comment || "Admin created",
//         status: newCheckOut ? "checked-out" : "checked-in",
//         onsite: reason === "Onsite",
//         dayType: calculateShiftDayType(totalHours, shiftInfo.duration)
//       });

//       targetDate = newCheckIn;
//     } else {
//       return res.status(400).json({
//         success: false,
//         message: 'Attendance ID OR (Employee ID + Date + Check-In) is required'
//       });
//     }

//     const d = new Date(targetDate);
//     const monthForSummary = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

//     await AttendanceSummary.deleteMany({ month: monthForSummary });
//     await exports.calculateSummary(
//       { body: { month: monthForSummary } },
//       { json: () => { } }
//     );

//     res.json({
//       success: true,
//       message: 'Attendance record updated successfully',
//       record: updatedRecord
//     });

//   } catch (error) {
//     console.error('❌ Error updating attendance:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error updating attendance record',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Save Attendance Summary
//  */
// exports.saveSummary = async (req, res) => {
//   try {
//     const { summaries, fromDate, toDate, month } = req.body;

//     if (!summaries || !Array.isArray(summaries)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid summary data"
//       });
//     }

//     let deleteQuery = {};
//     if (month) {
//       deleteQuery.month = month;
//     } else if (fromDate && toDate) {
//       deleteQuery.fromDate = fromDate;
//       deleteQuery.toDate = toDate;
//     }

//     if (Object.keys(deleteQuery).length > 0) {
//       await AttendanceSummary.deleteMany(deleteQuery);
//     }

//     const insertData = summaries.map((summary) => ({
//       employeeId: summary.employeeId,
//       name: summary.name,
//       month: summary.month,
//       presentDays: summary.presentDays || 0,
//       lateDays: summary.lateDays || 0,
//       onsiteDays: summary.onsiteDays || 0,
//       halfDayWorking: summary.halfDayWorking || summary.halfDayLeaves || 0,
//       fullDayNotWorking: summary.fullDayNotWorking || summary.fullDayLeaves || 0,
//       totalWorkingDays: summary.totalWorkingDays || 0,
//       fromDate: fromDate || null,
//       toDate: toDate || null,
//       calculatedSalary: summary.calculatedSalary || 0,
//       workingDays: summary.workingDays || 0,
//       overTimeHours: summary.overTimeHours || 0,
//       onsiteYesDays: summary.onsiteYesDays || 0,
//       onsiteNoDays: summary.onsiteNoDays || 0,
//       reasonCount: summary.reasonCount || {
//         onsite: 0,
//         fieldWork: 0,
//         workFromHome: 0
//       },
//       extraWork: summary.extraWork || {
//         extraDays: 0,
//         extraHours: 0,
//         bonus: 0,
//         deductions: 0,
//         reason: ""
//       },
//       createdAt: new Date()
//     }));

//     const result = await AttendanceSummary.insertMany(insertData);

//     res.json({
//       success: true,
//       message: "Summary saved successfully",
//       count: result.length,
//       data: result
//     });

//   } catch (err) {
//     console.error('❌ Error saving summary:', err);
//     res.status(500).json({
//       success: false,
//       message: err.message
//     });
//   }
// };

// /**
//  * 📌 Get Saved Summary
//  */
// exports.getSummary = async (req, res) => {
//   try {
//     const { month, fromDate, toDate, employeeId } = req.query;

//     let filter = {};

//     if (fromDate && toDate) {
//       filter.createdAt = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59.999Z")
//       };
//     }

//     if (month) {
//       filter.month = month;
//     }

//     if (employeeId) {
//       filter.employeeId = employeeId;
//     }

//     let data = await AttendanceSummary.find(filter).sort({ createdAt: -1 });

//     res.json({
//       success: true,
//       count: data.length,
//       summary: data,
//       note: "Data from DB (Manual edits respected)"
//     });
//   } catch (err) {
//     console.error('❌ Error fetching summary:', err);
//     res.status(500).json({
//       success: false,
//       message: err.message
//     });
//   }
// };

// /**
//  * 📌 Get Employee Details for Specific Employee
//  */
// exports.getEmployeeDetails = async (req, res) => {
//   try {
//     const { employeeId, fromDate, toDate, month } = req.query;

//     if (!employeeId) {
//       return res.status(400).json({
//         success: false,
//         message: 'Employee ID is required'
//       });
//     }

//     let query = { employeeId };

//     if (fromDate && toDate) {
//       query.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + 'T23:59:59.999Z')
//       };
//     }

//     if (month) {
//       const [year, monthNum] = month.split('-');
//       const startDate = new Date(year, monthNum - 1, 1);
//       const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

//       query.checkInTime = {
//         $gte: startDate,
//         $lte: endDate
//       };
//     }

//     const details = await Attendance.find(query)
//       .sort({ checkInTime: 1 })
//       .lean();

//     const employee = await Employee.findOne({ employeeId });

//     res.json({
//       success: true,
//       employee: employee || { employeeId, name: 'Unknown' },
//       details: details,
//       count: details.length
//     });

//   } catch (error) {
//     console.error('❌ Error fetching employee details:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching employee details',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Fix Wrong Summary Data
//  */
// exports.fixSummaryData = async (req, res) => {
//   try {
//     const { month } = req.body;

//     if (!month) {
//       return res.status(400).json({
//         success: false,
//         message: "Month is required (e.g., 2025-12)"
//       });
//     }

//     const today = new Date();
//     const currentYear = today.getFullYear();
//     const currentMonth = today.getMonth() + 1;
//     const currentDay = today.getDate();

//     const [year, monthNum] = month.split('-').map(Number);

//     let updateCount = 0;

//     if (year === currentYear && monthNum === currentMonth) {
//       const summaries = await AttendanceSummary.find({ month });

//       for (const summary of summaries) {
//         const correctedPresent = Math.min(summary.presentDays, currentDay);
//         const correctedLate = Math.min(summary.lateDays, currentDay);
//         const correctedOnsite = Math.min(summary.onsiteDays, currentDay);
//         const correctedHalf = Math.min(summary.halfDayWorking, currentDay);
//         const correctedFullLeave = Math.min(summary.fullDayNotWorking, currentDay);
//         const correctedTotal = correctedPresent + (correctedHalf * 0.5);

//         if (summary.presentDays !== correctedPresent ||
//           summary.lateDays !== correctedLate ||
//           summary.totalWorkingDays !== correctedTotal) {

//           await AttendanceSummary.findByIdAndUpdate(
//             summary._id,
//             {
//               presentDays: correctedPresent,
//               lateDays: correctedLate,
//               onsiteDays: correctedOnsite,
//               halfDayWorking: correctedHalf,
//               fullDayNotWorking: correctedFullLeave,
//               totalWorkingDays: correctedTotal
//             }
//           );

//           updateCount++;
//         }
//       }
//     }

//     res.json({
//       success: true,
//       message: `Fixed ${updateCount} summary records for ${month}`,
//       fixedCount: updateCount
//     });

//   } catch (error) {
//     console.error('❌ Error fixing summary:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fixing summary data',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Get Salaries - WITH SUBIR FIX (15 working days only)
//  */
// exports.getSalaries = async (req, res) => {
//   try {
//     let { month } = req.query;

//     if (!month || month.trim() === "") {
//       const today = new Date();
//       month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
//     }

//     month = month.trim();

//     const [year, monthNum] = month.split("-").map(Number);

//     if (isNaN(year) || isNaN(monthNum)) {
//       return res.status(400).json({ success: false, message: "Invalid month" });
//     }

//     const start = new Date(year, monthNum - 1, 1);
//     const end = new Date(year, monthNum, 0, 23, 59, 59, 999);
//     const daysInMonth = new Date(year, monthNum, 0).getDate();

//     const employees = await Employee.find({});
//     const attendanceSummaries = await AttendanceSummary.find({ month });

//     const allApprovedLeaves = await Leave.find({
//       status: "approved",
//       $or: [
//         { startDate: { $regex: `^${month}` } },
//         { endDate: { $regex: `^${month}` } }
//       ]
//     });

//     const attendanceMap = {};
//     attendanceSummaries.forEach(a => {
//       attendanceMap[a.employeeId] = a;
//     });

//     const sundaysInMonth = calculateWeekOffsForDay(year, monthNum, 0);

//     const salaryMap = {};

//     employees.forEach(emp => {
//       let weekOffDay = emp.weekOffDay || "Sunday";
//       const dayMap = {
//         Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3,
//         Thursday: 4, Friday: 5, Saturday: 6
//       };
//       const weekOffDayNum = dayMap[weekOffDay] ?? 0;

//       let weekOffs = 0;
//       let weekOffSource = "default";

//       if (emp.weekOffType === '0+2') {
//         weekOffs = 2;
//         weekOffSource = "0+2_fixed";
//       }
//       else if (emp.weekOffType === '0+4') {
//         weekOffs = 4;
//         weekOffSource = "0+4_fixed";
//       }
//       else if (emp.weekOffType === 'manual') {
//         weekOffs = emp.weekOffPerMonth || 4;
//         weekOffSource = "manual";
//       }
//       else if (emp.weekOffPerMonth === 4 && weekOffDay === "Sunday") {
//         weekOffs = sundaysInMonth === 5 ? 5 : 4;
//         weekOffSource = "0+4_sunday_auto";
//       }
//       else if (emp.weekOffPerMonth === 2) {
//         weekOffs = 2;
//         weekOffSource = "0+2_fixed_no_increment";
//       }
//       else if (typeof emp.weekOffPerMonth === "number") {
//         weekOffs = emp.weekOffPerMonth;
//         weekOffSource = "fixed_from_db";
//       }
//       else {
//         weekOffs = calculateWeekOffsForDay(year, monthNum, weekOffDayNum);
//         weekOffSource = "dynamic";
//       }

//       const empAttendance = attendanceMap[emp.employeeId];
//       const presentDays = empAttendance?.presentDays || 0;
//       const halfDays = empAttendance?.halfDayWorking || 0;
//       let effectiveWorkingDays = presentDays + (halfDays * 0.5);

//       // ✅ SUBIR FIX: Maximum 15 working days per month
//       if (emp.employeeId === 'EMP020' && effectiveWorkingDays > 15) {
//         console.log(`⚠️ Subir working days capped: ${effectiveWorkingDays} → 15`);
//         effectiveWorkingDays = 15;
//       }

//       const salaryPerMonth = emp.salaryPerMonth || 0;
//       const dailyRate = salaryPerMonth / daysInMonth;

//       const empLeaves = allApprovedLeaves.filter(l => l.employeeId === emp.employeeId);

//       let paidLeaveDays = 0;
//       empLeaves.forEach(leave => {
//         const leaveStart = new Date(leave.startDate);
//         const leaveEnd = new Date(leave.endDate);

//         const overlapStart = new Date(Math.max(leaveStart, start));
//         const overlapEnd = new Date(Math.min(leaveEnd, end));

//         if (overlapStart <= overlapEnd) {
//           const diffTime = Math.abs(overlapEnd - overlapStart);
//           const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

//           if (["CL", "EL", "COFF", "Casual Leave", "Earned Leave", "Comp Off"].includes(leave.leaveType)) {
//             paidLeaveDays += diffDays;
//           }
//         }
//       });

//       const paidDays = effectiveWorkingDays + weekOffs + paidLeaveDays;

//       const storedExtraWork = empAttendance?.extraWork || {
//         extraDays: 0,
//         extraHours: 0,
//         bonus: 0,
//         deductions: 0,
//         reason: ""
//       };

//       let calculatedSalary = Math.round(paidDays * dailyRate);

//       if (storedExtraWork) {
//         const extraDaysAmount = (storedExtraWork.extraDays || 0) * dailyRate;
//         const bonus = storedExtraWork.bonus || 0;
//         const deductions = storedExtraWork.deductions || 0;

//         calculatedSalary = Math.round(calculatedSalary + extraDaysAmount + bonus - deductions);
//       }

//       if (empAttendance?.calculatedSalary) {
//         calculatedSalary = empAttendance.calculatedSalary;
//       }

//       salaryMap[emp.employeeId] = {
//         employeeId: emp.employeeId,
//         name: emp.name,
//         month,
//         presentDays,
//         extraWork: storedExtraWork,
//         halfDayWorking: halfDays,
//         totalWorkingDays: effectiveWorkingDays,
//         weekOffs,
//         weekOffDay,
//         weekOffType: emp.weekOffType || (emp.weekOffPerMonth === 2 ? '0+2' : '0+4'),
//         weekOffSource,
//         salaryPerMonth,
//         salaryPerDay: Number(dailyRate.toFixed(2)),
//         paidDays,
//         calculatedSalary,
//         calculatedSalaryDisplay: `₹${calculatedSalary}`,
//         monthDays: daysInMonth,
//         // ✅ Subir specific note
//         note: emp.employeeId === 'SUB001' ? 'Capped at 15 working days (3 days/week)' : undefined
//       };
//     });

//     res.json({
//       success: true,
//       month,
//       salaries: Object.values(salaryMap),
//       count: Object.values(salaryMap).length,
//       monthDays: daysInMonth,
//       note: "0+2: 2 days | 0+4: 4 days | Manual: user defined | Subir: 15 days max"
//     });

//   } catch (error) {
//     console.error("❌ Error in getSalaries:", error);
//     res.status(500).json({ success: false, error: error.message });
//   }
// };

// /**
//  * 📌 Update Employee WeekOff Configuration
//  */
// exports.updateWeekOffConfig = async (req, res) => {
//   try {
//     const { employeeId, weekOffDay, weekOffPerMonth, weekOffType } = req.body;

//     if (!employeeId || !weekOffDay) {
//       return res.status(400).json({
//         success: false,
//         message: "Employee ID and WeekOff Day are required"
//       });
//     }

//     const dayMap = {
//       'Sunday': 0,
//       'Monday': 1,
//       'Tuesday': 2,
//       'Wednesday': 3,
//       'Thursday': 4,
//       'Friday': 5,
//       'Saturday': 6
//     };

//     if (!dayMap.hasOwnProperty(weekOffDay)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid weekoff day. Use: Sunday, Monday, Tuesday, Wednesday, Thursday, Friday, Saturday"
//       });
//     }

//     const updateData = {
//       weekOffDay
//     };

//     if (weekOffType === '0+2') {
//       updateData.weekOffPerMonth = 2;
//       updateData.weekOffType = '0+2';
//     }
//     else if (weekOffType === '0+4') {
//       updateData.weekOffPerMonth = 4;
//       updateData.weekOffType = '0+4';
//     }
//     else if (weekOffType === 'manual') {
//       if (typeof weekOffPerMonth === "number" && weekOffPerMonth > 0) {
//         updateData.weekOffPerMonth = weekOffPerMonth;
//         updateData.weekOffType = 'manual';
//       } else {
//         updateData.weekOffPerMonth = 4;
//         updateData.weekOffType = '0+4';
//       }
//     }
//     else if (typeof weekOffPerMonth === "number" && weekOffPerMonth > 0) {
//       updateData.weekOffPerMonth = weekOffPerMonth;
//       updateData.weekOffType = weekOffPerMonth === 2 ? '0+2' : '0+4';
//     }
//     else {
//       updateData.weekOffPerMonth = 4;
//       updateData.weekOffType = '0+4';
//     }

//     EMPLOYEE_WEEKOFF_MAP[employeeId] = {
//       weekOffDay: weekOffDay,
//       dayNum: dayMap[weekOffDay],
//       weekOffPerMonth: updateData.weekOffPerMonth,
//       weekOffType: updateData.weekOffType
//     };

//     const updatedEmp = await Employee.findOneAndUpdate(
//       { employeeId },
//       updateData,
//       { new: true }
//     );

//     if (!updatedEmp) {
//       return res.status(404).json({
//         success: false,
//         message: "Employee not found"
//       });
//     }

//     res.json({
//       success: true,
//       message: `WeekOff updated for ${employeeId}`,
//       config: EMPLOYEE_WEEKOFF_MAP[employeeId],
//       updatedEmp: updatedEmp
//     });

//   } catch (error) {
//     console.error('❌ Error updating weekoff config:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error updating weekoff configuration',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Get WeekOff Configurations
//  */
// exports.getWeekOffConfig = async (req, res) => {
//   try {
//     res.json({
//       success: true,
//       config: EMPLOYEE_WEEKOFF_MAP,
//       count: Object.keys(EMPLOYEE_WEEKOFF_MAP).length,
//       note: "Current employee weekoff configuration"
//     });
//   } catch (error) {
//     console.error('❌ Error getting weekoff config:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Error fetching weekoff configuration',
//       error: error.message
//     });
//   }
// };

// /**
//  * 📌 Check Month Data - Diagnostic Function
//  */
// exports.checkMonthData = async (req, res) => {
//   try {
//     const { month1, month2 } = req.query;

//     const summaries1 = await AttendanceSummary.find({ month: month1 });
//     const summaries2 = await AttendanceSummary.find({ month: month2 });

//     const [year1, monthNum1] = month1.split("-").map(Number);
//     const start1 = new Date(year1, monthNum1 - 1, 1);
//     const end1 = new Date(year1, monthNum1, 0, 23, 59, 59, 999);

//     const [year2, monthNum2] = month2.split("-").map(Number);
//     const start2 = new Date(year2, monthNum2 - 1, 1);
//     const end2 = new Date(year2, monthNum2, 0, 23, 59, 59, 999);

//     const leaves1 = await Leave.find({
//       status: 'approved',
//       $or: [
//         { startDate: { $gte: start1, $lte: end1 } },
//         { endDate: { $gte: start1, $lte: end1 } },
//         {
//           $and: [
//             { startDate: { $lte: start1 } },
//             { endDate: { $gte: end1 } }
//           ]
//         }
//       ]
//     });

//     const leaves2 = await Leave.find({
//       status: 'approved',
//       $or: [
//         { startDate: { $gte: start2, $lte: end2 } },
//         { endDate: { $gte: start2, $lte: end2 } },
//         {
//           $and: [
//             { startDate: { $lte: start2 } },
//             { endDate: { $gte: end2 } }
//           ]
//         }
//       ]
//     });

//     const employees = await Employee.find({});
//     const crossMonthEmployees = [];

//     employees.forEach(emp => {
//       const inMonth1 = summaries1.find(s => s.employeeId === emp.employeeId);
//       const inMonth2 = summaries2.find(s => s.employeeId === emp.employeeId);
//       const leavesIn1 = leaves1.filter(l => l.employeeId === emp.employeeId);
//       const leavesIn2 = leaves2.filter(l => l.employeeId === emp.employeeId);

//       if (inMonth1 && inMonth2) {
//         crossMonthEmployees.push({
//           employeeId: emp.employeeId,
//           name: emp.name,
//           [month1]: {
//             presentDays: inMonth1.presentDays,
//             totalWorkingDays: inMonth1.totalWorkingDays,
//             leaves: leavesIn1.length
//           },
//           [month2]: {
//             presentDays: inMonth2.presentDays,
//             totalWorkingDays: inMonth2.totalWorkingDays,
//             leaves: leavesIn2.length
//           }
//         });
//       }
//     });

//     res.json({
//       success: true,
//       months: { month1, month2 },
//       summaries: {
//         [month1]: summaries1.length,
//         [month2]: summaries2.length
//       },
//       leaves: {
//         [month1]: leaves1.length,
//         [month2]: leaves2.length
//       },
//       crossMonthEmployees: crossMonthEmployees.length > 0 ? crossMonthEmployees : "No cross-month data found",
//       note: "This is diagnostic only - no data changed"
//     });

//   } catch (error) {
//     console.error('❌ Check error:', error);
//     res.status(500).json({ success: false, error: error.message });
//   }
// };

// /**
//  * 📌 Update Attendance Record (Dynamic Update)
//  */
// exports.updateAttendanceDynamic = async (req, res) => {
//   try {
//     const { attendanceId, hours, region, reason, comment } = req.body;

//     if (!attendanceId) return res.status(400).json({ success: false, message: "ID required" });

//     const updateData = {};
//     if (hours !== undefined) updateData.totalHours = parseFloat(hours);
//     if (region !== undefined) updateData.region = region;
//     if (reason !== undefined) updateData.reason = reason;
//     if (comment !== undefined) updateData.comment = comment;

//     if (hours !== undefined) {
//       const record = await Attendance.findById(attendanceId);
//       if (record) {
//         const allShifts = await Shift.find({});
//         const masterShifts = allShifts.filter(s => s.isMasterShift);
//         const shiftInfo = getEmployeeShift(record.employeeId, allShifts, masterShifts);

//         updateData.dayType = calculateShiftDayType(parseFloat(hours), shiftInfo.duration);
//       }
//     }

//     const updatedRecord = await Attendance.findByIdAndUpdate(attendanceId, updateData, { new: true });

//     res.json({
//       success: true,
//       message: "Updated successfully",
//       record: updatedRecord
//     });
//   } catch (error) {
//     res.status(500).json({ success: false, message: error.message });
//   }
// };

// /**
//  * 📌 Update Payroll Detail
//  */
// exports.updatePayrollDetails = async (req, res) => {
//   try {
//     const { employeeId, month, calculatedSalary, extraWork, presentDays, workingDays, halfDayWorking, fullDayNotWorking, weekOffDays, holidays } = req.body;

//     if (!employeeId || !month) {
//       return res.status(400).json({
//         success: false,
//         message: "Employee ID and Month are required"
//       });
//     }

//     const summaries = await AttendanceSummary.find({ employeeId, month });
//     let summary;

//     if (summaries.length === 0) {
//       summary = new AttendanceSummary({
//         employeeId,
//         month,
//         presentDays: presentDays || 0,
//         totalWorkingDays: workingDays || 0,
//         calculatedSalary: calculatedSalary || 0
//       });
//     } else if (summaries.length === 1) {
//       summary = summaries[0];
//     } else {
//       summaries.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
//       summary = summaries[0];
//       const idsToDelete = summaries.slice(1).map(s => s._id);
//       await AttendanceSummary.deleteMany({ _id: { $in: idsToDelete } });
//     }

//     if (calculatedSalary !== undefined) summary.calculatedSalary = calculatedSalary;
//     if (extraWork) {
//       summary.extraWork = extraWork;
//     }

//     if (presentDays !== undefined) summary.presentDays = presentDays;
//     if (workingDays !== undefined) summary.workingDays = workingDays;
//     if (workingDays !== undefined) summary.totalWorkingDays = workingDays;
//     if (halfDayWorking !== undefined) summary.halfDayWorking = halfDayWorking;
//     if (fullDayNotWorking !== undefined) summary.fullDayNotWorking = fullDayNotWorking;
//     if (weekOffDays !== undefined) summary.weekOffDays = weekOffDays;
//     if (holidays !== undefined) summary.holidays = holidays;

//     const savedSummary = await summary.save();

//     res.json({
//       success: true,
//       message: "Payroll details updated successfully",
//       summary: savedSummary
//     });

//   } catch (error) {
//     console.error("❌ Error updating payroll:", error);
//     res.status(500).json({
//       success: false,
//       message: "Error updating payroll details",
//       error: error.message
//     });
//   }
// };


const Attendance = require("../models/Attendance");
const AttendanceSummary = require("../models/AttendanceSummary");
const Employee = require("../models/Employee");
const Leave = require("../models/Leave");
const Shift = require("../models/Shift");
const Holiday = require("../models/Holiday");
const AttendanceEditRequest = require('../models/AttendanceEditRequest'); // ✅ YE ADD KARO
const mongoose = require("mongoose");

const formatDateLocal = (date) => {
  if (!date) return '';
  const d = new Date(date);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

// ============================================================================
// 🔥 FIXED: calculateWeekOffData
// RULES:
// 1. Present Days = AS IT IS (week off pe kaam kiya bhi included)
// 2. Earned Week Offs = floor(totalWorkingDays / 5) capped at weekOffPerMonth
//    (5 din kaam = 1 week off)
// 3. Used Week Offs = min(Raw Used, Earned) — UWO kabhi EWO se zyada nahi
// 4. Worked on Week Off = Carry Forward (display only)
// 5. Salary = Present Days + Used WO + Half×0.5 + Holidays + Comp-offs
// ============================================================================


const calculateWeekOffData = (
  employeeId,
  year,
  monthNum,
  dailyAttendance,
  empLeaves,
  weekOffDay,
  shiftHours = 8,
  holidayDaysInMonth = 0,
  weekOffPerMonth = 4,
  isFlexibleWeekOff = false
) => {
  const firstDay = new Date(year, monthNum - 1, 1);
  const lastDay = new Date(year, monthNum, 0);

  // Build attendance map
  const attendanceMap = new Map();
  (dailyAttendance || []).forEach(record => {
    if (record && record.checkInTime) {
      const dateKey = formatDateLocal(record.checkInTime);
      let hours = 0;
      if (record.totalHours) hours = parseFloat(record.totalHours);
      else if (record.workingHours) hours = parseFloat(record.workingHours);
      else if (record.checkOutTime) {
        hours = (new Date(record.checkOutTime) - new Date(record.checkInTime)) / (1000 * 60 * 60);
      }
      const existing = attendanceMap.get(dateKey) || 0;
      attendanceMap.set(dateKey, existing + hours);
    }
  });

  const isLeaveDay = (date) => {
    if (!date || !employeeId) return false;
    const dateStr = formatDateLocal(date);
    return (empLeaves || []).some(leave => {
      if (!leave || !leave.startDate || !leave.endDate) return false;
      const startStr = formatDateLocal(leave.startDate);
      const endStr = formatDateLocal(leave.endDate);
      return dateStr >= startStr && dateStr <= endStr;
    });
  };

  // ============================================================================
  // FLEXIBLE WEEK OFF
  // ============================================================================
  if (isFlexibleWeekOff) {
    let presentDays = 0;
    let halfDays = 0;
    let leavesCount = 0;
    const absentDates = [];
    const presentDates = [];
    const halfDayDates = [];
    const leaveDates = [];

    for (let d = new Date(firstDay); d <= lastDay; d.setDate(d.getDate() + 1)) {
      const dateKey = formatDateLocal(d);

      if (isLeaveDay(d)) {
        leavesCount++;
        leaveDates.push(dateKey);
        continue;
      }

      const hoursWorked = attendanceMap.get(dateKey);

      if (hoursWorked !== undefined && hoursWorked > 0) {
        if (hoursWorked >= shiftHours * 0.8) {
          presentDays++;
          presentDates.push(dateKey);
        } else if (hoursWorked >= shiftHours * 0.4) {
          halfDays += 0.5;
          halfDayDates.push(dateKey);
        } else {
          absentDates.push(dateKey);
        }
      } else {
        absentDates.push(dateKey);
      }
    }

    const absentCount = absentDates.length;
    const weekOffsCount = Math.min(absentCount, weekOffPerMonth);
    const extraAbsentCount = Math.max(0, absentCount - weekOffPerMonth);

    const weekOffDates = absentDates.slice(0, weekOffsCount);
    const extraAbsentDates = absentDates.slice(weekOffsCount);

    const totalWorkingDays = presentDays + (halfDays * 0.5);

    return {
      weeklyBreakdown: [],
      earnedWeekOffs: weekOffsCount,
      usedWeekOffs: weekOffsCount,
      unearnedAbsentDays: extraAbsentCount,
      workedOnWeekOff: 0,
      carryForwardWeekOffs: 0,
      totalWeekOffDays: weekOffsCount,
      totalWorkingDaysInMonth: totalWorkingDays,
      extraEarnedWeekOffs: extraAbsentCount,
      maxAllowedWeekOffs: weekOffPerMonth,
      presentDays,
      halfDays,
      absentDays: extraAbsentCount,
      totalAbsentDays: absentCount,
      weekOffsTaken: weekOffsCount,
      leavesCount,
      isFlexible: true,
      weekOffDates,
      usedWeekOffDates: weekOffDates,
      workedOnWeekOffDates: [],
      extraAbsentDates,
      presentDates,
      halfDayDates,
      leaveDates
    };
  }

  // ============================================================================
  // FIXED WEEK OFF
  // ============================================================================
  const weekOffDayNum = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].indexOf(weekOffDay);
  const safeWeekOffDayNum = weekOffDayNum >= 0 ? weekOffDayNum : 0;

  // Step 1: Find all week off days in month
  const allWeekOffDates = [];
  for (let d = new Date(firstDay); d <= lastDay; d.setDate(d.getDate() + 1)) {
    if (d.getDay() === safeWeekOffDayNum) {
      allWeekOffDates.push(formatDateLocal(d));
    }
  }

  const totalWeekOffDaysInMonth = allWeekOffDates.length;
  const weekOffSet = new Set(allWeekOffDates);

  // Step 2: For each week off day, check WORKED or USED (absent)
  const usedWeekOffDates = [];
  const workedOnWeekOffDates = [];

  allWeekOffDates.forEach(dateKey => {
    const hoursWorked = attendanceMap.get(dateKey);
    const isLeave = isLeaveDay(new Date(dateKey + 'T00:00:00'));

    if (isLeave) {
      usedWeekOffDates.push(dateKey);
    } else if (hoursWorked !== undefined && hoursWorked > 0) {
      workedOnWeekOffDates.push(dateKey);
    } else {
      usedWeekOffDates.push(dateKey);
    }
  });

  // ============================================================================
  // Step 3: PRESENT DAYS - AS IT IS (week off pe kaam kiya bhi included)
  // Loop ALL days - no skip
  // ============================================================================
  let presentDays = 0;
  let halfDays = 0;
  let leavesCount = 0;
  let totalWorkingDays = 0;
  const presentDates = [];
  const halfDayDates = [];
  const leaveDates = [];
  const absentDates = [];

  for (let d = new Date(firstDay); d <= lastDay; d.setDate(d.getDate() + 1)) {
    const dateKey = formatDateLocal(d);

    if (isLeaveDay(d)) {
      leavesCount++;
      leaveDates.push(dateKey);
      continue;
    }

    const hoursWorked = attendanceMap.get(dateKey);

    if (hoursWorked !== undefined && hoursWorked > 0) {
      // Employee worked (week off pe ya normal day pe)
      if (hoursWorked >= shiftHours * 0.8) {
        presentDays++;
        presentDates.push(dateKey);
        totalWorkingDays += 1;
      } else if (hoursWorked >= shiftHours * 0.4) {
        halfDays += 0.5;
        halfDayDates.push(dateKey);
        totalWorkingDays += 0.5;
      } else {
        absentDates.push(dateKey);
      }
    } else {
      // No attendance
      // Agar week off day hai → used (already counted above)
      // Agar normal day hai → absent
      if (!weekOffSet.has(dateKey)) {
        absentDates.push(dateKey);
      }
    }
  }

  // ============================================================================
  // Step 4: Calculate Earned Week Offs
  // ✅ RULE: 5 days working = 1 week off earned
  // ✅ Cap at weekOffPerMonth (assigned week offs)
  // ============================================================================
  // ✅ FIX: Week-off cap ab month ki actual week-off dates ke hisaab se
  const weekOffCap = totalWeekOffDaysInMonth > 0
    ? totalWeekOffDaysInMonth
    : (weekOffPerMonth || 4);

  // ✅ FIX: Week-off divisor month ki Sunday count ke hisaab se
  //    - 4 Sunday wale month: floor(totalWorkingDays / 5) capped at 4
  //    - 5 Sunday wale month: floor(totalWorkingDays / 4) capped at 5
  const weekOffDivisor = weekOffCap === 5 ? 4 : 5;
  let earnedWeekOffs = Math.floor(totalWorkingDays / weekOffDivisor);
  earnedWeekOffs = Math.min(earnedWeekOffs, weekOffCap);

  // ============================================================================
  // Step 5: Counts with UWO capped at EWO
  // ✅ IMPORTANT: UWO (Used) kabhi EWO (Earned) se zyada nahi ho sakta
  // Agar employee ne 1 WO earn kiya toh max 1 hi use kar sakta hai
  // ============================================================================
  const workedOnWeekOff = workedOnWeekOffDates.length;
  const carryForwardWeekOffs = workedOnWeekOff;

  // Total week off days me se jitne absent rahe (raw)
  const rawUsedWeekOffs = usedWeekOffDates.length;

  // ✅ Cap UWO at EWO
  const usedWeekOffs = Math.min(rawUsedWeekOffs, earnedWeekOffs);

  // Baki days (jo use nahi kar sakte kyunki earn nahi kiya) = Extra Absent (LOP)
  const unearnedAbsentDays = Math.max(0, rawUsedWeekOffs - earnedWeekOffs);

  // Step 6: Weekly breakdown
  const weeklyBreakdown = [];
  let currentWeekStart = new Date(firstDay);
  while (currentWeekStart.getDay() !== 1) {
    currentWeekStart.setDate(currentWeekStart.getDate() - 1);
  }

  let weekNumber = 1;
  while (currentWeekStart <= lastDay) {
    const weekEnd = new Date(currentWeekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);

    let weekPresent = 0;
    let weekHalf = 0;
    let weekLeaves = 0;
    let weekOffsUsed = 0;
    let weekOffsWorked = 0;
    let daysInMonthInThisWeek = 0;

    for (let d = new Date(currentWeekStart); d <= weekEnd; d.setDate(d.getDate() + 1)) {
      if (d < firstDay || d > lastDay) continue;
      daysInMonthInThisWeek++;
      const dateKey = formatDateLocal(d);

      if (weekOffSet.has(dateKey)) {
        if (workedOnWeekOffDates.includes(dateKey)) {
          weekOffsWorked++;
        } else {
          weekOffsUsed++;
        }
        continue;
      }

      if (isLeaveDay(d)) {
        weekLeaves++;
        continue;
      }

      const hoursWorked = attendanceMap.get(dateKey);
      if (hoursWorked !== undefined && hoursWorked > 0) {
        if (hoursWorked >= shiftHours * 0.8) {
          weekPresent++;
        } else if (hoursWorked >= shiftHours * 0.4) {
          weekHalf += 0.5;
        }
      }
    }

    weeklyBreakdown.push({
      weekNumber,
      daysInMonth: daysInMonthInThisWeek,
      presentDays: weekPresent,
      halfDays: weekHalf,
      leaves: weekLeaves,
      weekOffsUsed,
      weekOffsWorked,
      effectiveWorkingDays: Math.round((weekPresent + weekHalf + weekLeaves) * 10) / 10
    });

    currentWeekStart.setDate(currentWeekStart.getDate() + 7);
    weekNumber++;
  }

  return {
    weeklyBreakdown,
    earnedWeekOffs,
    usedWeekOffs,
    unearnedAbsentDays,
    workedOnWeekOff,
    carryForwardWeekOffs,
    totalWeekOffDays: totalWeekOffDaysInMonth,
    // maxAllowedWeekOffs: effectiveCap,
    // ✅ AB (sahi):
    maxAllowedWeekOffs: weekOffCap,
    weekOffDates: allWeekOffDates,
    usedWeekOffDates: usedWeekOffDates.sort(),
    workedOnWeekOffDates: workedOnWeekOffDates.sort(),
    presentDates,
    halfDayDates,
    leaveDates,
    absentDates,
    presentDays,
    halfDays,
    leavesCount,
    totalWorkingDaysInMonth: totalWorkingDays,
    isFlexible: false
  };
};


const parseTimeRangePartsGlobal = (timeRange, masterShift = null) => {
  if (masterShift?.isBrakeShift && Array.isArray(masterShift.timeSlots) && masterShift.timeSlots.length >= 2) {
    const firstParts = String(masterShift.timeSlots[0]?.timeRange || "").split(/[-]| to /i).map(p => p.trim());
    const secondParts = String(masterShift.timeSlots[1]?.timeRange || "").split(/[-]| to /i).map(p => p.trim());
    if (firstParts[0] && secondParts[secondParts.length - 1]) {
      return { startTime: firstParts[0], endTime: secondParts[secondParts.length - 1] };
    }
  }
  if (masterShift && Array.isArray(masterShift.timeSlots) && masterShift.timeSlots.length > 0 && masterShift.timeSlots[0]?.timeRange) {
    const parts = String(masterShift.timeSlots[0].timeRange).split(/[-]| to /i).map(p => p.trim());
    if (parts.length >= 2) {
      return { startTime: parts[0], endTime: parts[parts.length - 1] };
    }
  }
  if (timeRange) {
    const parts = String(timeRange).split(/[-]| to /i).map(p => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return { startTime: parts[0], endTime: parts[parts.length - 1] };
    }
  }
  return { startTime: null, endTime: null };
};

const resolveDateKeyISTGlobal = (targetDate = null) => {
  if (typeof targetDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(targetDate.trim())) {
    return targetDate.trim().slice(0, 10);
  }
  if (targetDate instanceof Date && !isNaN(targetDate.getTime())) {
    return targetDate.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  }
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
};


const resolveAssignmentForDateGlobal = (assignment, effectiveDateKey) => {
  const ea = assignment?.employeeAssignment || {};
  const monthKey = String(effectiveDateKey || "").slice(0, 7);
  const rangeSchedules = Array.isArray(ea.rangeSchedules) ? ea.rangeSchedules : [];
  const monthlySchedules = Array.isArray(ea.monthlySchedules) ? ea.monthlySchedules : [];

  const matchedRange = rangeSchedules.find(
    (r) => r?.fromDate && r?.toDate && r.fromDate <= effectiveDateKey && r.toDate >= effectiveDateKey
  ) || null;
  const matchedMonth = !matchedRange
    ? (monthlySchedules.find((m) => m?.month === monthKey) || null)
    : null;

  const hasScopedSchedules = monthlySchedules.length > 0 || rangeSchedules.length > 0;
  const legacyMode = ea.assignmentMode || "standard";
  const legacyMonths = Array.isArray(ea.selectedMonths) ? ea.selectedMonths : [];
  const legacyMatches =
    !hasScopedSchedules &&
    (!["monthly", "weekly"].includes(legacyMode) || legacyMonths.length === 0 || legacyMonths.includes(monthKey));

  if (!matchedRange && !matchedMonth && !legacyMatches) {
    return { active: false, mode: "standard", shiftType: null, timeRange: null, weekwiseShifts: [], fromDate: null, toDate: null };
  }

  if (matchedRange) {
    return {
      active: true,
      mode: "standard",
      shiftType: matchedRange.shiftType || assignment?.shiftType || null,
      timeRange: matchedRange.selectedTimeRange || null,
      weekwiseShifts: [],
      fromDate: matchedRange.fromDate,
      toDate: matchedRange.toDate
    };
  }

  if (matchedMonth) {
    return {
      active: true,
      mode: matchedMonth.assignmentMode || "monthly",
      shiftType: matchedMonth.shiftType || assignment?.shiftType || null,
      timeRange: matchedMonth.selectedTimeRange || null,
      weekwiseShifts: Array.isArray(matchedMonth.weekwiseShifts) ? matchedMonth.weekwiseShifts : [],
      fromDate: null,
      toDate: null
    };
  }

  return {
    active: Boolean(assignment),
    mode: legacyMode,
    shiftType: assignment?.shiftType || ea.shiftType || null,
    timeRange: ea.selectedTimeRange || null,
    weekwiseShifts: Array.isArray(ea.weekwiseShifts) ? ea.weekwiseShifts : [],
    fromDate: ea.fromDate || null,
    toDate: ea.toDate || null
  };
};

const EMPLOYEE_WEEKOFF_MAP = {
  'EMP001': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
  'EMP002': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
  'EMP003': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
  'EMP004': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
  'EMP005': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
  'EMP008': { weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4 },
  'EMP006': { weekOffDay: 'Tuesday', dayNum: 2, weekOffType: '0+2', weekOffPerMonth: 2 },
  'EMP007': { weekOffDay: 'Friday', dayNum: 5, weekOffType: '0+4', weekOffPerMonth: 4 },
  'EMP020': {
    weekOffDay: 'Sunday', dayNum: 0, weekOffType: '0+4', weekOffPerMonth: 4,
    workingDaysPerWeek: 3, maxWorkingDaysPerMonth: 15
  }
};

const calculateWeekOffsForDay = (year, month, targetDay) => {
  const monthIndex = month - 1;
  const daysInMonth = new Date(year, month, 0).getDate();
  let count = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const currentDate = new Date(year, monthIndex, day);
    if (currentDate.getDay() === targetDay) count++;
  }
  return count;
};




const parseHMGlobal = (t) => {
  if (!t) return null;
  const m = String(t).trim().match(/(\d{1,2})[:.](\d{2})\s*(AM|PM|am|pm)?/i);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const mn = parseInt(m[2], 10);
  const ampm = m[3] ? m[3].toUpperCase() : null;
  if (ampm === 'PM' && h < 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  const formatted24 = `${String(h).padStart(2, '0')}:${String(mn).padStart(2, '0')}`;
  return { h, m: mn, formatted24 };
};

const HARDCODED_SHIFT_TIMES_GLOBAL = {
  "A": { start: "07:00", end: "17:00" },
  "B": { start: "10:00", end: "19:00" },
  "C": { start: "11:00", end: "20:00" },
  "D": { start: "09:00", end: "21:00" },
  "E": { start: "07:00", end: "21:30" },
  "F": { start: "06:30", end: "22:00" },
  "G": { start: "16:00", end: "23:00" },
  "H": { start: "17:00", end: "22:00" },
  "I": { start: "18:00", end: "22:00" },
  "J": { start: "10:00", end: "22:00" },
  "K": { start: "10:00", end: "21:30" },
  "L": { start: "01:00", end: "12:00" },
  "M": { start: "08:00", end: "14:00" },
  "N": { start: "18:00", end: "23:00" },
  "O": { start: "17:00", end: "23:00" },
  "P": { start: "06:30", end: "17:00" },
  "S": { start: "06:30", end: "13:00" },
  "BR": { start: "07:00", end: "21:30" },
};



const getDefaultShiftTime = (shiftType) => {
  switch (shiftType) {
    case "Morning": return { start: "06:00", end: "15:00" };
    case "Evening": return { start: "14:00", end: "23:00" };
    case "Night": return { start: "22:00", end: "07:00" };
    case "General": return { start: "10:00", end: "19:00" };
    default: return { start: "10:00", end: "19:00" };
  }
};




const getEmployeeShift = (employeeId, shiftsData = [], masterShifts = [], emp = null, targetDate = null) => {
  let startTime = null;
  let endTime = null;
  let shiftName = "General";
  let shiftType = emp?.shiftType || "General";
  let duration = 9;
  let isBrakeShift = false;

  const cleanEmpId = String(employeeId || "").trim().toUpperCase();
  let assignedShift = Array.isArray(shiftsData) ? shiftsData.find(
    (s) =>
      !s.isMasterShift &&
      s.isActive !== false &&
      s.employeeAssignment?.employeeId &&
      String(s.employeeAssignment.employeeId).trim().toUpperCase() === cleanEmpId
  ) : null;

  if (!assignedShift && Array.isArray(shiftsData)) {
    assignedShift = shiftsData.find(
      (s) =>
        !s.isMasterShift &&
        ((s.employeeAssignment?.employeeId && String(s.employeeAssignment.employeeId).trim().toUpperCase() === cleanEmpId) ||
          (s.employeeId && String(s.employeeId).trim().toUpperCase() === cleanEmpId))
    );
  }

  const masterList = Array.isArray(masterShifts) ? masterShifts : [];
  const findMaster = (type) => {
    if (!type) return null;
    const upper = String(type).trim().toUpperCase();
    return masterList.find((m) => String(m.shiftType || "").trim().toUpperCase() === upper) || null;
  };

  const dateKey = resolveDateKeyISTGlobal(targetDate);
  const monthKey = dateKey.slice(0, 7);
  const dayNum = parseInt(dateKey.slice(8, 10), 10) || 1;
  const weekNum = Math.min(5, Math.ceil(dayNum / 7));

  if (assignedShift) {
    const empAssign = assignedShift.employeeAssignment || {};
    const rangeSchedules = Array.isArray(empAssign.rangeSchedules) ? empAssign.rangeSchedules : [];
    const monthlySchedules = Array.isArray(empAssign.monthlySchedules) ? empAssign.monthlySchedules : [];
    const matchedRange = rangeSchedules.find((r) => r?.fromDate && r?.toDate && r.fromDate <= dateKey && r.toDate >= dateKey) || null;
    const matchedMonth = !matchedRange ? (monthlySchedules.find((m) => m?.month === monthKey) || null) : null;

    shiftName = matchedRange?.shiftName || matchedMonth?.shiftName || assignedShift.shiftName || shiftName;
    shiftType = matchedRange?.shiftType || matchedMonth?.shiftType || assignedShift.shiftType || shiftType;
    isBrakeShift = matchedRange
      ? Boolean(matchedRange.isBrakeShift)
      : matchedMonth
        ? Boolean(matchedMonth.isBrakeShift)
        : Boolean(assignedShift.isBrakeShift || assignedShift.shiftCategory === "Brake");

    const mode = matchedRange
      ? "standard"
      : (matchedMonth?.assignmentMode || empAssign.assignmentMode || "standard");
    const effectiveWeekwise = matchedMonth
      ? (Array.isArray(matchedMonth.weekwiseShifts) ? matchedMonth.weekwiseShifts : [])
      : (matchedRange ? [] : (Array.isArray(empAssign.weekwiseShifts) ? empAssign.weekwiseShifts : []));

    const hasScopedSchedules = monthlySchedules.length > 0 || rangeSchedules.length > 0;
    const legacyMonths = Array.isArray(empAssign.selectedMonths) ? empAssign.selectedMonths : [];
    const legacyCoversMonth =
      !hasScopedSchedules ||
      ((mode === "monthly" || mode === "weekly") && (legacyMonths.length === 0 || legacyMonths.includes(monthKey)));

    const weekShift =
      mode === "weekly" && (matchedMonth || legacyCoversMonth)
        ? effectiveWeekwise.find((w) => Number(w.week) === weekNum && w.shiftType)
        : null;

    if (weekShift) {
      shiftType = String(weekShift.shiftType).trim().toUpperCase();
      shiftName = weekShift.shiftName || shiftName;
      const weekMaster = findMaster(shiftType);
      if (weekMaster) {
        shiftName = weekMaster.shiftName || shiftName;
        isBrakeShift = Boolean(weekMaster.isBrakeShift || weekMaster.shiftCategory === "Brake");
      }
      const parsedWeek = parseTimeRangePartsGlobal(weekShift.timeRange, weekMaster);
      startTime = parsedWeek.startTime;
      endTime = parsedWeek.endTime;
    } else if (matchedRange || matchedMonth) {
      const scoped = matchedRange || matchedMonth;
      const scopedMaster = findMaster(shiftType);
      const parsedScoped = parseTimeRangePartsGlobal(scoped.selectedTimeRange, scopedMaster || assignedShift);
      startTime = parsedScoped.startTime;
      endTime = parsedScoped.endTime;
    } else if (legacyCoversMonth) {
      const baseMaster = findMaster(shiftType);
      if (empAssign.startTime && empAssign.endTime) {
        startTime = empAssign.startTime;
        endTime = empAssign.endTime;
      } else if (empAssign.selectedTimeRange) {
        const parsed = parseTimeRangePartsGlobal(empAssign.selectedTimeRange, baseMaster || assignedShift);
        startTime = parsed.startTime;
        endTime = parsed.endTime;
      } else if (assignedShift.startTime && assignedShift.endTime) {
        startTime = assignedShift.startTime;
        endTime = assignedShift.endTime;
      } else if (baseMaster) {
        const parsed = parseTimeRangePartsGlobal(null, baseMaster);
        startTime = parsed.startTime;
        endTime = parsed.endTime;
        isBrakeShift = Boolean(baseMaster.isBrakeShift || baseMaster.shiftCategory === "Brake");
      }
    }
  }

  // Fallback to emp properties
  if ((!startTime || !endTime) && emp) {
    if (emp.shiftStart && emp.shiftEnd) {
      startTime = emp.shiftStart;
      endTime = emp.shiftEnd;
    }
    if (emp.shiftType && !assignedShift) {
      shiftType = emp.shiftType;
    }
  }

  // Fallback to masterShifts or HARDCODED map
  if ((!startTime || !endTime) && shiftType) {
    const m = findMaster(shiftType);
    if (m) {
      const parsed = parseTimeRangePartsGlobal(null, m);
      startTime = startTime || parsed.startTime;
      endTime = endTime || parsed.endTime;
      isBrakeShift = isBrakeShift || Boolean(m.isBrakeShift || m.shiftCategory === "Brake");
    }
  }
  if ((!startTime || !endTime) && shiftType && HARDCODED_SHIFT_TIMES_GLOBAL[shiftType]) {
    startTime = HARDCODED_SHIFT_TIMES_GLOBAL[shiftType].start;
    endTime = HARDCODED_SHIFT_TIMES_GLOBAL[shiftType].end;
  }

  if (!startTime) startTime = "09:00";
  if (!endTime) endTime = "18:00";

  const st = parseHMGlobal(startTime) || { h: 9, m: 0, formatted24: "09:00" };
  const en = parseHMGlobal(endTime) || { h: 18, m: 0, formatted24: "18:00" };

  let sm = st.h * 60 + st.m;
  let em = en.h * 60 + en.m;
  if (em <= sm) em += 24 * 60;
  duration = Number(((em - sm) / 60).toFixed(2));

  return {
    name: shiftName,
    type: shiftType,
    startTime: st.formatted24,
    endTime: en.formatted24,
    startHour: st.h,
    startMinute: st.m,
    endHour: en.h,
    endMinute: en.m,
    duration: (duration > 0 && duration <= 24) ? duration : 9,
    isBrakeShift,
    weekNum,
    assignmentMode: assignedShift?.employeeAssignment?.assignmentMode || "standard"
  };
};



const calculateShiftDayType = (hours, shiftDuration) => {
  const h = parseFloat(hours) || 0;
  if (h <= 0) return "full_leave";
  const dur = (parseFloat(shiftDuration) > 0 && !isNaN(shiftDuration)) ? parseFloat(shiftDuration) : 9;
  const totalMin = Math.round(h * 60);

  const rules = {
    4: { fullDayMin: 216, halfDayMin: 120 }, // 3h 36m, 2h 00m
    5: { fullDayMin: 270, halfDayMin: 150 }, // 4h 30m, 2h 30m
    6: { fullDayMin: 324, halfDayMin: 180 }, // 5h 24m, 3h 00m
    7: { fullDayMin: 378, halfDayMin: 210 }, // 6h 18m, 3h 30m
    8: { fullDayMin: 432, halfDayMin: 240 }, // 7h 12m, 4h 00m
    9: { fullDayMin: 510, halfDayMin: 270 }, // 8h 30m, 4h 30m
    10: { fullDayMin: 570, halfDayMin: 300 }, // 9h 30m, 5h 00m
    11: { fullDayMin: 594, halfDayMin: 330 }, // 9h 54m, 5h 30m
    11.5: { fullDayMin: 621, halfDayMin: 345 }, // 10h 21m, 5h 45m
    12: { fullDayMin: 648, halfDayMin: 360 }  // 10h 48m, 6h 00m
  };

  const key = Object.keys(rules).find(k => Math.abs(parseFloat(k) - dur) < 0.1);
  const rule = key ? rules[key] : {
    fullDayMin: dur >= 9 ? Math.round((dur - 0.5) * 60) : Math.round(dur * 60 * 0.90),
    halfDayMin: Math.round(dur * 60 * 0.50)
  };

  if (totalMin >= rule.fullDayMin) return "full";
  if (totalMin >= rule.halfDayMin) return "half";
  return "full_leave";
};


const calculateShiftOT = (checkOutTime, shiftEndTimeStr, checkInTime, actualHours, shiftDuration) => {
  if (actualHours && shiftDuration) {
    const ot = Math.max(parseFloat(actualHours) - parseFloat(shiftDuration), 0);
    return Number(ot.toFixed(2));
  }

  if (!checkOutTime || !shiftEndTimeStr) return 0;

  const checkOut = new Date(checkOutTime);
  const checkIn = new Date(checkInTime);
  const [endH, endM] = shiftEndTimeStr.split(":").map(Number);

  let shiftEnd = new Date(checkIn);
  shiftEnd.setHours(endH, endM, 0, 0);

  if (checkIn.getHours() > 12 && endH < 12) {
    shiftEnd.setDate(shiftEnd.getDate() + 1);
  }

  const diffMs = checkOut - shiftEnd;
  if (diffMs > 0) {
    return Number((diffMs / (1000 * 60 * 60)).toFixed(2));
  }

  return 0;
};

// ============================================================================
// 📌 EXPORTS
// ============================================================================

exports.getAllAttendance = async (req, res) => {
  try {
    const { fromDate, toDate, month, employeeId } = req.query;
    let query = {};

    if (fromDate && toDate) {
      query.checkInTime = {
        $gte: new Date(fromDate),
        $lte: new Date(toDate + 'T23:59:59.999Z')
      };
    }

    if (month) {
      const [year, monthNum] = month.split('-');
      const startDate = new Date(year, monthNum - 1, 1);
      const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);
      query.checkInTime = { $gte: startDate, $lte: endDate };
    }

    if (employeeId) query.employeeId = employeeId;

    const records = await Attendance.find(query).sort({ checkInTime: -1 }).lean();

    res.json({ success: true, records, count: records.length });
  } catch (error) {
    console.error('❌ Error fetching attendance:', error);
    res.status(500).json({ success: false, message: 'Error fetching attendance records', error: error.message });
  }
};


const parseHoursToDecimal = (val) => {
  if (val === undefined || val === null || val === "") return 0;
  if (typeof val === "number") return val;
  const s = String(val).trim();
  if (s.includes(":")) {
    const [hStr, mStr] = s.split(":");
    const h = parseInt(hStr, 10) || 0;
    const m = parseInt(mStr, 10) || 0;
    return parseFloat((h + m / 60).toFixed(2));
  }
  return parseFloat(s) || 0;
};



exports.updateAttendance = async (req, res) => {
  try {
    const { attendanceId, hours, region, reason, employeeId, date, checkInTime, checkOutTime, comment } = req.body;

    console.log('📝 Update request received:', { attendanceId, hours, region, reason, employeeId, date, checkInTime, checkOutTime, comment });

    // ✅ SANITIZE: AM/PM strip karke valid ISO banao
    const sanitizeDateTime = (str) => {
      if (!str) return null;
      let s = String(str).trim();

      // "2026-09-01T11:00 AM:00" → "2026-09-01T11:00:00"
      s = s.replace(/T(\d{1,2}):(\d{2})\s*(AM|PM):/i, (m, h, mn, ap) => {
        let hh = parseInt(h);
        const apU = ap.toUpperCase();
        if (apU === 'PM' && hh < 12) hh += 12;
        if (apU === 'AM' && hh === 12) hh = 0;
        return `T${String(hh).padStart(2, '0')}:${mn}:`;
      });

      // "2026-09-01T11:00 AM" → "2026-09-01T11:00"
      s = s.replace(/T(\d{1,2}):(\d{2})\s*(AM|PM)$/i, (m, h, mn, ap) => {
        let hh = parseInt(h);
        const apU = ap.toUpperCase();
        if (apU === 'PM' && hh < 12) hh += 12;
        if (apU === 'AM' && hh === 12) hh = 0;
        return `T${String(hh).padStart(2, '0')}:${mn}`;
      });

      // "2026-09-01T11:00 AM:00:00" type bhi handle
      s = s.replace(/\s*(AM|PM)/gi, '');
      if (!s.includes('Z') && !s.includes('+') && !s.match(/-\d{2}:\d{2}$/)) {
        s = `${s}+05:30`;
      }
      return s;
    };

    const sanitizedCheckIn = sanitizeDateTime(checkInTime);
    const sanitizedCheckOut = sanitizeDateTime(checkOutTime);

    console.log('🔧 Sanitized:', { sanitizedCheckIn, sanitizedCheckOut });

    let updatedRecord;
    let targetDate;
    let backupPayload = null;

    const getISTDateKey = (dt) => {
      if (!dt) return null;
      const d = new Date(dt);
      if (isNaN(d.getTime())) return null;
      return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    };

    // ============================================================
    // CASE 1: Update by attendanceId
    // ============================================================
    if (attendanceId) {
      const existingRecord = await Attendance.findById(attendanceId);
      if (!existingRecord) {
        return res.status(404).json({ success: false, message: 'Attendance record not found' });
      }

      const updateData = {};
      if (hours !== undefined && hours !== null && hours !== "") {
        updateData.totalHours = parseHoursToDecimal(hours);
        updateData.hours = updateData.totalHours;
      }
      if (region !== undefined) updateData.region = region;
      if (reason !== undefined) updateData.reason = reason;
      if (comment !== undefined) updateData.comment = comment;

      if (sanitizedCheckIn) {
        const d = new Date(sanitizedCheckIn);
        if (isNaN(d.getTime())) {
          return res.status(400).json({ success: false, message: `Invalid checkInTime: ${checkInTime}` });
        }
        updateData.checkInTime = d;
      }
      if (sanitizedCheckOut) {
        const d = new Date(sanitizedCheckOut);
        if (isNaN(d.getTime())) {
          return res.status(400).json({ success: false, message: `Invalid checkOutTime: ${checkOutTime}` });
        }
        updateData.checkOutTime = d;
      }

      if (sanitizedCheckIn && sanitizedCheckOut) {
        const start = new Date(sanitizedCheckIn);
        const end = new Date(sanitizedCheckOut);
        let diffMs = end.getTime() - start.getTime();
        if (diffMs < 0) diffMs += 24 * 60 * 60 * 1000;
        const diffHours = parseFloat((diffMs / (1000 * 60 * 60)).toFixed(2));

        updateData.status = "checked-out";
        if (hours === undefined || hours === null || hours === "" || parseFloat(hours) <= 0 || (parseFloat(hours) < diffHours && diffHours >= 3.5)) {
          updateData.totalHours = diffHours;
          updateData.hours = diffHours;
        }
      }

      if (updateData.totalHours !== undefined) {
        const allShifts = await Shift.find({});
        const masterShifts = allShifts.filter(s => s.isMasterShift);
        const recDate = updateData.checkInTime || existingRecord.checkInTime;
        const shiftInfo = getEmployeeShift(existingRecord.employeeId, allShifts, masterShifts, null, recDate ? formatDateLocal(recDate) : null);
        updateData.dayType = calculateShiftDayType(updateData.totalHours, shiftInfo?.duration || 9);
      }

      const dateKeyForBackup = getISTDateKey(existingRecord.checkInTime || updateData.checkInTime) || (date ? String(date).slice(0, 10) : null);
      let dayRecords = [];
      if (dateKeyForBackup && existingRecord.employeeId) {
        const sDay = new Date(`${dateKeyForBackup}T00:00:00.000+05:30`);
        const eDay = new Date(`${dateKeyForBackup}T23:59:59.999+05:30`);
        dayRecords = await Attendance.find({
          employeeId: existingRecord.employeeId,
          checkInTime: { $gte: sDay, $lte: eDay }
        }).lean();
      }
      const prevPunchType =
        dayRecords.length > 1
          ? "multi_punch"
          : (existingRecord.status === "single_punch" || (existingRecord.checkInTime && !existingRecord.checkOutTime))
            ? "single_punch"
            : "regular";
      const prevSnapshot = existingRecord.toObject ? existingRecord.toObject() : { ...existingRecord };

      updatedRecord = await Attendance.findByIdAndUpdate(
        attendanceId,
        updateData,
        { new: true, runValidators: false }
      );

      if (!updatedRecord) {
        return res.status(404).json({ success: false, message: 'Attendance record not found' });
      }

      targetDate = updatedRecord.checkInTime;
      backupPayload = {
        employeeId: updatedRecord.employeeId,
        employeeName: updatedRecord.name || "",
        dateKey: dateKeyForBackup,
        isNewRecord: false,
        punchType: prevPunchType,
        actionType: "single_row_update",
        previousData: prevSnapshot,
        allExistingDayRecords: dayRecords,
        updatedRecord
      };
    }

    // ============================================================
    // CASE 2: Create or Update by employeeId + date + checkInTime
    // ✅ FIX: Sanitized date + duplicate check
    // ============================================================
    else if (employeeId && date && sanitizedCheckIn) {
      const newCheckIn = new Date(sanitizedCheckIn);
      if (isNaN(newCheckIn.getTime())) {
        return res.status(400).json({ success: false, message: `Invalid checkInTime: ${checkInTime} → ${sanitizedCheckIn}` });
      }

      let newCheckOut = null;
      if (sanitizedCheckOut) {
        newCheckOut = new Date(sanitizedCheckOut);
        if (isNaN(newCheckOut.getTime())) {
          return res.status(400).json({ success: false, message: `Invalid checkOutTime: ${checkOutTime}` });
        }
      }

      let totalHours = 0;
      if (newCheckIn && newCheckOut) {
        let diffMs = newCheckOut.getTime() - newCheckIn.getTime();
        if (diffMs < 0) diffMs += 24 * 60 * 60 * 1000;
        const diffHours = parseFloat((diffMs / (1000 * 60 * 60)).toFixed(2));
        const passedHours = (hours !== undefined && hours !== null && hours !== "") ? parseHoursToDecimal(hours) : 0;
        if (passedHours <= 0 || (passedHours < diffHours && diffHours >= 3.5)) {
          totalHours = diffHours;
        } else {
          totalHours = passedHours;
        }
      } else if (hours !== undefined && hours !== null && hours !== "") {
        totalHours = parseHoursToDecimal(hours);
      }

      // ✅ Check if record already exists for this employee + date
      const startOfDay = new Date(date);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(date);
      endOfDay.setHours(23, 59, 59, 999);

      const dayRecords = await Attendance.find({
        employeeId,
        checkInTime: { $gte: startOfDay, $lte: endOfDay }
      }).lean();
      const existingRecord = dayRecords.length > 0 ? await Attendance.findById(dayRecords[0]._id) : null;
      const dateKeyForBackup = String(date).slice(0, 10);

      if (existingRecord) {
        // ✅ UPDATE existing record
        const prevPunchType =
          dayRecords.length > 1
            ? "multi_punch"
            : (existingRecord.status === "single_punch" || (existingRecord.checkInTime && !existingRecord.checkOutTime))
              ? "single_punch"
              : "regular";
        const prevSnapshot = existingRecord.toObject ? existingRecord.toObject() : { ...existingRecord };

        const updateData = {
          checkInTime: newCheckIn,
          totalHours,
          hours: totalHours,
          reason: reason || existingRecord.reason || "Onsite",
          comment: comment || existingRecord.comment || "Admin updated",
          onsite: reason === "Onsite",
          updatedAt: new Date(),
        };
        if (newCheckOut) {
          updateData.checkOutTime = newCheckOut;
          updateData.status = "checked-out";
        }

        const allShifts = await Shift.find({});
        const masterShifts = allShifts.filter(s => s.isMasterShift);
        const empForDay = await Employee.findOne({ employeeId }).lean();
        const shiftInfo = getEmployeeShift(employeeId, allShifts, masterShifts, empForDay, date);
        updateData.dayType = calculateShiftDayType(totalHours, shiftInfo?.duration || 9);

        updatedRecord = await Attendance.findByIdAndUpdate(
          existingRecord._id,
          updateData,
          { new: true, runValidators: false }
        );

        backupPayload = {
          employeeId,
          employeeName: empForDay?.name || updatedRecord.name || "",
          dateKey: dateKeyForBackup,
          isNewRecord: false,
          punchType: prevPunchType,
          actionType: "single_row_update",
          previousData: prevSnapshot,
          allExistingDayRecords: dayRecords,
          updatedRecord
        };

        console.log('✅ Existing record updated:', existingRecord._id);
      } else {
        // ✅ CREATE new record
        const allShifts = await Shift.find({});
        const masterShifts = allShifts.filter(s => s.isMasterShift);
        const emp = await Employee.findOne({ employeeId });
        const shiftInfo = getEmployeeShift(employeeId, allShifts, masterShifts, emp, date);

        updatedRecord = await Attendance.create({
          employeeId,
          employeeEmail: emp ? emp.email : "",
          name: emp ? emp.name : "",
          checkInTime: newCheckIn,
          checkOutTime: newCheckOut,
          totalHours,
          hours: totalHours,
          reason: reason || "Onsite",
          comment: comment || "Admin created",
          status: newCheckOut ? "checked-out" : "checked-in",
          onsite: reason === "Onsite",
          dayType: calculateShiftDayType(totalHours, shiftInfo?.duration || 9)
        });

        backupPayload = {
          employeeId,
          employeeName: emp?.name || updatedRecord.name || "",
          dateKey: dateKeyForBackup,
          isNewRecord: true,
          punchType: "absent_created",
          actionType: "single_row_create",
          previousData: null,
          allExistingDayRecords: [],
          updatedRecord
        };

        console.log('✅ New record created:', updatedRecord._id);
      }

      targetDate = newCheckIn;
    } else {
      return res.status(400).json({
        success: false,
        message: 'Attendance ID OR (Employee ID + Date + Check-In) is required'
      });
    }

    // 💾 Store per-employee AttendanceBackup for every single Save / Update
    try {
      if (backupPayload && backupPayload.employeeId) {
        const AttendanceBackup = require("../models/AttendanceBackup");
        const dForMonth = new Date(targetDate || Date.now());
        const monthForBackup =
          (backupPayload.dateKey && backupPayload.dateKey.length >= 7)
            ? backupPayload.dateKey.slice(0, 7)
            : `${dForMonth.getFullYear()}-${String(dForMonth.getMonth() + 1).padStart(2, "0")}`;

        let resolvedEmpName = backupPayload.employeeName;
        if (!resolvedEmpName) {
          const empDoc = await Employee.findOne({ employeeId: backupPayload.employeeId }).select("name").lean();
          resolvedEmpName = empDoc?.name || "";
        }

        const batchId = `backup_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
        await AttendanceBackup.create({
          batchId,
          batchName: `${backupPayload.isNewRecord ? "Single Row Save" : "Single Row Update"} (${backupPayload.employeeId} - ${monthForBackup})`,
          employeeId: backupPayload.employeeId,
          employeeName: resolvedEmpName,
          month: monthForBackup,
          actionType: backupPayload.actionType,
          comment: updatedRecord?.comment || comment || "Admin Update",
          totalRecords: 1,
          skippedWeekoffs: 0,
          records: [
            {
              attendanceId: updatedRecord?._id || null,
              employeeId: backupPayload.employeeId,
              employeeName: resolvedEmpName,
              date: backupPayload.dateKey,
              isNewRecord: backupPayload.isNewRecord,
              punchType: backupPayload.punchType,
              previousData: backupPayload.previousData,
              allExistingDayRecords: backupPayload.allExistingDayRecords,
              updatedData: updatedRecord?.toObject ? updatedRecord.toObject() : updatedRecord
            }
          ]
        });
      }
    } catch (bErr) {
      console.warn("⚠️ Failed to write single-row AttendanceBackup (non-fatal):", bErr.message);
    }

    console.log('✅ Attendance record saved. Comment:', updatedRecord.comment);

    // Recalculate summary for the month
    // ⚠️ IMPORTANT: deleteMany HATAO — warna paymentStatus wipe ho jata hai
    try {
      const d = new Date(targetDate);
      const monthForSummary = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

      // ✅ deleteMany hata diya — calculateSummary khud paymentStatus preserve karega
      await exports.calculateSummary(
        { body: { month: monthForSummary } },
        { json: () => { } }
      );
    } catch (summaryErr) {
      console.error('⚠️ Summary recalc failed (non-fatal):', summaryErr.message);
    }

    summaryCache.flushAll();

    res.json({
      success: true,
      message: 'Attendance record updated successfully',
      record: updatedRecord
    });
  } catch (error) {
    console.error('❌ Error updating attendance:', error);
    res.status(500).json({
      success: false,
      message: 'Error: ' + error.message,
      error: error.message,
      details: error.errors
        ? Object.keys(error.errors).map(k => `${k}: ${error.errors[k].message}`)
        : undefined
    });
  }
};



exports.calculateSummary = async (req, res, directMonth = null, directFromDate = null, directToDate = null) => {
  try {
    const body = (req && req.body) ? req.body : {};
    const fromDate = body.fromDate || directFromDate || (req && req.query && req.query.fromDate);
    const toDate = body.toDate || directToDate || (req && req.query && req.query.toDate);
    const month = body.month || directMonth || (req && req.query && req.query.month);

    let query = {};
    let processedMonth = month;

    const targetEmployeeId = body.employeeId || (req && req.query && req.query.employeeId) || null;
    if (targetEmployeeId) {
      query.employeeId = targetEmployeeId;
    }

    if (fromDate && toDate) {
      query.checkInTime = {
        $gte: new Date(fromDate),
        $lte: new Date(toDate + "T23:59:59.999Z")
      };
      if (!month) {
        const d = new Date(fromDate);
        processedMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      }
    } else if (month) {
      const [year, m] = month.split("-");
      const start = new Date(year, m - 1, 1);
      const end = new Date(year, m, 0, 23, 59, 59, 999);
      const today = new Date();
      if (parseInt(year) === today.getFullYear() && parseInt(m) === (today.getMonth() + 1)) {
        end.setHours(23, 59, 59, 999);
      }
      query.checkInTime = { $gte: start, $lte: end };
    } else {
      const today = new Date();
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      const end = new Date(today);
      end.setHours(23, 59, 59, 999);
      query.checkInTime = { $gte: start, $lte: end };
      processedMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    }

    console.log("🔍 [calculateSummary] targetEmployeeId:", targetEmployeeId);
    console.log("🔍 [calculateSummary] processedMonth:", processedMonth);
    console.log("🔍 [calculateSummary] query:", JSON.stringify(query));

    const attendanceRecords = await Attendance.find(query).sort({ checkInTime: -1 });
    const employees = targetEmployeeId
      ? await Employee.find({ employeeId: targetEmployeeId })
      : await Employee.find({});
    const allShifts = await Shift.find({});
    const masterShifts = allShifts.filter(s => s.isMasterShift);

    console.log("🔍 [calculateSummary] attendanceRecords:", attendanceRecords.length, "employees:", employees.length);

    const [year, monthNum] = processedMonth.split("-").map(Number);
    const startDate = new Date(year, monthNum - 1, 1);
    const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

    const holidays = await Holiday.find({
      $or: [
        { fromDate: { $regex: `^${processedMonth}` } },
        { toDate: { $regex: `^${processedMonth}` } }
      ]
    });

    let holidayDaysInMonth = 0;
    holidays.forEach(h => {
      const startH = new Date(h.fromDate);
      const endH = new Date(h.toDate);
      const overlapStart = new Date(Math.max(startH, startDate));
      const overlapEnd = new Date(Math.min(endH, endDate));
      if (overlapStart <= overlapEnd) {
        const diffTime = Math.abs(overlapEnd - overlapStart);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
        holidayDaysInMonth += diffDays;
      }
    });

    const allApprovedLeaves = await Leave.find({
      status: "approved",
      $or: [
        { startDate: { $regex: `^${processedMonth}` } },
        { endDate: { $regex: `^${processedMonth}` } }
      ]
    });

    const summaryMap = {};
    const employeeDateGroups = {};

    attendanceRecords.forEach((rec) => {
      if (!rec.employeeId || !rec.checkInTime) return;
      const employeeId = rec.employeeId;
      const checkInDate = new Date(rec.checkInTime);
      const dateKey = formatDateLocal(checkInDate);

      const recordMonth = `${checkInDate.getFullYear()}-${String(checkInDate.getMonth() + 1).padStart(2, "0")}`;
      if (processedMonth && recordMonth !== processedMonth) return;
      if (checkInDate > new Date()) return;

      if (!employeeDateGroups[employeeId]) employeeDateGroups[employeeId] = {};
      if (!employeeDateGroups[employeeId][dateKey]) employeeDateGroups[employeeId][dateKey] = [];
      employeeDateGroups[employeeId][dateKey].push(rec);
    });

    Object.keys(employeeDateGroups).forEach(employeeId => {
      const emp = employees.find(e => e.employeeId === employeeId) || {};
      if (!summaryMap[employeeId]) {
        const shiftInfo = getEmployeeShift(employeeId, allShifts, masterShifts, emp) || {
          name: 'General', isBrakeShift: false, duration: 9,
          startTime: '10:00', endTime: '19:00'
        };

        summaryMap[employeeId] = {
          employeeId,
          name: emp.name || `Employee ${employeeId}`,
          month: processedMonth,
          presentDays: 0, lateDays: 0, onsiteDays: 0, halfDayWorking: 0,
          fullDayNotWorking: 0, totalWorkingDays: 0, overTimeHours: 0,
          onsiteYesDays: 0, onsiteNoDays: 0,
          shiftName: shiftInfo.name,
          isBrakeShift: shiftInfo.isBrakeShift,
          shiftDuration: shiftInfo.duration,
          shiftStartTime: shiftInfo.startTime,
          shiftEndTime: shiftInfo.endTime,
          salaryPerMonth: emp.salaryPerMonth || 0,
          basicPay: emp.basicPay || 0,
          hra: emp.hra || 0,
          conveyanceAllowance: emp.conveyanceAllowance || 0,
          medicalAllowance: emp.medicalAllowance || 0,
          performanceAllowance: emp.performanceAllowance || 0,
          specialAllowance: emp.specialAllowance || 0,
          ptax: emp.ptax || 0,
          gmcAmount: emp.gmcAmount || 0,
          otherDeductions: emp.otherDeductions || 0,
          calculatedSalary: 0, workingDays: 0,
          reasonCount: { onsite: 0, fieldWork: 0, workFromHome: 0 }
        };
      }

      const empSum = summaryMap[employeeId];

      Object.keys(employeeDateGroups[employeeId]).forEach(dateKey => {
        let recordsForDay = employeeDateGroups[employeeId][dateKey];
        const dayShiftInfo = getEmployeeShift(employeeId, allShifts, masterShifts, emp, dateKey);
        const dayShiftDuration = dayShiftInfo?.duration || empSum.shiftDuration;
        const dayShiftStartTime = dayShiftInfo?.startTime || empSum.shiftStartTime;
        const dayShiftEndTime = dayShiftInfo?.endTime || empSum.shiftEndTime;
        const dayShiftName = dayShiftInfo?.name || empSum.shiftName;

        const isBrakeShift = (dayShiftInfo ? dayShiftInfo.isBrakeShift : empSum.isBrakeShift) ||
          (dayShiftName && (dayShiftName.toLowerCase().includes("brake") || dayShiftName.toLowerCase().includes("break")));

        if (!isBrakeShift) {
          recordsForDay = [recordsForDay[recordsForDay.length - 1]];
        }

        let totalHoursForDay = 0;
        let firstCheckInDate = new Date(recordsForDay[recordsForDay.length - 1].checkInTime);
        let anyOnsite = false;

        recordsForDay.forEach(rec => {
          let h = 0;
          if (rec.totalHours !== undefined && rec.totalHours > 0) {
            h = parseFloat(rec.totalHours);
            if (h > 15) h = 10;
          } else if (rec.checkOutTime) {
            h = (new Date(rec.checkOutTime) - new Date(rec.checkInTime)) / (1000 * 60 * 60);
            if (h > 15) h = 10;
          } else {
            if (isBrakeShift) {
              const checkInH = new Date(rec.checkInTime).getHours();
              if (checkInH < 13) h = 6;
            } else {
              h = 0;
            }
          }
          totalHoursForDay += h;
          if (rec.onsite) anyOnsite = true;
          const cin = new Date(rec.checkInTime);
          if (cin < firstCheckInDate) firstCheckInDate = cin;
        });

        const type = calculateShiftDayType(totalHoursForDay, dayShiftDuration);

        if (type === "full") {
          empSum.presentDays += 1;
          empSum.totalWorkingDays += 1;
        } else if (type === "half") {
          empSum.halfDayWorking += 1;
          empSum.totalWorkingDays += 0.5;
        } else {
          empSum.fullDayNotWorking += 1;
        }

        const lastCheckOutTime = recordsForDay[0].checkOutTime;
        const ot = calculateShiftOT(lastCheckOutTime, dayShiftEndTime, firstCheckInDate, totalHoursForDay, dayShiftDuration);
        empSum.overTimeHours += ot;

        if (dayShiftStartTime) {
          const [startH, startM] = dayShiftStartTime.split(":").map(Number);
          const checkInH = firstCheckInDate.getHours();
          const checkInM = firstCheckInDate.getMinutes();
          if (checkInH > startH || (checkInH === startH && checkInM > startM + 5)) {
            empSum.lateDays += 1;
          }
        } else {
          const h = firstCheckInDate.getHours();
          const m = firstCheckInDate.getMinutes();
          if (h > 10 || (h === 10 && m > 5)) empSum.lateDays += 1;
        }

        if (anyOnsite) {
          empSum.onsiteDays += 1;
          empSum.onsiteYesDays += 1;
          empSum.reasonCount.onsite += 1;
        } else {
          empSum.onsiteNoDays += 1;
          const recWithReason = recordsForDay.find(r => r.reason);
          if (recWithReason) {
            if (recWithReason.reason === "Work From Home") empSum.reasonCount.workFromHome += 1;
            else if (recWithReason.reason === "Field Work") empSum.reasonCount.fieldWork += 1;
          }
        }
      });

      const empLeaves = allApprovedLeaves.filter(l => l.employeeId === employeeId);
      const empAttendance = attendanceRecords.filter(r => r.employeeId === employeeId);

      const weekOffDay = emp.weekOffDay || "Sunday";

      const deptLower = (emp.department || '').toLowerCase().trim();
      let defaultWeekOffs;
      if (deptLower.includes("consultant")) {
        defaultWeekOffs = 2;
      } else if (emp.weekOffPerMonth && emp.weekOffPerMonth > 0) {
        defaultWeekOffs = emp.weekOffPerMonth;
      } else {
        defaultWeekOffs = 4;
      }

      const isFlexibleWeekOff =
        deptLower.includes("laboratory") ||
        deptLower.includes("nursing") ||
        deptLower.includes("medical") ||
        deptLower.includes("lab") ||
        deptLower.includes("consultant");

      const weekOffData = calculateWeekOffData(
        employeeId,
        year,
        monthNum,
        empAttendance,
        empLeaves,
        weekOffDay,
        emp.shiftHours || 8,
        holidayDaysInMonth,
        defaultWeekOffs,
        isFlexibleWeekOff
      );

      empSum.weekOffDays = weekOffData.usedWeekOffs || 0;
      empSum.earnedWeekOffs = weekOffData.earnedWeekOffs || 0;
      empSum.usedWeekOffs = weekOffData.usedWeekOffs || 0;
      empSum.unearnedAbsentDays = weekOffData.unearnedAbsentDays || 0;
      empSum.workedOnWeekOff = weekOffData.workedOnWeekOff || 0;
      empSum.carryForwardWeekOffs = weekOffData.carryForwardWeekOffs || 0;
      empSum.totalWeekOffDaysInMonth = weekOffData.totalWeekOffDays || 0;
      empSum.maxAllowedWeekOffs = weekOffData.maxAllowedWeekOffs || 0;
      empSum.weekOffDates = weekOffData.weekOffDates || [];
      empSum.usedWeekOffDates = weekOffData.usedWeekOffDates || [];
      empSum.workedOnWeekOffDates = weekOffData.workedOnWeekOffDates || [];
      empSum.holidays = isFlexibleWeekOff ? 0 : holidayDaysInMonth;
    });

    const summaryArray = Object.values(summaryMap);

    console.log("🔍 [calculateSummary] summaryArray count:", summaryArray.length);
    console.log("🔍 [calculateSummary] summaryArray employeeIds:", summaryArray.map(s => s.employeeId));

    if (summaryArray.length > 0 && processedMonth) {
      // ✅ Preserve existing paymentStatus, isProcessed, isProceeded, statusUpdatedAt
      const existingSummaries = await AttendanceSummary.find(
        { month: processedMonth },
        "employeeId paymentStatus isProcessed isProceeded statusUpdatedAt createdAt"
      ).lean();

      console.log("🔍 [calculateSummary] existingSummaries count:", existingSummaries.length);
      console.log("🔍 [calculateSummary] existingSummaries employeeIds:", existingSummaries.map(e => e.employeeId));

      const existingStatusMap = {};
      existingSummaries.forEach(e => {
        if (e.employeeId) {
          const k = String(e.employeeId).trim().toUpperCase();
          existingStatusMap[k] = {
            paymentStatus: e.paymentStatus || "Pending",
            isProcessed: e.isProcessed !== undefined ? e.isProcessed : (e.paymentStatus === "Paid"),
            isProceeded: e.isProceeded,
            statusUpdatedAt: e.statusUpdatedAt || null,
            createdAt: e.createdAt || null
          };
        }
      });

      console.log("🔍 [calculateSummary] existingStatusMap keys:", Object.keys(existingStatusMap));

      const summariesToSave = summaryArray.map(s => {
        const k = String(s.employeeId || "").trim().toUpperCase();
        const prev = existingStatusMap[k] || {};
        const finalPaymentStatus = prev.paymentStatus || s.paymentStatus || "Pending";
        const finalIsProcessed = prev.isProcessed !== undefined ? prev.isProcessed : (finalPaymentStatus === "Paid");
        return {
          ...s,
          month: processedMonth,
          paymentStatus: finalPaymentStatus,
          isProcessed: finalIsProcessed,
          isProceeded: prev.isProceeded,
          statusUpdatedAt: prev.statusUpdatedAt || null,
          salaryPerMonthSnapshot: s.salaryPerMonth,
          basicPaySnapshot: s.basicPay,
          hraSnapshot: s.hra,
          conveyanceAllowanceSnapshot: s.conveyanceAllowance,
          medicalAllowanceSnapshot: s.medicalAllowance,
          performanceAllowanceSnapshot: s.performanceAllowance,
          specialAllowanceSnapshot: s.specialAllowance,
          ptaxSnapshot: s.ptax,
          gmcAmountSnapshot: s.gmcAmount,
          otherDeductionsSnapshot: s.otherDeductions,
          calculatedAt: new Date(),
          updatedAt: new Date()
        };
      });

      // ✅ bulkWrite upsert — case-insensitive filter
      try {
        const bulkOps = summariesToSave.map(s => {
          const empId = String(s.employeeId).trim();
          const escaped = empId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return {
            updateOne: {
              filter: {
                employeeId: { $regex: new RegExp("^" + escaped + "$", "i") },
                month: processedMonth
              },
              update: { $set: s },
              upsert: true
            }
          };
        });

        console.log("🔍 [calculateSummary] bulkOps filters:", bulkOps.map(op => op.updateOne.filter));

        const bulkResult = await AttendanceSummary.bulkWrite(bulkOps, { ordered: false });

        console.log("✅ [calculateSummary] bulkWrite result:", {
          upserted: bulkResult.upsertedCount,
          modified: bulkResult.modifiedCount,
          matched: bulkResult.matchedCount
        });

        // ⚠️ Agar upsertedCount > 0 aa raha hai jab employee pehle se exist karta hai, to filter match nahi ho raha
        if (bulkResult.upsertedCount > 0) {
          console.warn("⚠️ [calculateSummary] Upserted documents (possible duplicate):", bulkResult.upsertedCount);
        }
      } catch (bulkErr) {
        console.error("❌ [calculateSummary] Summary bulkWrite failed (non-fatal):", bulkErr.message);
      }
    }

    summaryCache.flushAll();

    if (res && typeof res.json === 'function') {
      return res.json({ success: true, summary: summaryArray, month: processedMonth });
    }
    return { success: true, summary: summaryArray, month: processedMonth };
  } catch (err) {
    console.error("❌ Error in calculating summary:", err);
    if (res && typeof res.status === 'function') {
      return res.status(500).json({ success: false, message: err.message });
    }
    throw err;
  }
};
exports.saveSummary = async (req, res) => {
  try {
    const { summaries, fromDate, toDate, month } = req.body;

    if (!summaries || !Array.isArray(summaries)) {
      return res.status(400).json({ success: false, message: "Invalid summary data" });
    }

    let deleteQuery = {};
    if (month) deleteQuery.month = month;
    else if (fromDate && toDate) {
      deleteQuery.fromDate = fromDate;
      deleteQuery.toDate = toDate;
    }

    // ✅ Preserve existing paymentStatus and isProcessed before refreshing summaries
    const existingSummaries = await AttendanceSummary.find(
      deleteQuery,
      "employeeId paymentStatus isProcessed"
    ).lean();
    const existingStatusMap = {};
    existingSummaries.forEach(e => {
      if (e.employeeId && e.paymentStatus) {
        const k = String(e.employeeId).trim().toUpperCase();
        existingStatusMap[k] = {
          paymentStatus: e.paymentStatus,
          isProcessed: e.isProcessed !== undefined ? e.isProcessed : (e.paymentStatus === "Paid")
        };
      }
    });

    if (Object.keys(deleteQuery).length > 0) {
      await AttendanceSummary.deleteMany(deleteQuery);
    }

    const insertData = summaries.map((summary) => {
      const k = String(summary.employeeId || "").trim().toUpperCase();
      const prev = existingStatusMap[k] || {};
      // ✅ FIX: DB (prev) ko priority, payload baad mein
      const finalPaymentStatus = prev.paymentStatus || summary.paymentStatus || "Pending";
      const finalIsProcessed = prev.isProcessed !== undefined
        ? prev.isProcessed
        : (summary.isProcessed !== undefined
          ? summary.isProcessed
          : (finalPaymentStatus === "Paid"));
      return {
        employeeId: summary.employeeId,
        name: summary.name,
        month: summary.month,
        presentDays: summary.presentDays || 0,
        lateDays: summary.lateDays || 0,
        onsiteDays: summary.onsiteDays || 0,
        halfDayWorking: summary.halfDayWorking || summary.halfDayLeaves || 0,
        fullDayNotWorking: summary.fullDayNotWorking || summary.fullDayLeaves || 0,
        totalWorkingDays: summary.totalWorkingDays || 0,
        fromDate: fromDate || null,
        toDate: toDate || null,
        calculatedSalary: summary.calculatedSalary || 0,
        workingDays: summary.workingDays || 0,
        overTimeHours: summary.overTimeHours || 0,
        onsiteYesDays: summary.onsiteYesDays || 0,
        onsiteNoDays: summary.onsiteNoDays || 0,
        reasonCount: summary.reasonCount || { onsite: 0, fieldWork: 0, workFromHome: 0 },
        extraWork: summary.extraWork || { extraDays: 0, extraHours: 0, bonus: 0, deductions: 0, reason: "" },
        salaryPerMonthSnapshot: summary.salaryPerMonthSnapshot || summary.salaryPerMonth || 0,
        basicPaySnapshot: summary.basicPaySnapshot || summary.basicPay || 0,
        hraSnapshot: summary.hraSnapshot || summary.hra || 0,
        conveyanceAllowanceSnapshot: summary.conveyanceAllowanceSnapshot || summary.conveyanceAllowance || 0,
        medicalAllowanceSnapshot: summary.medicalAllowanceSnapshot || summary.medicalAllowance || 0,
        performanceAllowanceSnapshot: summary.performanceAllowanceSnapshot || summary.performanceAllowance || 0,
        specialAllowanceSnapshot: summary.specialAllowanceSnapshot || summary.specialAllowance || 0,
        ptaxSnapshot: summary.ptaxSnapshot || summary.ptax || 0,
        gmcAmountSnapshot: summary.gmcAmountSnapshot || summary.gmcAmount || 0,
        otherDeductionsSnapshot: summary.otherDeductionsSnapshot || summary.otherDeductions || 0,
        paymentStatus: finalPaymentStatus,
        isProcessed: finalIsProcessed,
        statusUpdatedAt: prev.statusUpdatedAt || summary.statusUpdatedAt || null,   // ✅ add karo
        createdAt: new Date(),
        updatedAt: new Date()
      };
    });

    const result = await AttendanceSummary.insertMany(insertData);
    summaryCache.flushAll();

    res.json({ success: true, message: "Summary saved successfully", count: result.length, data: result });
  } catch (err) {
    console.error('❌ Error saving summary:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};


exports.getSummary = async (req, res) => {
  try {
    const { month, fromDate, toDate, employeeId } = req.query;
    let filter = {};

    if (fromDate && toDate) {
      filter.createdAt = { $gte: new Date(fromDate), $lte: new Date(toDate + "T23:59:59.999Z") };
    }
    if (month) filter.month = month;
    if (employeeId) filter.employeeId = employeeId;

    let data = await AttendanceSummary.find(filter).sort({ createdAt: -1 });

    const updatedData = await Promise.all(
      data.map(async (item) => {
        const employee = await Employee.findOne({ employeeId: item.employeeId }, { role: 1, weekOffPerMonth: 1 });
        return {
          ...item.toObject(),
          role: employee?.role || "",
          weekOffPerMonth: employee?.weekOffPerMonth || 0
        };
      })
    );

    res.json({ success: true, count: updatedData.length, summary: updatedData, note: "Data from DB (Manual edits respected)" });
  } catch (err) {
    console.error('❌ Error fetching summary:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getEmployeeDetails = async (req, res) => {
  try {
    const { employeeId, fromDate, toDate, month } = req.query;
    if (!employeeId) return res.status(400).json({ success: false, message: 'Employee ID is required' });

    let query = { employeeId };
    if (fromDate && toDate) {
      query.checkInTime = { $gte: new Date(fromDate), $lte: new Date(toDate + 'T23:59:59.999Z') };
    }
    if (month) {
      const [year, monthNum] = month.split('-');
      const startDate = new Date(year, monthNum - 1, 1);
      const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);
      query.checkInTime = { $gte: startDate, $lte: endDate };
    }

    const details = await Attendance.find(query).sort({ checkInTime: 1 }).lean();
    const employee = await Employee.findOne({ employeeId });

    res.json({ success: true, employee: employee || { employeeId, name: 'Unknown' }, details, count: details.length });
  } catch (error) {
    console.error('❌ Error fetching employee details:', error);
    res.status(500).json({ success: false, message: 'Error fetching employee details', error: error.message });
  }
};

exports.fixSummaryData = async (req, res) => {
  try {
    const { month } = req.body;
    if (!month) return res.status(400).json({ success: false, message: "Month is required (e.g., 2025-12)" });

    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth() + 1;
    const currentDay = today.getDate();
    const [year, monthNum] = month.split('-').map(Number);
    let updateCount = 0;

    if (year === currentYear && monthNum === currentMonth) {
      const summaries = await AttendanceSummary.find({ month });
      for (const summary of summaries) {
        const correctedPresent = Math.min(summary.presentDays, currentDay);
        const correctedLate = Math.min(summary.lateDays, currentDay);
        const correctedOnsite = Math.min(summary.onsiteDays, currentDay);
        const correctedHalf = Math.min(summary.halfDayWorking, currentDay);
        const correctedFullLeave = Math.min(summary.fullDayNotWorking, currentDay);
        const correctedTotal = correctedPresent + (correctedHalf * 0.5);

        if (summary.presentDays !== correctedPresent || summary.lateDays !== correctedLate || summary.totalWorkingDays !== correctedTotal) {
          await AttendanceSummary.findByIdAndUpdate(summary._id, {
            presentDays: correctedPresent, lateDays: correctedLate, onsiteDays: correctedOnsite,
            halfDayWorking: correctedHalf, fullDayNotWorking: correctedFullLeave, totalWorkingDays: correctedTotal
          });
          updateCount++;
        }
      }
    }

    summaryCache.flushAll();
    res.json({ success: true, message: `Fixed ${updateCount} summary records for ${month}`, fixedCount: updateCount });
  } catch (error) {
    console.error('❌ Error fixing summary:', error);
    res.status(500).json({ success: false, message: 'Error fixing summary data', error: error.message });
  }
};

const getAttendanceCount = async (employeeId, year, monthNum) => {
  const startDate = new Date(year, monthNum - 1, 1);
  const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);

  const records = await Attendance.find({
    employeeId: employeeId,
    checkInTime: { $gte: startDate, $lte: endDate }
  });

  let present = 0;
  let half = 0;

  const emp = await Employee.findOne({ employeeId });
  const shiftHours = emp ? (emp.shiftHours || 8) : 8;

  const dailyRecords = {};
  records.forEach(r => {
    if (r.checkInTime) {
      const dateKey = formatDateLocal(r.checkInTime);
      if (!dailyRecords[dateKey]) dailyRecords[dateKey] = [];
      dailyRecords[dateKey].push(r);
    }
  });

  Object.entries(dailyRecords).forEach(([dateKey, recsForDay]) => {
    const isBrakeShift = emp?.isBrakeShift || false;

    let recordsToUse = isBrakeShift ? recsForDay : [recsForDay[recsForDay.length - 1]];

    let totalHoursForDay = 0;
    recordsToUse.forEach(rec => {
      let h = 0;
      if (rec.totalHours !== undefined && rec.totalHours > 0) {
        h = parseFloat(rec.totalHours);
        if (h > 15) h = 10;
      } else if (rec.checkOutTime) {
        h = (new Date(rec.checkOutTime) - new Date(rec.checkInTime)) / (1000 * 60 * 60);
        if (h > 15) h = 10;
      }
      totalHoursForDay += h;
    });

    const type = calculateShiftDayType(totalHoursForDay, shiftHours);

    if (type === "full") present++;
    else if (type === "half") half += 0.5;
  });

  return { present, half, effective: present + half, records };
};

exports.getSalaries = async (req, res) => {
  try {
    let { month } = req.query;

    if (!month || month.trim() === "") {
      const today = new Date();
      month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    }

    month = month.trim();
    let [year, monthNum] = month.split("-").map(Number);

    if (isNaN(year) || isNaN(monthNum)) {
      return res.status(400).json({ success: false, message: "Invalid month format. Use YYYY-MM" });
    }

    const startDate = new Date(year, monthNum - 1, 1);
    const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);
    const daysInMonth = new Date(year, monthNum, 0).getDate();

    const holidays = await Holiday.find({
      $or: [
        { fromDate: { $regex: `^${month}` } },
        { toDate: { $regex: `^${month}` } }
      ]
    });

    let holidayDaysInMonth = 0;
    holidays.forEach(h => {
      const startH = new Date(h.fromDate);
      const endH = new Date(h.toDate);
      const overlapStart = new Date(Math.max(startH, startDate));
      const overlapEnd = new Date(Math.min(endH, endDate));
      if (overlapStart <= overlapEnd) {
        const diffTime = Math.abs(overlapEnd - overlapStart);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
        holidayDaysInMonth += diffDays;
      }
    });

    const employees = await Employee.find({});
    const allApprovedLeaves = await Leave.find({
      status: "approved",
      $or: [
        { startDate: { $regex: `^${month}` } },
        { endDate: { $regex: `^${month}` } }
      ]
    });

    const salaryResults = [];

    for (const emp of employees) {
      const requestedDate = new Date(year, monthNum - 1, 1);
      requestedDate.setHours(0, 0, 0, 0);

      let salaryData;
      try {
        salaryData = await emp.getSalaryForDate(requestedDate);
      } catch (err) {
        console.error(`Error getting salary for ${emp.employeeId}:`, err);
        salaryData = {
          salaryPerMonth: emp.salaryPerMonth,
          basicPay: emp.basicPay,
          hra: emp.hra,
          conveyanceAllowance: emp.conveyanceAllowance,
          medicalAllowance: emp.medicalAllowance,
          performanceAllowance: emp.performanceAllowance,
          specialAllowance: emp.specialAllowance,
          ctc: emp.ctc
        };
      }

      const attData = await getAttendanceCount(emp.employeeId, year, monthNum);
      const attendanceRecords = attData.records || [];

      const deptLower = (emp.department || '').toLowerCase().trim();

      const isFlexibleWeekOff =
        deptLower.includes("laboratory") ||
        deptLower.includes("nursing") ||
        deptLower.includes("medical") ||
        deptLower.includes("lab") ||
        deptLower.includes("consultant");

      const weekOffDay = emp.weekOffDay || "Sunday";

      let weekOffPerMonth = emp.weekOffPerMonth;

      if (!weekOffPerMonth || weekOffPerMonth === 0) {
        if (isFlexibleWeekOff) {
          weekOffPerMonth = 2;
        } else {
          weekOffPerMonth = 4;
        }
      }

      const empLeaves = allApprovedLeaves.filter(l => l.employeeId === emp.employeeId);

      const weekOffData = calculateWeekOffData(
        emp.employeeId, year, monthNum, attendanceRecords, empLeaves,
        weekOffDay, emp.shiftHours || 8, holidayDaysInMonth,
        weekOffPerMonth, isFlexibleWeekOff
      );

      let presentDays, halfDays, earnedWeekOffs, usedWeekOffs, workedOnWeekOff, carryForwardWeekOffs, extraAbsentDays;

      if (isFlexibleWeekOff) {
        presentDays = weekOffData.presentDays || 0;
        halfDays = weekOffData.halfDays || 0;
        earnedWeekOffs = weekOffData.earnedWeekOffs;
        usedWeekOffs = weekOffData.usedWeekOffs || 0;
        workedOnWeekOff = weekOffData.workedOnWeekOff || 0;
        carryForwardWeekOffs = 0;
        extraAbsentDays = weekOffData.extraEarnedWeekOffs;
      } else {
        presentDays = weekOffData.presentDays;
        halfDays = weekOffData.halfDays;
        earnedWeekOffs = weekOffData.earnedWeekOffs;
        usedWeekOffs = weekOffData.usedWeekOffs;
        workedOnWeekOff = weekOffData.workedOnWeekOff;
        carryForwardWeekOffs = weekOffData.carryForwardWeekOffs;
        extraAbsentDays = weekOffData.unearnedAbsentDays;
      }

      // ✅ SAHI LOGIC:
      // Present Days = AS IT IS (week off pe kaam kiya bhi included)
      // + Used Week Offs (already capped at Earned)
      // + Paid Leaves + Holidays + Comp-offs
      const weekOffsForSalary = usedWeekOffs;

      let totalCL = 0, totalSL = 0, totalEL = 0, totalCOFF = 0;

      empLeaves.forEach(leave => {
        const leaveStart = new Date(leave.startDate);
        const leaveEnd = new Date(leave.endDate);
        const overlapStart = new Date(Math.max(leaveStart, startDate));
        const overlapEnd = new Date(Math.min(leaveEnd, endDate));

        if (overlapStart <= overlapEnd) {
          const diffTime = Math.abs(overlapEnd - overlapStart);
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
          const leaveType = (leave.leaveType || "").toLowerCase();

          if (leaveType.includes("cl") || leaveType.includes("casual")) totalCL += diffDays;
          else if (leaveType.includes("sl") || leaveType.includes("sick")) totalSL += diffDays;
          else if (leaveType.includes("el") || leaveType.includes("earned")) totalEL += diffDays;
          else if (leaveType.includes("comp") || leaveType.includes("coff")) totalCOFF += diffDays;
        }
      });

      const paidLeaveDays = Math.min(totalCL, emp.maxCL || 1) + Math.min(totalSL, emp.maxSL || 1) +
        Math.min(totalEL, emp.maxEL || 12) + Math.min(totalCOFF, emp.maxCompOff || 0);

      const monthlySalary = salaryData.salaryPerMonth;
      const dailyRate = monthlySalary / daysInMonth;

      const holidayAddition = isFlexibleWeekOff ? 0 : holidayDaysInMonth;

      // ✅ FINAL SALARY CALCULATION
      const payablePresentDays = presentDays + (halfDays * 0.5);
      let paidDays = payablePresentDays + weekOffsForSalary + paidLeaveDays + holidayAddition;

      // Cap at daysInMonth
      paidDays = Math.min(paidDays, daysInMonth);

      let calculatedSalary = Math.round(paidDays * dailyRate);

      salaryResults.push({
        employeeId: emp.employeeId,
        name: emp.name,
        department: emp.department,
        month: month,
        presentDays: presentDays,
        halfDayWorking: halfDays,
        totalWorkingDays: Number((presentDays + (halfDays * 0.5)).toFixed(1)),

        // Week Off breakdown
        earnedWeekOffs: earnedWeekOffs,
        usedWeekOffs: usedWeekOffs,
        unearnedAbsentDays: extraAbsentDays,
        workedOnWeekOff: workedOnWeekOff,
        carryForwardWeekOffs: carryForwardWeekOffs,
        weekOffs: weekOffsForSalary,
        defaultWeekOffs: weekOffPerMonth,
        totalWeekOffDays: weekOffData.totalWeekOffDays,
        maxAllowedWeekOffs: weekOffData.maxAllowedWeekOffs,

        isFlexibleWeekOff: isFlexibleWeekOff,
        weekOffDay: weekOffDay,
        weekOffType: emp.weekOffType || '0+4',
        salaryPerMonth: monthlySalary,
        currentSalary: emp.salaryPerMonth,
        basicPay: salaryData.basicPay,
        hra: salaryData.hra,
        conveyanceAllowance: salaryData.conveyanceAllowance,
        medicalAllowance: salaryData.medicalAllowance,
        performanceAllowance: salaryData.performanceAllowance,
        specialAllowance: salaryData.specialAllowance,
        salaryPerDay: Number(dailyRate.toFixed(2)),
        paidDays: Number(paidDays.toFixed(1)),
        holidays: isFlexibleWeekOff ? 0 : holidayDaysInMonth,
        paidLeaveDays: paidLeaveDays,
        calculatedSalary: calculatedSalary,
        calculatedSalaryDisplay: `₹${calculatedSalary.toLocaleString()}`,
        monthDays: daysInMonth,
        weeklyBreakdown: weekOffData.weeklyBreakdown,

        // Date arrays
        weekOffDates: weekOffData.weekOffDates || [],
        usedWeekOffDates: weekOffData.usedWeekOffDates || [],
        workedOnWeekOffDates: weekOffData.workedOnWeekOffDates || [],
        presentDates: weekOffData.presentDates || [],
        halfDayDates: weekOffData.halfDayDates || [],
        leaveDates: weekOffData.leaveDates || [],
        extraAbsentDates: weekOffData.extraAbsentDates || []
      });
    }

    salaryResults.sort((a, b) => a.name.localeCompare(b.name));

    res.json({
      success: true,
      month: month,
      monthName: new Date(year, monthNum - 1).toLocaleString('default', { month: 'long' }),
      year: year,
      salaries: salaryResults,
      count: salaryResults.length,
      monthDays: daysInMonth
    });

  } catch (error) {
    console.error("❌ Error in getSalaries:", error);
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.updateWeekOffConfig = async (req, res) => {
  try {
    const { employeeId, weekOffDay, weekOffPerMonth, weekOffType } = req.body;

    if (!employeeId || !weekOffDay) {
      return res.status(400).json({ success: false, message: "Employee ID and WeekOff Day are required" });
    }

    const dayMap = {
      'Sunday': 0, 'Monday': 1, 'Tuesday': 2, 'Wednesday': 3,
      'Thursday': 4, 'Friday': 5, 'Saturday': 6
    };

    if (!dayMap.hasOwnProperty(weekOffDay)) {
      return res.status(400).json({ success: false, message: "Invalid weekoff day." });
    }

    const updateData = { weekOffDay };

    if (weekOffType === '0+2') {
      updateData.weekOffPerMonth = 2;
      updateData.weekOffType = '0+2';
    } else if (weekOffType === '0+4') {
      updateData.weekOffPerMonth = 4;
      updateData.weekOffType = '0+4';
    } else if (weekOffType === 'manual') {
      if (typeof weekOffPerMonth === "number" && weekOffPerMonth > 0) {
        updateData.weekOffPerMonth = weekOffPerMonth;
        updateData.weekOffType = 'manual';
      } else {
        updateData.weekOffPerMonth = 4;
        updateData.weekOffType = '0+4';
      }
    } else if (typeof weekOffPerMonth === "number" && weekOffPerMonth > 0) {
      updateData.weekOffPerMonth = weekOffPerMonth;
      updateData.weekOffType = weekOffPerMonth === 2 ? '0+2' : '0+4';
    } else {
      updateData.weekOffPerMonth = 4;
      updateData.weekOffType = '0+4';
    }

    EMPLOYEE_WEEKOFF_MAP[employeeId] = {
      weekOffDay: weekOffDay,
      dayNum: dayMap[weekOffDay],
      weekOffPerMonth: updateData.weekOffPerMonth,
      weekOffType: updateData.weekOffType
    };

    const updatedEmp = await Employee.findOneAndUpdate({ employeeId }, updateData, { new: true });

    if (!updatedEmp) {
      return res.status(404).json({ success: false, message: "Employee not found" });
    }

    res.json({
      success: true,
      message: `WeekOff updated for ${employeeId}`,
      config: EMPLOYEE_WEEKOFF_MAP[employeeId],
      updatedEmp: updatedEmp
    });
  } catch (error) {
    console.error('❌ Error updating weekoff config:', error);
    res.status(500).json({ success: false, message: 'Error updating weekoff configuration', error: error.message });
  }
};

exports.getWeekOffConfig = async (req, res) => {
  try {
    res.json({ success: true, config: EMPLOYEE_WEEKOFF_MAP, count: Object.keys(EMPLOYEE_WEEKOFF_MAP).length, note: "Current employee weekoff configuration" });
  } catch (error) {
    console.error('❌ Error getting weekoff config:', error);
    res.status(500).json({ success: false, message: 'Error fetching weekoff configuration', error: error.message });
  }
};

exports.checkMonthData = async (req, res) => {
  try {
    const { month1, month2 } = req.query;

    const summaries1 = await AttendanceSummary.find({ month: month1 });
    const summaries2 = await AttendanceSummary.find({ month: month2 });

    const [year1, monthNum1] = month1.split("-").map(Number);
    const start1 = new Date(year1, monthNum1 - 1, 1);
    const end1 = new Date(year1, monthNum1, 0, 23, 59, 59, 999);

    const [year2, monthNum2] = month2.split("-").map(Number);
    const start2 = new Date(year2, monthNum2 - 1, 1);
    const end2 = new Date(year2, monthNum2, 0, 23, 59, 59, 999);

    const leaves1 = await Leave.find({
      status: 'approved',
      $or: [
        { startDate: { $gte: start1, $lte: end1 } },
        { endDate: { $gte: start1, $lte: end1 } },
        { $and: [{ startDate: { $lte: start1 } }, { endDate: { $gte: end1 } }] }
      ]
    });

    const leaves2 = await Leave.find({
      status: 'approved',
      $or: [
        { startDate: { $gte: start2, $lte: end2 } },
        { endDate: { $gte: start2, $lte: end2 } },
        { $and: [{ startDate: { $lte: start2 } }, { endDate: { $gte: end2 } }] }
      ]
    });

    const employees = await Employee.find({});
    const crossMonthEmployees = [];

    employees.forEach(emp => {
      const inMonth1 = summaries1.find(s => s.employeeId === emp.employeeId);
      const inMonth2 = summaries2.find(s => s.employeeId === emp.employeeId);
      const leavesIn1 = leaves1.filter(l => l.employeeId === emp.employeeId);
      const leavesIn2 = leaves2.filter(l => l.employeeId === emp.employeeId);

      if (inMonth1 && inMonth2) {
        crossMonthEmployees.push({
          employeeId: emp.employeeId,
          name: emp.name,
          [month1]: { presentDays: inMonth1.presentDays, totalWorkingDays: inMonth1.totalWorkingDays, leaves: leavesIn1.length },
          [month2]: { presentDays: inMonth2.presentDays, totalWorkingDays: inMonth2.totalWorkingDays, leaves: leavesIn2.length }
        });
      }
    });

    res.json({
      success: true,
      months: { month1, month2 },
      summaries: { [month1]: summaries1.length, [month2]: summaries2.length },
      leaves: { [month1]: leaves1.length, [month2]: leaves2.length },
      crossMonthEmployees: crossMonthEmployees.length > 0 ? crossMonthEmployees : "No cross-month data found",
      note: "This is diagnostic only - no data changed"
    });
  } catch (error) {
    console.error('❌ Check error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

exports.updateAttendanceDynamic = async (req, res) => {
  try {
    const { attendanceId, hours, region, reason, comment } = req.body;
    if (!attendanceId) return res.status(400).json({ success: false, message: "ID required" });

    const updateData = {};
    if (hours !== undefined) updateData.totalHours = parseFloat(hours);
    if (region !== undefined) updateData.region = region;
    if (reason !== undefined) updateData.reason = reason;
    if (comment !== undefined) updateData.comment = comment;

    if (hours !== undefined) {
      const record = await Attendance.findById(attendanceId);
      if (record) {
        const allShifts = await Shift.find({});
        const masterShifts = allShifts.filter(s => s.isMasterShift);
        const shiftInfo = getEmployeeShift(record.employeeId, allShifts, masterShifts);
        updateData.dayType = calculateShiftDayType(parseFloat(hours), shiftInfo?.duration || 9);
      }
    }

    const updatedRecord = await Attendance.findByIdAndUpdate(attendanceId, updateData, { new: true });
    res.json({ success: true, message: "Updated successfully", record: updatedRecord });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updatePayrollDetails = async (req, res) => {
  try {
    const { employeeId, month, calculatedSalary, extraWork, presentDays, workingDays, halfDayWorking, fullDayNotWorking, weekOffDays, holidays, paymentStatus } = req.body;

    if (!employeeId || !month) {
      return res.status(400).json({ success: false, message: "Employee ID and Month are required" });
    }

    const summaries = await AttendanceSummary.find({ employeeId, month });
    let summary;

    if (summaries.length === 0) {
      summary = new AttendanceSummary({
        employeeId, month,
        presentDays: presentDays || 0,
        totalWorkingDays: workingDays || 0,
        calculatedSalary: calculatedSalary || 0
      });
    } else if (summaries.length === 1) {
      summary = summaries[0];
    } else {
      summaries.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      summary = summaries[0];
      const idsToDelete = summaries.slice(1).map(s => s._id);
      await AttendanceSummary.deleteMany({ _id: { $in: idsToDelete } });
    }

    if (calculatedSalary !== undefined) summary.calculatedSalary = calculatedSalary;
    if (extraWork) summary.extraWork = extraWork;
    if (presentDays !== undefined) summary.presentDays = presentDays;
    if (workingDays !== undefined) summary.workingDays = workingDays;
    if (workingDays !== undefined) summary.totalWorkingDays = workingDays;
    if (halfDayWorking !== undefined) summary.halfDayWorking = halfDayWorking;
    if (fullDayNotWorking !== undefined) summary.fullDayNotWorking = fullDayNotWorking;
    if (weekOffDays !== undefined) summary.weekOffDays = weekOffDays;
    if (holidays !== undefined) summary.holidays = holidays;
    if (paymentStatus !== undefined) {
      summary.paymentStatus = paymentStatus;
      summary.statusUpdatedAt = req.body.statusUpdatedAt ? new Date(req.body.statusUpdatedAt) : new Date();
    }

    const savedSummary = await summary.save();
    res.json({ success: true, message: "Payroll details updated successfully", summary: savedSummary });
  } catch (error) {
    console.error("❌ Error updating payroll:", error);
    res.status(500).json({ success: false, message: "Error updating payroll details", error: error.message });
  }
};

exports.getEditedAttendanceRecords = async (req, res) => {
  try {
    const { month, date } = req.query;
    let query = {
      $and: [
        {
          $or: [
            { comment: { $exists: true, $ne: "" } },
            { reason: { $exists: true, $nin: ["Onsite", "Work From Home", "No reason provided", "checked-in", ""] } }
          ]
        }
      ]
    };

    if (date) {
      const start = new Date(date); start.setHours(0, 0, 0, 0);
      const end = new Date(date); end.setHours(23, 59, 59, 999);
      query.checkInTime = { $gte: start, $lte: end };
    } else if (month) {
      const [year, monthNum] = month.split('-').map(Number);
      const start = new Date(year, monthNum - 1, 1);
      const end = new Date(year, monthNum, 0, 23, 59, 59, 999);
      query.checkInTime = { $gte: start, $lte: end };
    }

    const records = await Attendance.find(query).sort({ checkInTime: -1 });
    res.json({ success: true, data: records, count: records.length });
  } catch (error) {
    console.error('❌ Error fetching edited records:', error);
    res.status(500).json({ success: false, message: 'Error fetching edited records', error: error.message });
  }
};





exports.getBulkPayrollData = async (req, res) => {
  try {
    const t0 = Date.now();
    const { month } = req.query;

    const clientId = String(req.query.clientId || "").trim().toUpperCase();

if (!clientId) {
  return res.status(400).json({
    success: false,
    message: "clientId is required"
  });
}

    if (!month || !month.match(/^\d{4}-\d{2}$/)) {
      return res.status(400).json({ success: false, message: "Valid month required (YYYY-MM)" });
    }

    const parseJSONSafe = (val, fallback) => {
      if (!val) return fallback;
      if (typeof val === "object") return val;
      try { return JSON.parse(val); } catch { return fallback; }
    };

    const body = req.body || {};
    const query = req.query || {};

    const manualDeductionMap = parseJSONSafe(body.manualDeductionMap || query.manualDeductionMap, {});
    const otAppliedMap = parseJSONSafe(body.otAppliedMap || query.otAppliedMap, {});
    const selectedOTEmployeesRaw = parseJSONSafe(body.selectedOTEmployees || query.selectedOTEmployees, []);
    const otStatusMap = parseJSONSafe(body.otStatusMap || query.otStatusMap, {});
    const otMultiplierMap = parseJSONSafe(body.otMultiplierMap || query.otMultiplierMap, {});
    const statusMap = parseJSONSafe(body.statusMap || query.statusMap, {});
    const statusTimeMap = parseJSONSafe(body.statusTimeMap || query.statusTimeMap, {});

    const slim = String(query.slim) === "1" || body.slim === true || body.slim === "1";

    const selectedOTSet = new Set(
      (Array.isArray(selectedOTEmployeesRaw) ? selectedOTEmployeesRaw : []).map(String)
    );

    const [year, monthNum] = month.split("-").map(Number);
    const IST_MS = 330 * 60 * 1000;

    const toDateKey = (date) => {
      const t = new Date(date).getTime();
      if (isNaN(t)) return "";
      return new Date(t + IST_MS).toISOString().slice(0, 10);
    };
    const addDaysKey = (key, n) => {
      const [y, m, d] = key.split("-").map(Number);
      return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
    };

    const todayKey = toDateKey(Date.now());
    const startDate = new Date(Date.UTC(year, monthNum - 1, 1) - IST_MS);
    const endDate = new Date(Date.UTC(year, monthNum, 1) - IST_MS - 1);
    const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();

    const EMP_FIELDS = "employeeId name department role designation joinDate joiningDate salaryPerMonth originalSalary salaryIncrements shiftHours weekOffDay weekOffPerMonth weekOffType bankAccount bankAccountNo panCard panNumber pfNumber pfNo uanNumber uanNo esicNumber esicNo branch basicPay hra conveyanceAllowance medicalAllowance performanceAllowance specialAllowance gmc gmcAmount ptax profTax otherDeductions status isActive isHidden hidden shiftType shiftStart shiftEnd";
    const ATT_FIELDS = "employeeId date checkInTime checkOutTime totalHours workingHours hours reason onsite";

    const Employee = require("../models/Employee");
    const Attendance = require("../models/Attendance");
    const Leave = require("../models/Leave");
    const Holiday = require("../models/Holiday");
    const AttendanceSummary = require("../models/AttendanceSummary");
    const WeekOff = require("../models/WeekOff");
    const Shift = require("../models/Shift");

    let OTClaim;
    for (const name of ["ClaimedOT", "OTClaim", "ClaimedOt"]) {
      try { OTClaim = require(`../models/${name}`); if (OTClaim) break; } catch (e) { }
    }

const empQuery = Employee.find({ clientId });    empQuery.select(EMP_FIELDS);
    const attQuery = Attendance.find({ checkInTime: { $gte: startDate, $lte: endDate } });
    attQuery.select(ATT_FIELDS);

    const tDb0 = Date.now();

    const allShifts = await Shift.find({
      $or: [
        { isMasterShift: true, isActive: true },
        { isMasterShift: false, isActive: true },
        { isMasterShift: { $exists: false } },
      ],
    }).select('employeeId isMasterShift isActive shiftType shiftName shiftCategory isBrakeShift timeSlots startTime endTime employeeAssignment selectedEmployees').lean();

    const [
      employees, attendanceRecords, leaves, holidays, summaries, compOffs, weekOffRecords, approvedOTClaims
    ] = await Promise.all([
      empQuery.lean(),
      attQuery.lean(),
      Leave.find({
        status: "approved",
        $or: [
          { startDate: { $regex: `^${month}` } },
          { endDate: { $regex: `^${month}` } }
        ]
      }).select("employeeId startDate endDate leaveType reason status").lean(),
      Holiday.find({
        isActive: { $ne: false },
        $or: [
          { fromDate: { $regex: `^${month}` } },
          { toDate: { $regex: `^${month}` } }
        ]
      }).select("name fromDate toDate type departments department isActive").lean(),
      // ✅ IMPORTANT: statusUpdatedAt, isProcessed bhi fetch karo
      AttendanceSummary.find({ month }).select("employeeId month paymentStatus isProcessed isProceeded overTimeHours role fullDayNotWorking statusUpdatedAt updatedAt").lean(),
      (async () => {
        try {
          const CompOff = require("../models/CompOff");
          return await CompOff.find({ status: "approved", workDate: { $regex: `^${month}` } }).select("employeeId workDate count reason").lean();
        } catch (e) { return []; }
      })(),
      WeekOff.find().sort({ createdAt: -1 }).lean(),
      (async () => {
        if (!OTClaim) return [];
        const statusQ = { $regex: /^approved$/i };
        try {
          const from = new Date(startDate.getTime() - 2 * 86400000);
          const to = new Date(endDate.getTime() + 2 * 86400000);
          const rows = await OTClaim.find({ status: statusQ, date: { $gte: from, $lte: to } }).lean();
          if (rows.length > 0) return rows;
        } catch (e) { }
        return OTClaim.find({ status: statusQ }).lean();
      })()
    ]);
    const dbMs = Date.now() - tDb0;

    const formatDateLocal = toDateKey;
    const isEmployeeHidden = (emp) => {
      if (!emp) return false;
      const status = String(emp.status || "").toLowerCase().trim();
      if (status === "inactive" || status === "hidden") return true;
      if (emp.isActive === false || emp.isHidden === true || emp.hidden === true) return true;
      return false;
    };

    const WEEK_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const DAY_MAP = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };

    const resolveDayName = (dayName) => {
      if (!dayName) return "";
      if (dayName.length === 3) return WEEK_DAYS.find((d) => d.startsWith(dayName)) || dayName;
      return dayName;
    };

    const generateWeeklyDates = (yearVal, monthVal, dayName) => {
      const daysInM = new Date(yearVal, monthVal, 0).getDate();
      const targetDay = DAY_MAP[resolveDayName(dayName)];
      if (targetDay === undefined) return [];
      const dates = [];
      for (let day = 1; day <= daysInM; day++) {
        const d = new Date(yearVal, monthVal - 1, day);
        if (d.getDay() === targetDay) {
          dates.push(`${yearVal}-${String(monthVal).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
        }
      }
      return dates;
    };

    const calculateWeekOffDatesFromRecord = (record, targetMonth) => {
      const [y, m] = targetMonth.split("-").map(Number);
      const daysInM = new Date(y, m, 0).getDate();
      const dates = [];
      const pushDate = (day) => {
        if (day >= 1 && day <= daysInM) dates.push(`${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
      };

      const hasSpecificMonths = Array.isArray(record.selectedMonths) && record.selectedMonths.length > 0;
      if (hasSpecificMonths && !record.selectedMonths.includes(targetMonth)) {
        if (Array.isArray(record.specificDates)) return record.specificDates.filter((d) => d.startsWith(targetMonth));
        return [];
      }

      const selectionMode = record.selectionMode || "weekly";
      if (selectionMode === "weekly" && Array.isArray(record.weekOffDays)) {
        record.weekOffDays.forEach((dayName) => {
          const targetDay = DAY_MAP[resolveDayName(dayName)];
          if (targetDay === undefined) return;
          for (let day = 1; day <= daysInM; day++) {
            const d = new Date(y, m - 1, day);
            if (d.getDay() === targetDay) pushDate(day);
          }
        });
      }
      if (selectionMode === "weekwise" && Array.isArray(record.weekwiseSelection)) {
        record.weekwiseSelection.forEach(({ week, day }) => {
          const targetDay = DAY_MAP[resolveDayName(day)];
          if (targetDay === undefined) return;
          const firstDayOfMonth = new Date(y, m - 1, 1);
          const offset = (targetDay - firstDayOfMonth.getDay() + 7) % 7;
          pushDate(1 + offset + (week - 1) * 7);
        });
      }
      if (selectionMode === "monthly" && Array.isArray(record.monthlyPattern)) {
        record.monthlyPattern.forEach(({ occurrence, day }) => {
          const targetDay = DAY_MAP[resolveDayName(day)];
          if (targetDay === undefined) return;
          const matching = [];
          for (let d = 1; d <= daysInM; d++) {
            if (new Date(y, m - 1, d).getDay() === targetDay) matching.push(d);
          }
          const occMap = { "1st": 1, "2nd": 2, "3rd": 3, "4th": 4, last: -1 };
          const occ = occMap[occurrence];
          if (occ === -1) pushDate(matching[matching.length - 1]);
          else if (occ && matching[occ - 1]) pushDate(matching[occ - 1]);
        });
      }
      if (Array.isArray(record.specificDates)) {
        record.specificDates.forEach((d) => { if (d.startsWith(targetMonth)) dates.push(d); });
      }
      return Array.from(new Set(dates)).sort();
    };

    const weekOffDatesMap = {};
    employees.forEach(emp => {
      const empId = String(emp.employeeId);
      const fallbackWeekOffDay = emp.weekOffDay || "Sunday";
      const specific = weekOffRecords.find((rec) => !rec.selectAllEmployees && rec.selectedEmployees?.some((e) => String(e.employeeId) === empId));
      const record = specific || weekOffRecords.find((rec) => rec.selectAllEmployees === true);
      let dates = [];
      if (record) dates = calculateWeekOffDatesFromRecord(record, month);
      if (!dates || dates.length === 0) dates = generateWeeklyDates(year, monthNum, fallbackWeekOffDay);
      weekOffDatesMap[emp.employeeId] = dates;
    });

    const holidayApplies = (h, dept) => {
      let depts = [];
      if (Array.isArray(h.departments) && h.departments.length > 0) depts = h.departments;
      else if (h.department && h.department !== "All" && h.department !== "All Departments") {
        depts = h.department.split(",").map((d) => d.trim()).filter(Boolean);
      }
      if (depts.length === 0) return true;
      if (depts.some((d) => d.toLowerCase() === "all" || d.toLowerCase() === "all departments")) return true;
      if (!dept) return true;
      return depts.some((d) => d.toLowerCase().trim() === String(dept).toLowerCase().trim());
    };

    const attendanceByEmp = {};
    attendanceRecords.forEach(rec => {
      if (!rec.employeeId || !rec.checkInTime) return;
      const dateKey = formatDateLocal(rec.checkInTime);
      (attendanceByEmp[rec.employeeId] ??= {});
      (attendanceByEmp[rec.employeeId][dateKey] ??= []).push(rec);
    });

    const leavesByEmployee = {};
    leaves.forEach(leave => {
      if (!leave.employeeId) return;
      if (!leavesByEmployee[leave.employeeId]) leavesByEmployee[leave.employeeId] = [];
      leavesByEmployee[leave.employeeId].push(leave);
    });

    const compOffsByEmployee = {};
    compOffs.forEach(co => {
      if (!co.employeeId) return;
      if (!compOffsByEmployee[co.employeeId]) compOffsByEmployee[co.employeeId] = [];
      compOffsByEmployee[co.employeeId].push(co);
    });

    const approvedOTMap = {};
    const monthClaims = approvedOTClaims.filter(c => c.employeeId && c.date && formatDateLocal(c.date).startsWith(month));
    monthClaims.forEach(claim => {
      if (!approvedOTMap[claim.employeeId]) {
        approvedOTMap[claim.employeeId] = { totalOTHours: 0, totalOTAmount: 0 };
      }
      approvedOTMap[claim.employeeId].totalOTHours += claim.otHours || 0;
      approvedOTMap[claim.employeeId].totalOTAmount += claim.otAmount || 0;
    });

    // ✅ CRITICAL FIX: summaryMap with 3 keys (raw, upper, lower)
    const summaryMap = {};
    summaries.forEach(s => {
      if (s.employeeId) {
        const raw = String(s.employeeId).trim();
        summaryMap[raw] = s;
        summaryMap[raw.toUpperCase()] = s;
        summaryMap[raw.toLowerCase()] = s;
      }
    });

    // ✅ CRITICAL FIX: statusMap bhi 3 keys ke saath
    const normalizedStatusMap = {};
    Object.entries(statusMap || {}).forEach(([k, v]) => {
      const key = String(k).trim();
      normalizedStatusMap[key] = v;
      normalizedStatusMap[key.toUpperCase()] = v;
      normalizedStatusMap[key.toLowerCase()] = v;
    });

    const cardRecords = [];
    const currentYear = Number(todayKey.slice(0, 4));
    const currentMonth = Number(todayKey.slice(5, 7));
    const isHistorical = year < currentYear || (year === currentYear && monthNum < currentMonth);
    const isCurrent = year === currentYear && monthNum === currentMonth;
    const monthPrefix = `${year}-${String(monthNum).padStart(2, "0")}`;

    const employeesForMonth = employees.filter((emp) => {
      const jdRaw = emp.joinDate || emp.joiningDate;
      if (!jdRaw) return true;
      const jk = formatDateLocal(jdRaw);
      if (!jk) return true;
      const jy = Number(jk.slice(0, 4)), jm = Number(jk.slice(5, 7));
      return !(jy > year || (jy === year && jm > monthNum));
    });

    // ==========================================
    // ✅ EXACT SUMMARY LOGIC: SHIFT ENGINE
    // ==========================================
    const masterShiftMap = new Map();
    const shiftMap = {};
    allShifts.forEach((s) => {
      if (s.isMasterShift) {
        if (s.shiftType) masterShiftMap.set(String(s.shiftType).trim().toUpperCase(), s);
        return;
      }
      if (s.employeeId) shiftMap[s.employeeId] = s;
    });
    allShifts.forEach((s) => {
      if (s.isMasterShift) return;
      if (s.employeeAssignment?.employeeId) {
        const id = s.employeeAssignment.employeeId;
        if (!shiftMap[id] || s.isActive || !shiftMap[id].employeeAssignment) shiftMap[id] = s;
      }
      const addEmp = (emp) => {
        const id = typeof emp === 'object' ? emp.employeeId : emp;
        if (id) shiftMap[id] = s;
      };
      s.employeeAssignment?.selectedEmployees?.forEach(addEmp);
      s.selectedEmployees?.forEach(addEmp);
    });

    const empMap = Object.fromEntries(employees.map(e => [e.employeeId, e]));
    const todayISTKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const currentMonthIST = todayISTKey.slice(0, 7);
    const defaultDateKeyForMonth = month === currentMonthIST ? todayISTKey : `${month}-01`;

    const timingCache = {};
    const getShiftTimings = (employeeId, dateKey = null) => {
      const effectiveDateKey = (typeof dateKey === 'string' && dateKey.length >= 10) ? dateKey.slice(0, 10) : defaultDateKeyForMonth;
      const dayNum = parseInt(effectiveDateKey.slice(8, 10), 10) || 1;
      const weekNum = Math.min(5, Math.ceil(dayNum / 7));

      const emp = empMap[employeeId];
      const assignment = shiftMap[employeeId];
      const ea = assignment?.employeeAssignment || {};
      const resolved = resolveAssignmentForDateGlobal(assignment, effectiveDateKey);
      const assignmentMode = resolved.mode || 'standard';

      const cacheKey = `${employeeId}:${effectiveDateKey}`;
      if (timingCache[cacheKey]) return timingCache[cacheKey];

      let start = null, end = null, shiftType = null;

      const weekShift = (resolved.active && assignmentMode === 'weekly' && Array.isArray(resolved.weekwiseShifts))
        ? resolved.weekwiseShifts.find(w => Number(w.week) === weekNum && w.shiftType)
        : null;

      if (weekShift) {
        shiftType = String(weekShift.shiftType).trim().toUpperCase();
        const wMaster = masterShiftMap.get(shiftType);
        const parsed = parseTimeRangePartsGlobal(weekShift.timeRange, wMaster);
        start = parsed.startTime;
        end = parsed.endTime;
      } else if (assignment && resolved.active) {
        shiftType = resolved.shiftType || assignment.shiftType || ea.shiftType;
        const bMaster = shiftType ? masterShiftMap.get(String(shiftType).trim().toUpperCase()) : null;
        if (resolved.timeRange) {
          const parsed = parseTimeRangePartsGlobal(resolved.timeRange, bMaster || assignment);
          start = parsed.startTime;
          end = parsed.endTime;
        } else if (ea.startTime && ea.endTime) {
          start = String(ea.startTime).trim();
          end = String(ea.endTime).trim();
        } else if (ea.selectedTimeRange) {
          const parsed = parseTimeRangePartsGlobal(ea.selectedTimeRange, bMaster || assignment);
          start = parsed.startTime;
          end = parsed.endTime;
        } else if (assignment.startTime && assignment.endTime) {
          start = String(assignment.startTime).trim();
          end = String(assignment.endTime).trim();
        } else if (bMaster) {
          const parsed = parseTimeRangePartsGlobal(null, bMaster);
          start = parsed.startTime;
          end = parsed.endTime;
        }
      }

      if (!shiftType && emp?.shiftType) shiftType = emp.shiftType;
      if ((!start || !end) && shiftType) {
        const mShift = masterShiftMap.get(String(shiftType).trim().toUpperCase());
        if (mShift) {
          const parsed = parseTimeRangePartsGlobal(null, mShift);
          start = start || parsed.startTime;
          end = end || parsed.endTime;
        }
      }
      if ((!start || !end) && shiftType && HARDCODED_SHIFT_TIMES_GLOBAL[shiftType]) {
        start = HARDCODED_SHIFT_TIMES_GLOBAL[shiftType].start;
        end = HARDCODED_SHIFT_TIMES_GLOBAL[shiftType].end;
      }
      if (!start && emp?.shiftStart) start = emp.shiftStart;
      if (!end && emp?.shiftEnd) end = emp.shiftEnd;
      if (!start) start = '09:00';
      if (!end) end = '18:00';

      const st = parseHMGlobal(start) || { h: 9, m: 0 };
      const en = parseHMGlobal(end) || { h: 18, m: 0 };
      const result = {
        start: `${String(st.h).padStart(2, '0')}:${String(st.m).padStart(2, '0')}`,
        end: `${String(en.h).padStart(2, '0')}:${String(en.m).padStart(2, '0')}`,
        startHour: st.h, startMinute: st.m, endHour: en.h, endMinute: en.m,
        shiftType,
        assignmentMode,
        weekNum,
      };
      timingCache[cacheKey] = result;
      return result;
    };

    const hoursCache = {};
    const getShiftHours = (employeeId, dateKey = null) => {
      const effectiveDateKey = (typeof dateKey === 'string' && dateKey.length >= 10) ? dateKey.slice(0, 10) : defaultDateKeyForMonth;
      const cacheKey = `${employeeId}:${effectiveDateKey}`;
      if (hoursCache[cacheKey] !== undefined) return hoursCache[cacheKey];
      const t = getShiftTimings(employeeId, effectiveDateKey);
      let sm = t.startHour * 60 + t.startMinute;
      let em = t.endHour * 60 + t.endMinute;
      if (em <= sm) em += 1440;
      const h = (em - sm) / 60;
      const out = (h > 0 && h < 24) ? +h.toFixed(2) : (empMap[employeeId]?.shiftHours > 0 ? empMap[employeeId].shiftHours : 9);
      hoursCache[cacheKey] = out;
      return out;
    };
    // ==========================================

    employeesForMonth.forEach((emp) => {
      const cleanId = String(emp.employeeId || "").trim();
      const upperId = cleanId.toUpperCase();
      const lowerId = cleanId.toLowerCase();

      // ✅ CRITICAL FIX: 3-key lookup
      const summary = summaryMap[cleanId] || summaryMap[upperId] || summaryMap[lowerId] || {};

      const shiftHours = getShiftHours(emp.employeeId);
      const dailyRecords = attendanceByEmp[emp.employeeId] || {};

      let salaryForMonth = emp.salaryPerMonth || 0;
      const activeIncrements = (emp.salaryIncrements || []).filter(inc => inc.isActive !== false);

      if (activeIncrements.length > 0) {
        const targetMonthStr = month;
        const applicableIncrements = activeIncrements
          .filter(inc => {
            if (!inc.effectiveFrom) return false;
            const incMonthStr = formatDateLocal(inc.effectiveFrom).slice(0, 7);
            return incMonthStr <= targetMonthStr;
          })
          .sort((a, b) => new Date(b.effectiveFrom) - new Date(a.effectiveFrom));

        if (applicableIncrements.length > 0) {
          salaryForMonth = applicableIncrements[0].newSalaryPerMonth ?? emp.salaryPerMonth ?? 0;
        } else {
          const earliest = [...activeIncrements].sort(
            (a, b) => new Date(a.effectiveFrom) - new Date(b.effectiveFrom)
          )[0];
          salaryForMonth = earliest.oldSalaryPerMonth ?? 0;
        }
      }

      const dailyRate = daysInMonth > 0 ? salaryForMonth / daysInMonth : 0;

      const empLeaves = leavesByEmployee[emp.employeeId] || [];
      const isLeaveDay = (dk) =>
        empLeaves.some((lv) => dk >= formatDateLocal(lv.startDate) && dk <= formatDateLocal(lv.endDate));

      let presentDays = 0, halfDays = 0, totalWorkingDays = 0, lateDays = 0;
      let totalOT = 0;

      for (const dateKey in dailyRecords) {
        if (!dateKey.startsWith(monthPrefix)) continue;

        const recs = dailyRecords[dateKey];
        const dayTimings = getShiftTimings(emp.employeeId, dateKey);
        const dayShiftHrs = getShiftHours(emp.employeeId, dateKey);

        let maxHours = 0, bestRec = recs[0];
        for (const r of recs) {
          const h = r.totalHours || r.hours || 0;
          if (h >= maxHours) { maxHours = h; bestRec = r; }
        }

        const type = calculateShiftDayType(maxHours, dayShiftHrs);

        if (type === "full") {
          presentDays++;
          totalWorkingDays += 1;
        } else if (type === "half") {
          halfDays++;
          totalWorkingDays += 0.5;
        }

        if (bestRec?.checkInTime) {
          const checkIn = new Date(bestRec.checkInTime);
          const shiftStart = new Date(checkIn);
          shiftStart.setHours(dayTimings.startHour, dayTimings.startMinute, 0, 0);

          const graceTime = new Date(shiftStart.getTime() + 5 * 60000);
          if (checkIn > graceTime) {
            lateDays++;
          }
        }

        const ot = maxHours - dayShiftHrs;
        if (ot > 0.5) totalOT += ot;
      }

      const employeeCompOffs = compOffsByEmployee[emp.employeeId] || [];
      const totalCompOffDays = employeeCompOffs.reduce((s, co) => s + (co.count || 1), 0);

      let rawUsedWeekOffs = 0, workedOnWeekOff = 0;
      const weekOffDates = weekOffDatesMap[emp.employeeId] || [];
      const weekOffSet = new Set(weekOffDates);

      Array.from(weekOffSet).forEach((dk) => {
        if (!dk.startsWith(monthPrefix)) return;
        const dayRecs = dailyRecords[dk] || [];
        const hrs = dayRecs.reduce((s, r) => s + (r.totalHours || r.hours || 0), 0);

        if (isLeaveDay(dk)) rawUsedWeekOffs++;
        else if (hrs > 0) workedOnWeekOff++;
        else rawUsedWeekOffs++;
      });

      const weekOffDatesInMonth = Array.from(weekOffSet).filter((dk) => dk.startsWith(monthPrefix)).length;
      const weekOffCap = weekOffDatesInMonth > 0 ? weekOffDatesInMonth : (emp.weekOffPerMonth || 4);

      const earnedWeekOffs = Math.min(
        Math.floor(totalWorkingDays / (weekOffCap === 5 ? 4 : 5)),
        weekOffCap
      );
      const usedWeekOffs = Math.min(rawUsedWeekOffs, earnedWeekOffs);
      const unearnedAbsentDays = Math.max(0, rawUsedWeekOffs - earnedWeekOffs);

      let holidayCount = 0;
      (holidays || []).forEach((h) => {
        if (h.isActive === false) return;
        if (!holidayApplies(h, emp.department)) return;
        if (!h.fromDate || !h.toDate) return;
        const endKey = String(h.toDate).slice(0, 10);
        let dk = String(h.fromDate).slice(0, 10);
        for (let guard = 0; dk <= endKey && guard < 400; guard++, dk = addDaysKey(dk, 1)) {
          if (!dk.startsWith(monthPrefix)) continue;
          if (dk > todayKey) continue;
          if (dailyRecords[dk]?.length > 0) continue;
          if (weekOffSet.has(dk)) continue;
          if (isLeaveDay(dk)) continue;
          holidayCount++;
        }
      });

      const holidayList = (holidays || [])
        .filter((h) => h.isActive !== false && holidayApplies(h, emp.department))
        .map((h) => ({
          name: h.name, fromDate: h.fromDate, toDate: h.toDate, type: h.type,
          departments: Array.isArray(h.departments) && h.departments.length > 0
            ? h.departments
            : (h.department ? h.department.split(",").map((d) => d.trim()).filter(Boolean) : ["All"]),
        }));

      const payablePresentDays = presentDays + (halfDays * 0.5);

      let calculatedSalary = 0;
      if (salaryForMonth > 0 && daysInMonth > 0) {
        if (presentDays === 0 && halfDays === 0 && usedWeekOffs === 0 && totalCompOffDays === 0 && holidayCount === 0) {
          calculatedSalary = 0;
        } else {
          const effectivePaidDaysRaw = payablePresentDays + usedWeekOffs + totalCompOffDays + holidayCount;
          calculatedSalary = Math.min(effectivePaidDaysRaw, daysInMonth) * dailyRate;
        }
      }
      const baseCalculatedSalary = Math.round(calculatedSalary);

      let totalOTHours = Number(summary.overTimeHours) || 0;
      if (totalOTHours === 0 && totalOT > 0) totalOTHours = totalOT;
      totalOTHours = Number(totalOTHours.toFixed(2));

      const approvedOTData = approvedOTMap[emp.employeeId] || { totalOTAmount: 0, totalOTHours: 0 };
      const approvedOTAmount = approvedOTData.totalOTAmount || 0;
      const approvedOTHours = approvedOTData.totalOTHours || 0;
      const dashboardOTHours = otAppliedMap[emp.employeeId] !== undefined ? otAppliedMap[emp.employeeId] : null;

      const otRatePerHour = shiftHours > 0 ? dailyRate / shiftHours : 0;
      let finalOTAmount = 0;
      let otSource = "none";

      if (approvedOTAmount > 0) {
        finalOTAmount = approvedOTAmount;
        otSource = "approved";
      } else if (dashboardOTHours !== null && dashboardOTHours > 0) {
        finalOTAmount = dashboardOTHours * otRatePerHour * 2;
        otSource = "dashboard";
      } else {
        const isApprovedInOTPage = otStatusMap[emp.employeeId] === "approved";
        if (totalOTHours > 0 && (selectedOTSet.has(String(emp.employeeId)) || isApprovedInOTPage)) {
          const multiplier = Number(otMultiplierMap[emp.employeeId]) || 2;
          finalOTAmount = totalOTHours * otRatePerHour * multiplier;
          otSource = "manual";
        }
      }

      const manualEntry = manualDeductionMap[emp.employeeId] || { amount: 0, reason: "" };
      const manualDeductionAmount = Number(manualEntry.amount) || 0;
      const manualDeductionReason = manualEntry.reason || "";

      const finalPay = Math.max(0, Math.round(baseCalculatedSalary + finalOTAmount - manualDeductionAmount));

      // ✅ CRITICAL FIX: paymentStatus resolution (DB priority, 3-key lookup)
      const cachedStatus = normalizedStatusMap[cleanId] || normalizedStatusMap[upperId] || normalizedStatusMap[lowerId];

      // Priority: summary (DB) → cachedStatus → "Pending"
      // ✅ NEVER fallback to "Pending" if DB has status
      let paymentStatus = summary.paymentStatus || cachedStatus || "Pending";

      // ✅ Extra safety: agar summary mein isProcessed true hai, toh Paid force karo
      if (summary.isProcessed === true && paymentStatus !== "Paid") {
        paymentStatus = "Paid";
      }

      const statusUpdatedAt =
        summary.statusUpdatedAt || summary.updatedAt ||
        statusTimeMap[emp.employeeId] || statusTimeMap[cleanId] || statusTimeMap[upperId] || statusTimeMap[lowerId] || null;

      const lopDays = Math.max(0, daysInMonth - (payablePresentDays + usedWeekOffs + totalCompOffDays + holidayCount));
      const lopAmount = Math.round(lopDays * dailyRate);

      const halfDayDeduction = Math.round(halfDays * 0.5 * dailyRate);

      const gmcAmount = emp.gmc || emp.gmcAmount || 0;
      const profTax = emp.ptax || emp.profTax || 0;
      const otherDeductions = emp.otherDeductions || 0;

      const holidayAmount = Math.round(holidayCount * dailyRate);
      const compOffAmount = Math.round(totalCompOffDays * dailyRate);
      const designation = summary.role || emp.role || emp.designation || "";

      cardRecords.push({
        employeeId: emp.employeeId,
        name: emp.name,
        department: emp.department || "Other",
        designation,
        role: designation,
        month,

        presentDays,
        halfDayWorking: halfDays,
        workingDays: totalWorkingDays,
        totalWorkingDays,
        lateDays,
        fullDayNotWorking: summary.fullDayNotWorking ?? 0,
        overTimeHours: totalOTHours,
        totalOtHours: totalOTHours,
        otHours: totalOTHours,

        earnedWeekOffs,
        usedWeekOffs,
        unearnedAbsentDays,
        weekOffs: usedWeekOffs,
        workedOnWeekOff,
        carryForwardWeekOffs: workedOnWeekOff,

        holidayCount,
        holidayAmount,
        holidayList,
        compOffDays: totalCompOffDays,
        compOffAmount,

        salaryPerMonth: salaryForMonth,
        currentSalary: emp.salaryPerMonth || 0,
        originalSalary: emp.originalSalary || emp.salaryPerMonth || 0,
        salaryPerDay: dailyRate,
        calculatedSalary: baseCalculatedSalary,
        baseCalculatedSalary,

        shiftHours,
        hourlyRate: otRatePerHour,
        otAmount: Math.round(finalOTAmount),
        finalOTAmount: Math.round(finalOTAmount),
        hasApprovedOT: approvedOTAmount > 0,
        approvedOTAmount,
        approvedOTHours,
        dashboardOTHours,
        otAppliedHours: dashboardOTHours,
        otSource,
        finalPay,

        manualDeduction: manualDeductionAmount,
        manualDeductionReason,

        lopDays,
        lopAmount,
        halfDayDeduction,
        gmcAmount,
        profTax,
        otherDeductions,
        deductions: lopAmount + halfDayDeduction + gmcAmount + profTax + otherDeductions + manualDeductionAmount,

        basicPay: emp.basicPay || 0,
        hra: emp.hra || 0,
        conveyanceAllowance: emp.conveyanceAllowance || 0,
        medicalAllowance: emp.medicalAllowance || 0,
        performanceAllowance: emp.performanceAllowance || 0,
        specialAllowance: emp.specialAllowance || 0,

        paymentStatus,
        statusUpdatedAt,
        // ✅ REMOVED: isProcessed: paymentStatus === "Paid",
        // ✅ DB se hi lo — jo DB me hai wahi, fallback false NAHI
        isProceeded: summary.isProceeded,
        isInactive: isEmployeeHidden(emp),
        monthDays: daysInMonth,
        isHistoricalMonth: isHistorical,
        isCurrentMonth: isCurrent,

        invoiceUrl: `${req.protocol}://${req.get('host')}/api/attendancesummary/download-invoice/${emp.employeeId}?month=${month}`
      });
    });

    const buildCardStats = (mode = "all") => {
      const activeList = cardRecords.filter((r) => !r.isInactive);
      const inactiveList = cardRecords.filter((r) => r.isInactive);
      const scopedList = mode === "active" ? activeList : mode === "inactive" ? inactiveList : cardRecords;

      const sum = (arr, key) => arr.reduce((s, e) => s + (e[key] || 0), 0);
      const processedList = scopedList.filter((r) => r.paymentStatus === "Paid");
      const pendingList = scopedList.filter((r) => r.paymentStatus === "Pending");

      const totalGrossPayroll = sum(scopedList, "finalPay");
      const totalPaidAmount = sum(processedList, "finalPay");
      const totalPendingAmount = sum(pendingList, "finalPay");

      const total = scopedList.length;
      const completedIds = new Set(processedList.map((e) => e.employeeId));
      const notStartedList = scopedList.filter(
        (e) => !completedIds.has(e.employeeId) && ((e.finalPay || 0) === 0 || (e.presentDays || 0) === 0)
      );
      const notStartedIds = new Set(notStartedList.map((e) => e.employeeId));
      const delayedList = scopedList.filter(
        (e) => !completedIds.has(e.employeeId) && !notStartedIds.has(e.employeeId) &&
          ((e.manualDeduction || 0) > 0 || (e.lopDays || 0) >= 5)
      );
      const delayedIds = new Set(delayedList.map((e) => e.employeeId));
      const inProgressList = scopedList.filter(
        (e) => !completedIds.has(e.employeeId) && !notStartedIds.has(e.employeeId) && !delayedIds.has(e.employeeId)
      );
      const pct = (n) => (total > 0 ? ((n / total) * 100).toFixed(1) : "0.0");

      const statusAnalytics = {
        total,
        completed: processedList.length, completedPct: pct(processedList.length),
        inProgress: inProgressList.length, inProgressPct: pct(inProgressList.length),
        delayed: delayedList.length, delayedPct: pct(delayedList.length),
        notStarted: notStartedList.length, notStartedPct: pct(notStartedList.length),
      };

      const deptMap = {};
      scopedList.forEach((emp) => {
        const dept = emp.department || "General";
        if (!deptMap[dept]) deptMap[dept] = { name: dept, budget: 0, spent: 0, count: 0, paidCount: 0 };
        deptMap[dept].budget += emp.finalPay || 0;
        deptMap[dept].count += 1;
        if (emp.paymentStatus === "Paid") {
          deptMap[dept].spent += emp.finalPay || 0;
          deptMap[dept].paidCount += 1;
        }
      });
      const deptList = Object.values(deptMap).sort((a, b) => b.budget - a.budget);

      const totalBasic = sum(scopedList, "basicPay");
      const totalHra = sum(scopedList, "hra");
      const totalConveyance = sum(scopedList, "conveyanceAllowance");
      const totalMedical = sum(scopedList, "medicalAllowance");
      const totalPerformance = sum(scopedList, "performanceAllowance");
      const totalSpecial = sum(scopedList, "specialAllowance");
      const totalAllowances = totalConveyance + totalMedical + totalPerformance + totalSpecial;
      const totalHolidayAmount = sum(scopedList, "holidayAmount");
      const totalOT = sum(scopedList, "otAmount");
      const totalCompOffAmount = sum(scopedList, "compOffAmount");

      const totalOvertimeHrs = sum(scopedList, "totalOtHours");
      const otHrs = Math.floor(totalOvertimeHrs);
      const otMins = Math.round((totalOvertimeHrs % 1) * 60);

      return {
        totalEmployees: total,
        activeEmployees: activeList.length,
        inactiveEmployees: inactiveList.length,
        allEmployees: cardRecords.length,
        processedCount: processedList.length,
        pendingCount: pendingList.length,
        totalGrossPayroll,
        totalNetPay: totalGrossPayroll,
        totalPaidAmount,
        totalPendingAmount,
        totalDeductions: sum(scopedList, "deductions"),
        totalAssignedSalary: Math.round(sum(scopedList, "salaryPerMonth")),
        budgetUtilization: totalGrossPayroll > 0 ? ((totalPaidAmount / totalGrossPayroll) * 100).toFixed(1) : "0.0",

        stats: {
          totalEmployees: total,
          avgWorkDays: total > 0 ? +(sum(scopedList, "workingDays") / total).toFixed(1) : 0,
          totalLateDays: sum(scopedList, "lateDays"),
          totalOvertime: `${otHrs}h ${otMins}m`,
        },

        statusAnalytics,
        departmentBarData: deptList.slice(0, 6),
        progressItems: deptList.slice(0, 8).map((d) => ({
          name: d.name,
          progress: d.budget > 0
            ? Math.min(100, Math.round((d.spent / d.budget) * 100))
            : d.paidCount === d.count && d.count > 0 ? 100 : 0,
        })),
        totals: {
          totalBasic, totalHra, totalConveyance, totalMedical, totalPerformance, totalSpecial, totalAllowances,
          totalHolidayAmount, totalOT,
          totalCompOffDays: sum(scopedList, "compOffDays"),
          totalCompOffAmount,
          totalLOP: sum(scopedList, "lopAmount"),
          totalHalfDayDed: sum(scopedList, "halfDayDeduction"),
          totalGMC: sum(scopedList, "gmcAmount"),
          totalProfTax: sum(scopedList, "profTax"),
          totalOtherDed: sum(scopedList, "otherDeductions"),
          totalManualDeduction: sum(scopedList, "manualDeduction"),
          totalPresentDays: sum(scopedList, "presentDays"),
          totalLeavesDays: scopedList.reduce((s, e) => s + (e.halfDayWorking || 0) * 0.5, 0),
          totalWeekoffs: sum(scopedList, "weekOffs"),
          totalOTHours: sum(scopedList, "totalOtHours"),
          totalFinalPay: totalGrossPayroll,
          grandGross: totalBasic + totalHra + totalAllowances + totalHolidayAmount + totalOT + totalCompOffAmount,
        }
      };
    };

    const cards = {
      active: buildCardStats("active"),
      inactive: buildCardStats("inactive"),
      all: buildCardStats("all"),
    };

    const totalMs = Date.now() - t0;
    const computeMs = totalMs - dbMs;
    res.set("Server-Timing", `db;dur=${dbMs}, compute;dur=${computeMs}, total;dur=${totalMs}`);

    const response = {
      success: true,
      month,
      daysInMonth,
      records: cardRecords,
      cards: { dashboard: cards.active, payrollPage: cards.all, ...cards },
      meta: {
        slim,
        timezone: "IST (forced in code)",
        todayKey,
        timingsMs: { db: dbMs, compute: computeMs, total: totalMs },
        otModelLoaded: !!OTClaim,
        approvedClaimsThisMonth: monthClaims.length,
        inputsReceived: {
          manualDeductions: Object.keys(manualDeductionMap).length,
          otApplied: Object.keys(otAppliedMap).length,
          statusOverrides: Object.keys(statusMap).length,
        },
      },
    };

    if (!slim) {
      response.data = {
        employees: employees.map(emp => {
          const cleanId = String(emp.employeeId || "").trim();
          const summary = summaryMap[cleanId] || summaryMap[cleanId.toUpperCase()] || summaryMap[cleanId.toLowerCase()] || {};
          return {
            _id: emp._id,
            employeeId: emp.employeeId,
            name: emp.name,
            department: emp.department || "",
            role: emp.role || emp.designation || "",
            designation: emp.designation || emp.role || "",
            joinDate: emp.joinDate || emp.joiningDate || "",
            salaryPerMonth: emp.salaryPerMonth || 0,
            originalSalary: emp.originalSalary || emp.salaryPerMonth || 0,
            shiftHours: emp.shiftHours || 9,
            weekOffDay: emp.weekOffDay || "Sunday",
            weekOffPerMonth: emp.weekOffPerMonth || 4,
            weekOffType: emp.weekOffType || "0+4",
            bankAccount: emp.bankAccount || emp.bankAccountNo || "",
            panCard: emp.panCard || emp.panNumber || "",
            pfNo: emp.pfNumber || emp.pfNo || "",
            uanNo: emp.uanNumber || emp.uanNo || "",
            esicNo: emp.esicNumber || emp.esicNo || "",
            branch: emp.branch || "",
            basicPay: emp.basicPay || 0,
            hra: emp.hra || 0,
            conveyanceAllowance: emp.conveyanceAllowance || 0,
            medicalAllowance: emp.medicalAllowance || 0,
            performanceAllowance: emp.performanceAllowance || 0,
            specialAllowance: emp.specialAllowance || 0,
            gmc: emp.gmc || emp.gmcAmount || 0,
            profTax: emp.ptax || emp.profTax || 0,
            otherDeductions: emp.otherDeductions || 0,
            status: emp.status || "active",
            isActive: emp.isActive !== false,
            isHidden: emp.isHidden,
            hidden: emp.hidden,
            salaryIncrements: emp.salaryIncrements || [],
            paymentStatus: summary.paymentStatus,
            // ✅ NEW: isProceeded DB se add karo
            isProceeded: summary.isProceeded,
            // ✅ NEW: statusUpdatedAt DB se add karo
            statusUpdatedAt: summary.statusUpdatedAt || summary.updatedAt || null,
            invoiceUrl: `${req.protocol}://${req.get('host')}/api/attendancesummary/download-invoice/${emp.employeeId}?month=${month}`,
          };
        }),
        attendanceByEmployee: attendanceByEmp,
        leavesByEmployee,
        compOffsByEmployee,
        weekOffDatesMap,
        summaryMap,
        holidays,
        shifts: []
      };
    }

    res.json(response);

  } catch (error) {
    console.error("❌ Bulk payroll error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ── Lightweight in-memory cache (no external dependency) ──
const summaryCache = (() => {
  const store = new Map();
  const DEFAULT_TTL = 60 * 1000; // 60 sec

  return {
    get(key) {
      const item = store.get(key);
      if (!item) return undefined;
      if (Date.now() > item.expiresAt) {
        store.delete(key);
        return undefined;
      }
      return item.value;
    },
    set(key, value, ttlMs = DEFAULT_TTL) {
      // prevent memory leak — cap size
      if (store.size > 500) {
        const firstKey = store.keys().next().value;
        store.delete(firstKey);
      }
      store.set(key, { value, expiresAt: Date.now() + ttlMs });
      return true;
    },
    del(key) { return store.delete(key); },
    flushAll() { store.clear(); },
  };
})();

const HARDCODED = {
  "A": { start: "07:00", end: "17:00" }, "B": { start: "10:00", end: "19:00" },
  "C": { start: "11:00", end: "20:00" }, "D": { start: "09:00", end: "21:00" },
  "E": { start: "07:00", end: "21:30" }, "F": { start: "06:30", end: "22:00" },
  "G": { start: "16:00", end: "23:00" }, "H": { start: "17:00", end: "22:00" },
  "I": { start: "18:00", end: "22:00" }, "J": { start: "10:00", end: "22:00" },
  "K": { start: "10:00", end: "21:30" }, "L": { start: "01:00", end: "12:00" },
  "M": { start: "08:00", end: "14:00" }, "N": { start: "18:00", end: "23:00" },
  "O": { start: "17:00", end: "23:00" }, "P": { start: "06:30", end: "17:00" },
  "S": { start: "06:30", end: "13:00" }, "BR": { start: "07:00", end: "21:30" },
};

const parseHM = (t) => {
  if (!t) return null;
  const m = String(t).trim().match(/(\d{1,2})[:.](\d{2})\s*(AM|PM|am|pm)?/i);
  if (!m) return null;
  let h = +m[1]; const mn = +m[2]; const ap = m[3]?.toUpperCase();
  if (ap === 'PM' && h < 12) h += 12;
  if (ap === 'AM' && h === 12) h = 0;
  return { h, m: mn };
};

exports.clearSummaryCache = () => summaryCache.flushAll();
exports.getSummaryPageData = async (req, res) => {
  const reqStart = process.hrtime.bigint();

  try {
    const {
      month, fromDate, toDate,
      page = 1, limit = 20,
      department, search,
      includePerformers = 'false',
    } = req.query;

    // CLIENT ID
    const clientId = String(req.query.clientId || "").trim().toUpperCase();

    if (!clientId) {
      return res.status(400).json({
        success: false,
        message: "clientId is required",
      });
    }

    const pageNum = Math.max(1, parseInt(page));
    const pageSize = Math.min(500, Math.max(1, parseInt(limit)));

    // Month resolution
    let targetMonth = month;

    if (!targetMonth && fromDate) {
      const d = new Date(fromDate);
      targetMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }

    if (!targetMonth) {
      const now = new Date();
      targetMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }

    const [year, monthNum] = targetMonth.split('-').map(Number);
    const monthStart = new Date(year, monthNum - 1, 1);
    const monthEnd = new Date(year, monthNum, 0, 23, 59, 59, 999);
    const rangeStart = fromDate ? new Date(fromDate) : monthStart;
    const rangeEnd = toDate ? new Date(toDate + 'T23:59:59.999Z') : monthEnd;

    // CACHE KEY WITH CLIENT ID
    const cacheKey = `summary:${clientId}:${targetMonth}:${rangeStart.toISOString()}:${rangeEnd.toISOString()}:${pageNum}:${pageSize}:${department || ''}:${search || ''}:${includePerformers}`;

    const cached = summaryCache.get(cacheKey);

    if (cached) {
      const elapsed = Number(process.hrtime.bigint() - reqStart) / 1e6;
      res.set('X-Cache', 'HIT');
      res.set('X-Response-Time', `${elapsed.toFixed(2)}ms`);
      return res.json(cached);
    }

    // Employee query
    const empFilter = {
      clientId,
      status: { $ne: 'inactive' }
    };

    if (department) empFilter.department = department;

    if (search) {
      empFilter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { employeeId: { $regex: search, $options: 'i' } },
      ];
    }

    const [totalEmployees, employees] = await Promise.all([
      Employee.countDocuments(empFilter),

      Employee.find(empFilter)
        .select('employeeId name department role designation shiftType shiftStart shiftEnd shiftHours weekOffDay')
        .skip((pageNum - 1) * pageSize)
        .limit(pageSize)
        .lean(),
    ]);

    const empIds = employees.map(e => e.employeeId);
    const empMap = Object.fromEntries(employees.map(e => [e.employeeId, e]));

    // Parallel fetch
    const [
      attendanceRecords,
      allShifts,
      leaves,
      holidays,
      summaries,
      regularizationRequests,
    ] = await Promise.all([

      Attendance.find({
        clientId,
        employeeId: { $in: empIds },
        checkInTime: { $gte: rangeStart, $lte: rangeEnd },
      })
        .select('employeeId checkInTime checkOutTime totalHours hours reason onsite')
        .sort({ checkInTime: -1 })
        .lean(),

      Shift.find({
        clientId,
        $or: [
          { isMasterShift: true, isActive: true },
          { isMasterShift: false, isActive: true },
          { isMasterShift: { $exists: false } },
        ],
      })
        .select('employeeId isMasterShift isActive shiftType shiftName shiftCategory isBrakeShift timeSlots startTime endTime employeeAssignment selectedEmployees')
        .lean(),

      Leave.find({
        clientId,
        status: 'approved',
        $or: [
          { startDate: { $regex: `^${targetMonth}` } },
          { endDate: { $regex: `^${targetMonth}` } },
        ],
      })
        .select('employeeId startDate endDate')
        .lean(),

      Holiday.find({ clientId })
        .select('fromDate toDate name departments department isActive')
        .lean(),

      AttendanceSummary.find({
        clientId,
        month: targetMonth,
        employeeId: { $in: empIds }
      })
        .select('employeeId status')
        .lean(),

      AttendanceEditRequest.find({
        clientId,
        employeeId: { $in: empIds }
      })
        .select('employeeId status selectedDates createdAt')
        .sort({ createdAt: -1 })
        .limit(500)
        .lean(),
    ]);

    // Master shift map + Employee shift map
    const masterShiftMap = new Map();
    const shiftMap = {};

    allShifts.forEach((s) => {
      if (s.isMasterShift) {
        if (s.shiftType) {
          masterShiftMap.set(String(s.shiftType).trim().toUpperCase(), s);
        }
        return;
      }

      if (s.employeeId) shiftMap[s.employeeId] = s;
    });

    allShifts.forEach((s) => {
      if (s.isMasterShift) return;

      if (s.employeeAssignment?.employeeId) {
        const id = s.employeeAssignment.employeeId;

        if (!shiftMap[id] || s.isActive || !shiftMap[id].employeeAssignment) {
          shiftMap[id] = s;
        }
      }

      const addEmp = (emp) => {
        const id = typeof emp === 'object' ? emp.employeeId : emp;
        if (id) shiftMap[id] = s;
      };

      s.employeeAssignment?.selectedEmployees?.forEach(addEmp);
      s.selectedEmployees?.forEach(addEmp);
    });

    const todayISTKey = new Date().toLocaleDateString('en-CA', {
      timeZone: 'Asia/Kolkata'
    });

    const currentMonthIST = todayISTKey.slice(0, 7);

    const defaultDateKeyForMonth =
      targetMonth === currentMonthIST ? todayISTKey : `${targetMonth}-01`;

    // Timings + hours
    const timingCache = {};

    const getShiftTimings = (employeeId, dateKey = null) => {
      const effectiveDateKey =
        (typeof dateKey === 'string' && dateKey.length >= 10)
          ? dateKey.slice(0, 10)
          : defaultDateKeyForMonth;

      const dayNum = parseInt(effectiveDateKey.slice(8, 10), 10) || 1;
      const weekNum = Math.min(5, Math.ceil(dayNum / 7));

      const emp = empMap[employeeId];
      const assignment = shiftMap[employeeId];
      const ea = assignment?.employeeAssignment || {};

      const resolved = resolveAssignmentForDateGlobal(
        assignment,
        effectiveDateKey
      );

      const assignmentMode = resolved.mode || 'standard';

      const cacheKey = `${employeeId}:${effectiveDateKey}`;

      if (timingCache[cacheKey]) return timingCache[cacheKey];

      let start = null, end = null, shiftType = null;

      const weekShift =
        (resolved.active &&
          assignmentMode === 'weekly' &&
          Array.isArray(resolved.weekwiseShifts))
          ? resolved.weekwiseShifts.find(
              w => Number(w.week) === weekNum && w.shiftType
            )
          : null;

      if (weekShift) {
        shiftType = String(weekShift.shiftType).trim().toUpperCase();

        const wMaster = masterShiftMap.get(shiftType);
        const parsed = parseTimeRangePartsGlobal(weekShift.timeRange, wMaster);

        start = parsed.startTime;
        end = parsed.endTime;

      } else if (assignment && resolved.active) {
        shiftType = resolved.shiftType || assignment.shiftType || ea.shiftType;

        const bMaster = shiftType
          ? masterShiftMap.get(String(shiftType).trim().toUpperCase())
          : null;

        if (resolved.timeRange) {
          const parsed = parseTimeRangePartsGlobal(
            resolved.timeRange,
            bMaster || assignment
          );

          start = parsed.startTime;
          end = parsed.endTime;

        } else if (ea.startTime && ea.endTime) {
          start = String(ea.startTime).trim();
          end = String(ea.endTime).trim();

        } else if (ea.selectedTimeRange) {
          const parsed = parseTimeRangePartsGlobal(
            ea.selectedTimeRange,
            bMaster || assignment
          );

          start = parsed.startTime;
          end = parsed.endTime;

        } else if (assignment.startTime && assignment.endTime) {
          start = String(assignment.startTime).trim();
          end = String(assignment.endTime).trim();

        } else if (bMaster) {
          const parsed = parseTimeRangePartsGlobal(null, bMaster);
          start = parsed.startTime;
          end = parsed.endTime;
        }
      }

      if (!shiftType && emp?.shiftType) shiftType = emp.shiftType;

      if ((!start || !end) && shiftType) {
        const mShift = masterShiftMap.get(
          String(shiftType).trim().toUpperCase()
        );

        if (mShift) {
          const parsed = parseTimeRangePartsGlobal(null, mShift);
          start = start || parsed.startTime;
          end = end || parsed.endTime;
        }
      }

      if ((!start || !end) && shiftType && HARDCODED[shiftType]) {
        start = HARDCODED[shiftType].start;
        end = HARDCODED[shiftType].end;
      }

      if (!start && emp?.shiftStart) start = emp.shiftStart;
      if (!end && emp?.shiftEnd) end = emp.shiftEnd;

      if (!start) start = '09:00';
      if (!end) end = '18:00';

      const st = parseHM(start) || { h: 9, m: 0 };
      const en = parseHM(end) || { h: 18, m: 0 };

      const result = {
        start: `${String(st.h).padStart(2, '0')}:${String(st.m).padStart(2, '0')}`,
        end: `${String(en.h).padStart(2, '0')}:${String(en.m).padStart(2, '0')}`,
        startHour: st.h,
        startMinute: st.m,
        endHour: en.h,
        endMinute: en.m,
        shiftType,
        assignmentMode,
        weekNum,
      };

      timingCache[cacheKey] = result;
      return result;
    };

    const hoursCache = {};

    const getShiftHours = (employeeId, dateKey = null) => {
      const effectiveDateKey =
        (typeof dateKey === 'string' && dateKey.length >= 10)
          ? dateKey.slice(0, 10)
          : defaultDateKeyForMonth;

      const cacheKey = `${employeeId}:${effectiveDateKey}`;

      if (hoursCache[cacheKey] !== undefined) {
        return hoursCache[cacheKey];
      }

      const t = getShiftTimings(employeeId, effectiveDateKey);

      let sm = t.startHour * 60 + t.startMinute;
      let em = t.endHour * 60 + t.endMinute;

      if (em <= sm) em += 1440;

      const h = (em - sm) / 60;

      const out =
        (h > 0 && h < 24)
          ? +h.toFixed(2)
          : (empMap[employeeId]?.shiftHours > 0
              ? empMap[employeeId].shiftHours
              : 9);

      hoursCache[cacheKey] = out;
      return out;
    };

    // Group attendance by employee
    const attendanceByEmp = {};

    for (const rec of attendanceRecords) {
      if (!rec.employeeId || !rec.checkInTime) continue;

      const dateKey = new Date(rec.checkInTime).toLocaleDateString('en-CA', {
        timeZone: 'Asia/Kolkata'
      });

      (attendanceByEmp[rec.employeeId] ??= {});
      (attendanceByEmp[rec.employeeId][dateKey] ??= []).push(rec);
    }

    const summaryMap = Object.fromEntries(
      summaries.map(s => [s.employeeId, s])
    );

    // Enrich
    const enrichedEmployees = employees.map((emp) => {
      const empId = emp.employeeId;
      const shiftHrs = getShiftHours(empId);
      const timings = getShiftTimings(empId);
      const assignment = shiftMap[empId];
      const ea = assignment?.employeeAssignment || {};
      const dailyRecords = attendanceByEmp[empId] || {};

      let presentDays = 0, halfDays = 0, lateDays = 0;
      let onsiteDays = 0, remoteDays = 0, totalOT = 0, totalHours = 0;
      let latestRecord = null, latestCheckInDate = null, latestDateKey = null;

      for (const dateKey in dailyRecords) {
        const recs = dailyRecords[dateKey];
        const dayTimings = getShiftTimings(empId, dateKey);
        const dayShiftHrs = getShiftHours(empId, dateKey);

        let maxHours = 0, bestRec = recs[0];

        for (const r of recs) {
          const h = r.totalHours || r.hours || 0;

          if (h >= maxHours) {
            maxHours = h;
            bestRec = r;
          }
        }

        const dayType = calculateShiftDayType(maxHours, dayShiftHrs);

        if (dayType === 'full') presentDays++;
        else if (dayType === 'half') halfDays++;

        totalHours += maxHours;

        // Late logic
        if (bestRec?.checkInTime) {
          const checkIn = new Date(bestRec.checkInTime);
          const shiftStart = new Date(checkIn);

          shiftStart.setHours(
            dayTimings.startHour,
            dayTimings.startMinute,
            0,
            0
          );

          const graceTime = new Date(shiftStart.getTime() + 5 * 60000);

          if (checkIn > graceTime) lateDays++;
        }

        if (bestRec && (bestRec.reason === 'Onsite' || bestRec.onsite)) {
          onsiteDays++;
        }

        if (bestRec?.reason === 'Work From Home') remoteDays++;

        const ot = maxHours - dayShiftHrs;
        if (ot > 0.5) totalOT += ot;

        if (bestRec) {
          const recDate = new Date(bestRec.checkInTime);

          if (!latestCheckInDate || recDate > latestCheckInDate) {
            latestCheckInDate = recDate;
            latestRecord = bestRec;
            latestDateKey = dateKey;
          }
        }
      }

      const workingDays = presentDays + halfDays * 0.5;
      const summary = summaryMap[empId] || {};

      let latestStatus = 'absent',
        latestStatusMessage = 'No Attendance',
        latestStatusIcon = '❌',
        latestStatusColor = 'text-red-600 bg-red-50 border-red-100';

      if (latestRecord) {
        const latestTimings = getShiftTimings(empId, latestDateKey);
        const latestShiftHrs = getShiftHours(empId, latestDateKey);

        const checkIn = new Date(latestRecord.checkInTime);
        const checkOut = latestRecord.checkOutTime
          ? new Date(latestRecord.checkOutTime)
          : null;

        const hours = latestRecord.totalHours || latestRecord.hours || 0;

        const shiftStart = new Date(checkIn);
        shiftStart.setHours(
          latestTimings.startHour,
          latestTimings.startMinute,
          0,
          0
        );

        const diffMin = (checkIn - shiftStart) / 60000;
        const fullDayThreshold = latestShiftHrs * 0.85;

        if (checkIn && !checkOut) {
          latestStatus = 'single_punch';
          latestStatusMessage = 'Single Punch';
          latestStatusIcon = '📤';
          latestStatusColor = 'text-purple-700 bg-purple-50 border-purple-200';

        } else if (checkOut && hours < fullDayThreshold && hours > 0) {
          latestStatus = 'early_logout';
          latestStatusMessage = 'Early Logout';
          latestStatusIcon = '⏳';
          latestStatusColor = 'text-orange-700 bg-orange-50 border-orange-200';

        } else if (diffMin >= 60) {
          latestStatus = 'half_day';
          latestStatusMessage = 'Half Day';
          latestStatusIcon = '🌓';
          latestStatusColor = 'text-amber-700 bg-amber-50 border-amber-200';

        } else if (diffMin > 15) {
          latestStatus = 'late';
          latestStatusMessage = 'Late';
          latestStatusIcon = '⏰';
          latestStatusColor = 'text-orange-600 bg-orange-50 border-orange-200';

        } else if (hours >= fullDayThreshold) {
          latestStatus = 'full_day';
          latestStatusMessage = 'Full Day';
          latestStatusIcon = '✅';
          latestStatusColor = 'text-emerald-700 bg-emerald-50 border-emerald-200';

        } else {
          latestStatus = 'present';
          latestStatusMessage = 'Present';
          latestStatusIcon = '📌';
          latestStatusColor = 'text-blue-700 bg-blue-50 border-blue-200';
        }
      }

      const resolvedForTargetMonth = resolveAssignmentForDateGlobal(
        assignment,
        defaultDateKeyForMonth
      );

      return {
        employeeId: empId,
        name: emp.name,
        department: emp.department || '-',
        designation: emp.role || emp.designation || '-',
        weekOffDay: emp.weekOffDay || 'Sunday',
        month: targetMonth,
        shiftHours: shiftHrs,
        shiftStart: timings.start,
        shiftEnd: timings.end,
        shiftType: timings.shiftType,
        assignmentMode: resolvedForTargetMonth.active
          ? resolvedForTargetMonth.mode
          : 'standard',
        weekwiseShifts: resolvedForTargetMonth.active
          ? resolvedForTargetMonth.weekwiseShifts
          : [],
        selectedMonths: Array.isArray(ea.selectedMonths) ? ea.selectedMonths : [],
        fromDate: resolvedForTargetMonth.fromDate || null,
        toDate: resolvedForTargetMonth.toDate || null,
        presentDays,
        fullDays: presentDays,
        halfDays,
        workingDays: +workingDays.toFixed(1),
        lateDays,
        onsiteDays,
        remoteDays,
        overTimeHours: +totalOT.toFixed(2),
        overTimeFormatted: `${Math.floor(totalOT)}h ${Math.round((totalOT % 1) * 60)}m`,
        totalHours: +totalHours.toFixed(2),
        totalHoursFormatted: `${Math.floor(totalHours)}h ${Math.round((totalHours % 1) * 60)}m`,
        latestStatus,
        latestStatusMessage,
        latestStatusIcon,
        latestStatusColor,
        latestCheckInTime: latestRecord?.checkInTime || null,
        latestCheckOutTime: latestRecord?.checkOutTime || null,
        latestHours: latestRecord
          ? (latestRecord.totalHours || latestRecord.hours || 0)
          : 0,
        status: summary.status || (presentDays > 0 ? 'present' : 'absent'),
      };
    });

    // Stats
    const totalOnsite = enrichedEmployees.reduce(
      (acc, curr) => acc + curr.onsiteDays, 0
    );

    const totalLateDays = enrichedEmployees.reduce(
      (acc, curr) => acc + curr.lateDays, 0
    );

    const totalOvertimeHours = enrichedEmployees.reduce(
      (acc, curr) => acc + curr.overTimeHours, 0
    );

    const totalWorkingDaysSum = enrichedEmployees.reduce(
      (acc, curr) => acc + curr.workingDays, 0
    );

    const avgWorkDays = enrichedEmployees.length > 0
      ? (totalWorkingDaysSum / enrichedEmployees.length).toFixed(1)
      : 0;

    const otHours = Math.floor(totalOvertimeHours);
    const otMins = Math.round((totalOvertimeHours % 1) * 60);
    const totalOvertimeFormatted = `${otHours}h ${otMins}m`;

    // Performers
    let topPerformers = [], allPerformers = [];

    if (includePerformers === 'true') {
      allPerformers = enrichedEmployees
        .map((e) => {
          const expected = e.workingDays || 1;

          const perf = expected > 0
            ? Math.min(100, Math.round((e.presentDays / expected) * 100))
            : 0;

          return {
            employeeId: e.employeeId,
            employeeCode: e.employeeId,
            name: e.name,
            department: e.department,
            presentDays: e.presentDays,
            expectedWorkingDays: e.workingDays,
            totalWorkingDays: e.workingDays,
            lateDays: e.lateDays,
            lateComingDays: e.lateDays,
            overtimeHours: e.overTimeHours,
            actualWorkingHours: e.overTimeHours,
            performancePercentage: perf,
            rate: perf,
          };
        })
        .sort((a, b) => b.performancePercentage - a.performancePercentage);

      topPerformers = allPerformers.slice(0, 10);
    }

    const zeroAttendance = enrichedEmployees.filter(
      (e) => e.presentDays === 0
    );

    const holidaysInMonth = holidays.filter((h) =>
      String(h.fromDate || '').startsWith(targetMonth) ||
      String(h.toDate || '').startsWith(targetMonth)
    );

    const response = {
      success: true,
      month: targetMonth,

      meta: {
        totalEmployees,
        page: pageNum,
        limit: pageSize,
        totalPages: Math.ceil(totalEmployees / pageSize),
        hasNextPage: pageNum * pageSize < totalEmployees,
        hasPrevPage: pageNum > 1,
        totalRecords: attendanceRecords.length,
        holidays: holidaysInMonth.length,

        departments: [
          ...new Set(employees.map(e => e.department).filter(Boolean))
        ].sort(),

        designations: [
          ...new Set(employees.map(e => e.role || e.designation).filter(Boolean))
        ].sort(),

        stats: {
          totalEmployees: totalEmployees,
          avgWorkDays: avgWorkDays,
          totalOnsite: totalOnsite,
          totalLateDays: totalLateDays,
          totalOvertime: totalOvertimeFormatted,
        }
      },

      employees: enrichedEmployees,
      topPerformers,
      allPerformers,
      zeroAttendance,
      regularizationRequests,
      holidaysList: holidays,
    };

    summaryCache.set(cacheKey, response);

    const elapsed = Number(process.hrtime.bigint() - reqStart) / 1e6;

    res.set('X-Cache', 'MISS');
    res.set('X-Response-Time', `${elapsed.toFixed(2)}ms`);

    res.json(response);

  } catch (error) {
    console.error('❌ getSummaryPageData error:', error);

    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

exports.updatePayrollStatus = async (req, res) => {
  try {
    const { employeeId, month, paymentStatus, statusUpdatedAt } = req.body;

    console.log("📥 updatePayrollStatus received:", {
      employeeId,
      month,
      paymentStatus,
      statusUpdatedAt
    });

    if (!employeeId || !month || !paymentStatus) {
      return res.status(400).json({
        success: false,
        message: "employeeId, month and paymentStatus are required"
      });
    }

    if (!["Paid", "Pending"].includes(paymentStatus)) {
      return res.status(400).json({
        success: false,
        message: "paymentStatus must be 'Paid' or 'Pending'"
      });
    }

    const AttendanceSummary = require("../models/AttendanceSummary");

    const cleanEmpId = String(employeeId).trim();
    const cleanMonth = String(month).trim();

    const isProceeded = paymentStatus === "Paid";

    const statusTime = statusUpdatedAt
      ? new Date(statusUpdatedAt)
      : new Date();

    const updateData = {
      paymentStatus,
      isProceeded,
      statusUpdatedAt: statusTime,
      updatedAt: new Date()
    };

    // Step 1: Exact employeeId and month match
    let updated = await AttendanceSummary.findOneAndUpdate(
      {
        employeeId: cleanEmpId,
        month: cleanMonth
      },
      {
        $set: updateData
      },
      {
        new: true
      }
    );

    // Step 2: Case-insensitive employeeId match
    if (!updated) {
      const escapedId = cleanEmpId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      const existing = await AttendanceSummary.findOne({
        employeeId: {
          $regex: new RegExp("^" + escapedId + "$", "i")
        },
        month: cleanMonth
      });

      if (existing) {
        updated = await AttendanceSummary.findByIdAndUpdate(
          existing._id,
          {
            $set: updateData
          },
          {
            new: true
          }
        );
      } else {
        // Step 3: Create new document
        updated = await AttendanceSummary.create({
          employeeId: cleanEmpId,
          month: cleanMonth,
          ...updateData
        });
      }
    }

    console.log("✅ updatePayrollStatus SUCCESS:", {
      employeeId: cleanEmpId,
      month: cleanMonth,
      paymentStatus,
      isProceeded: updated.isProceeded,
      documentId: updated._id
    });

    return res.status(200).json({
      success: true,
      message: `Payroll status updated to ${paymentStatus}`,
      data: updated
    });

  } catch (error) {
    console.error("❌ updatePayrollStatus error:", error);

    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// =========================================================================
// 🚀 BULK UPDATE ATTENDANCE (1-Click Bulk Save for Attendance Modal)
// =========================================================================

// =========================================================================
// 🚀 BULK UPDATE ATTENDANCE (With Week-off Guard & Database Backup)
// =========================================================================
exports.bulkUpdateAttendance = async (req, res) => {
  try {
    const { employeeId, month, updates, actionType, comment } = req.body;

    console.log("🔍 [bulkUpdateAttendance] Request received:", {
      employeeId,
      month,
      updatesCount: Array.isArray(updates) ? updates.length : 0,
      actionType,
      comment,
      payloadSample: Array.isArray(updates) && updates.length > 0 ? updates[0] : null
    });

    const hasEmployeeId = employeeId || (Array.isArray(updates) && updates.length > 0 && updates.every(u => u.employeeId));
    if (!hasEmployeeId || !Array.isArray(updates) || updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'employeeId (or per-update employeeId) and a non-empty updates array are required'
      });
    }

    const Attendance = require("../models/Attendance");
    const Employee = require("../models/Employee");
    const Shift = require("../models/Shift");
    const WeekOff = require("../models/WeekOff");
    const AttendanceBackup = require("../models/AttendanceBackup");

    // Fetch all week-off records to guard week-off dates
    const weekOffRecords = await WeekOff.find().sort({ createdAt: -1 }).lean();
    const allShifts = await Shift.find({});
    const masterShifts = allShifts.filter(s => s.isMasterShift);

    // Employee cache
    const empCache = {};
    const getEmpCached = async (empId) => {
      if (!empId) return null;
      if (!empCache[empId]) {
        empCache[empId] = await Employee.findOne({ employeeId: empId });
      }
      return empCache[empId];
    };

    const primaryEmp = employeeId ? await getEmpCached(employeeId) : null;
    const shiftInfo = primaryEmp ? getEmployeeShift(employeeId, allShifts, masterShifts, primaryEmp) : null;
    const defaultShiftDuration = (shiftInfo?.duration && !isNaN(shiftInfo.duration)) ? shiftInfo.duration : (primaryEmp?.shiftHours || 9);

    const sanitizeDateTime = (str) => {
      if (!str) return null;
      let s = String(str).trim();
      s = s.replace(/T(\d{1,2}):(\d{2})\s*(AM|PM):/i, (m, h, mn, ap) => {
        let hh = parseInt(h, 10);
        const apU = ap.toUpperCase();
        if (apU === 'PM' && hh < 12) hh += 12;
        if (apU === 'AM' && hh === 12) hh = 0;
        return `T${String(hh).padStart(2, '0')}:${mn}:`;
      });
      s = s.replace(/T(\d{1,2}):(\d{2})\s*(AM|PM)$/i, (m, h, mn, ap) => {
        let hh = parseInt(h, 10);
        const apU = ap.toUpperCase();
        if (apU === 'PM' && hh < 12) hh += 12;
        if (apU === 'AM' && hh === 12) hh = 0;
        return `T${String(hh).padStart(2, '0')}:${mn}`;
      });
      s = s.replace(/\s*(AM|PM)/gi, '');
      if (!s.includes('Z') && !s.includes('+') && !s.match(/-\d{2}:\d{2}$/)) {
        s = `${s}+05:30`;
      }
      return s;
    };

    let updatedCount = 0;
    let skippedWeekoffsCount = 0;
    let targetMonth = month;
    const backupRecordsList = [];
    const batchId = `backup_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    for (const item of updates) {
      const currentEmpId = item.employeeId || employeeId;
      const currentEmp = await getEmpCached(currentEmpId);
      const currentShiftInfo = currentEmp ? getEmployeeShift(currentEmpId, allShifts, masterShifts, currentEmp) : shiftInfo;
      const shiftDuration = (currentShiftInfo?.duration && !isNaN(currentShiftInfo.duration)) ? currentShiftInfo.duration : (currentEmp?.shiftHours || defaultShiftDuration);

      const { attendanceId, date, hours, region, reason, checkInTime, checkOutTime, comment: itemComment } = item;
      const sanitizedCheckIn = sanitizeDateTime(checkInTime);
      const sanitizedCheckOut = sanitizeDateTime(checkOutTime);

      let newCheckIn = sanitizedCheckIn ? new Date(sanitizedCheckIn) : null;
      if (newCheckIn && isNaN(newCheckIn.getTime())) newCheckIn = null;

      let newCheckOut = sanitizedCheckOut ? new Date(sanitizedCheckOut) : null;
      if (newCheckOut && isNaN(newCheckOut.getTime())) newCheckOut = null;

      let totalHours = parseHoursToDecimal(hours);
      if (newCheckIn && newCheckOut) {
        let diffMs = newCheckOut.getTime() - newCheckIn.getTime();
        if (diffMs < 0) diffMs += 24 * 60 * 60 * 1000;
        const diffHours = parseFloat((diffMs / (1000 * 60 * 60)).toFixed(2));
        if (isNaN(totalHours) || totalHours <= 0 || (totalHours < diffHours && diffHours >= (shiftDuration * 0.85))) {
          totalHours = diffHours;
        }
      } else if (isNaN(totalHours) || totalHours <= 0) {
        totalHours = shiftDuration;
      }

      // Determine date string key
      let dateKey = date ? String(date).slice(0, 10) : "";
      if (!dateKey && newCheckIn) {
        const y = newCheckIn.getFullYear();
        const m = String(newCheckIn.getMonth() + 1).padStart(2, '0');
        const d = String(newCheckIn.getDate()).padStart(2, '0');
        dateKey = `${y}-${m}-${d}`;
      }

      if (!targetMonth) {
        if (dateKey) targetMonth = dateKey.slice(0, 7);
        else if (newCheckIn) targetMonth = `${newCheckIn.getFullYear()}-${String(newCheckIn.getMonth() + 1).padStart(2, "0")}`;
      }

      const itemMonth = (dateKey ? dateKey.slice(0, 7) : targetMonth) || month;

      // 🛡️ WEEK-OFF CHECK: Do NOT update data on week-off days!
      const employeeWeekOffDates = getEmployeeWeekOffDatesForMonth(currentEmpId, itemMonth, weekOffRecords, currentEmp);

      // Check for existing record by ID or by employeeId + dateKey
      let existingRecord = null;
      if (attendanceId && mongoose.Types.ObjectId.isValid(attendanceId)) {
        existingRecord = await Attendance.findById(attendanceId);
        if (!dateKey && existingRecord?.checkInTime) {
          const recDate = new Date(existingRecord.checkInTime);
          dateKey = `${recDate.getFullYear()}-${String(recDate.getMonth() + 1).padStart(2, '0')}-${String(recDate.getDate()).padStart(2, '0')}`;
        }
      }

      const sDay = dateKey ? new Date(dateKey) : null;
      if (sDay) sDay.setHours(0, 0, 0, 0);
      const eDay = dateKey ? new Date(dateKey) : null;
      if (eDay) eDay.setHours(23, 59, 59, 999);

      const dayRecords = (dateKey && sDay && eDay) ? await Attendance.find({
        employeeId: currentEmpId,
        checkInTime: { $gte: sDay, $lte: eDay }
      }).lean() : [];

      if (!existingRecord && dayRecords.length > 0) {
        existingRecord = await Attendance.findById(dayRecords[0]._id);
      }

      if (dateKey && employeeWeekOffDates.includes(dateKey)) {
        console.log(`🛡️ [bulkUpdateAttendance] Protected Week-Off Date skipped: ${dateKey} for employee ${currentEmpId}`);
        skippedWeekoffsCount++;
        continue; // ⛔ SKIP: Never update or overwrite week-offs during bulk update
      }

      // Determine punch type for backup tracking
      let punchType = "regular";
      const isNewRecord = !existingRecord && dayRecords.length === 0;

      if (dayRecords.length > 1) {
        punchType = "multi_punch";
      } else if (existingRecord) {
        if (existingRecord.status === "single_punch" || (existingRecord.checkInTime && !existingRecord.checkOutTime)) {
          punchType = "single_punch";
        } else {
          punchType = "regular";
        }
      } else if (isNewRecord) {
        punchType = "absent_created";
      }

      const backupEntry = {
        attendanceId: existingRecord ? existingRecord._id : null,
        employeeId: currentEmpId,
        employeeName: currentEmp ? currentEmp.name : (existingRecord?.name || ""),
        date: dateKey,
        isNewRecord,
        punchType,
        previousData: existingRecord ? (existingRecord.toObject ? existingRecord.toObject() : existingRecord) : null,
        allExistingDayRecords: dayRecords,
        updatedData: null
      };
      backupRecordsList.push(backupEntry);

      // Perform update or create
      if (existingRecord) {
        const targetId = existingRecord._id;
        const updateData = {
          totalHours,
          hours: totalHours,
          reason: reason || existingRecord.reason || "Onsite",
          comment: itemComment || comment || "Bulk updated by Admin",
          status: newCheckOut ? "checked-out" : (existingRecord.status || "checked-in"),
          onsite: reason === "Onsite",
          dayType: calculateShiftDayType(totalHours, shiftDuration),
          updatedAt: new Date()
        };
        if (newCheckIn) updateData.checkInTime = newCheckIn;
        if (newCheckOut) updateData.checkOutTime = newCheckOut;
        if (region !== undefined) updateData.region = region;

        const updatedDoc = await Attendance.findByIdAndUpdate(targetId, updateData, { new: true, runValidators: false });
        backupEntry.attendanceId = targetId;
        backupEntry.updatedData = updatedDoc ? (updatedDoc.toObject ? updatedDoc.toObject() : updatedDoc) : updateData;
        updatedCount++;
      } else if (dateKey) {
        const effectiveCheckIn = newCheckIn || (currentShiftInfo?.startTime ? new Date(`${dateKey}T${currentShiftInfo.startTime}:00+05:30`) : new Date(`${dateKey}T09:00:00+05:30`));
        const effectiveCheckOut = newCheckOut || (currentShiftInfo?.endTime ? new Date(`${dateKey}T${currentShiftInfo.endTime}:00+05:30`) : new Date(`${dateKey}T18:00:00+05:30`));

        const createdDoc = await Attendance.create({
          employeeId: currentEmpId,
          employeeEmail: currentEmp ? currentEmp.email : "",
          name: currentEmp ? currentEmp.name : "",
          checkInTime: effectiveCheckIn,
          checkOutTime: effectiveCheckOut,
          totalHours,
          hours: totalHours,
          reason: reason || "Onsite",
          comment: itemComment || comment || "Bulk updated by Admin",
          status: effectiveCheckOut ? "checked-out" : "checked-in",
          onsite: reason === "Onsite",
          dayType: calculateShiftDayType(totalHours, shiftDuration)
        });

        backupEntry.attendanceId = createdDoc._id;
        backupEntry.updatedData = createdDoc.toObject ? createdDoc.toObject() : createdDoc;
        updatedCount++;
      }
    }

    // 💾 SAVE DATABASE BACKUP (Safe & Non-blocking)
    try {
      if (backupRecordsList.length > 0) {
        await AttendanceBackup.create({
          batchId,
          batchName: `${actionType || 'Bulk Update'} (${employeeId || 'Multi'} - ${targetMonth || month || 'General'})`,
          employeeId: employeeId || null,
          employeeName: primaryEmp ? primaryEmp.name : "",
          month: targetMonth || month,
          actionType: actionType || "bulk_update",
          comment: comment || "Bulk updated by Admin",
          totalRecords: backupRecordsList.length,
          skippedWeekoffs: skippedWeekoffsCount,
          records: backupRecordsList
        });
      }
    } catch (bErr) {
      console.warn("⚠️ Failed to write AttendanceBackup (non-fatal):", bErr.message);
    }

    // 🔄 Recalculate summary ONLY for the affected employee (no deleteMany, no full-month recalc)
    if (targetMonth && employeeId) {
      try {
        console.log("🔍 [bulkUpdateAttendance] Calling calculateSummary for:", { targetMonth, employeeId });
        await exports.calculateSummary(
          { body: { month: targetMonth, employeeId } },
          { json: () => { } }
        );
      } catch (err) {
        console.warn("⚠️ calculateSummary warning after bulkUpdateAttendance:", err.message);
      }
    } else {
      console.warn("⚠️ [bulkUpdateAttendance] Skipping calculateSummary — targetMonth or employeeId missing:", { targetMonth, employeeId });
    }

    return res.json({
      success: true,
      message: `Successfully updated ${updatedCount} attendance records (${skippedWeekoffsCount} week-off days skipped and preserved).`,
      count: updatedCount,
      skippedWeekoffs: skippedWeekoffsCount,
      batchId
    });

  } catch (error) {
    console.error("❌ Error in bulkUpdateAttendance:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =========================================================================
// 🚀 DYNAMIC WEEK-OFF CALCULATION HELPER (From WeekOff Model)
// =========================================================================
const WEEK_DAYS_LIST = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEK_DAY_MAP_CONFIG = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };

const normalizeDayName = (dayName) => {
  if (!dayName) return "";
  if (dayName.length === 3) {
    return WEEK_DAYS_LIST.find((d) => d.startsWith(dayName)) || dayName;
  }
  return dayName;
};

const getEmployeeWeekOffDatesForMonth = (employeeId, targetMonth, weekOffRecords = [], employee = null) => {
  if (!targetMonth) {
    const now = new Date();
    targetMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  }
  const [year, monthNum] = targetMonth.split("-").map(Number);
  const daysInMonth = new Date(year, monthNum, 0).getDate();
  const empId = String(employeeId);
  const fallbackWeekOffDay = employee?.weekOffDay || "Sunday";

  // Find policies matching employee (newest first)
  const sortedRecords = [...weekOffRecords].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  const specificRecords = sortedRecords.filter((rec) =>
    !rec.selectAllEmployees &&
    rec.selectedEmployees?.some((e) => String(e.employeeId) === empId || String(e._id) === empId)
  );
  const globalRecords = sortedRecords.filter((rec) => rec.selectAllEmployees === true);

  // Pick policies matching targetMonth (latest active policy takes precedence)
  const matchingSpecific = specificRecords.filter(r => {
    if (!Array.isArray(r.selectedMonths) || r.selectedMonths.length === 0) return true;
    return r.selectedMonths.includes(targetMonth);
  });
  const matchingGlobal = globalRecords.filter(r => {
    if (!Array.isArray(r.selectedMonths) || r.selectedMonths.length === 0) return true;
    return r.selectedMonths.includes(targetMonth);
  });

  const matchedRecords = matchingSpecific.length > 0
    ? [matchingSpecific[0]]
    : (matchingGlobal.length > 0 ? [matchingGlobal[0]] : (specificRecords.length > 0 ? [specificRecords[0]] : globalRecords.slice(0, 1)));

  const offDatesSet = new Set();

  matchedRecords.forEach((record) => {
    const hasSpecificMonths = Array.isArray(record.selectedMonths) && record.selectedMonths.length > 0;
    if (hasSpecificMonths && !record.selectedMonths.includes(targetMonth)) {
      if (Array.isArray(record.specificDates)) {
        record.specificDates.forEach((d) => {
          if (typeof d === "string" && d.startsWith(targetMonth)) offDatesSet.add(d);
        });
      }
      return;
    }

    const selectionMode = record.selectionMode || "weekly";

    // 1. Weekly repeating pattern (Strict 1:1 match with WeekOff.js)
    if ((selectionMode === "weekly" || !selectionMode) && Array.isArray(record.weekOffDays) && record.weekOffDays.length > 0) {
      record.weekOffDays.forEach((dayName) => {
        const targetDay = WEEK_DAY_MAP_CONFIG[normalizeDayName(dayName)];
        if (targetDay === undefined) return;
        for (let day = 1; day <= daysInMonth; day++) {
          const d = new Date(year, monthNum - 1, day);
          if (d.getDay() === targetDay) {
            offDatesSet.add(`${year}-${String(monthNum).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
          }
        }
      });
    }

    // 2. Weekwise pattern (Strict 1:1 match with WeekOff.js)
    if (selectionMode === "weekwise" && Array.isArray(record.weekwiseSelection) && record.weekwiseSelection.length > 0) {
      record.weekwiseSelection.forEach(({ week, day }) => {
        const targetDay = WEEK_DAY_MAP_CONFIG[normalizeDayName(day)];
        if (targetDay === undefined) return;
        const firstDayOfMonth = new Date(year, monthNum - 1, 1);
        const offset = (targetDay - firstDayOfMonth.getDay() + 7) % 7;
        const targetDate = 1 + offset + (week - 1) * 7;
        if (targetDate <= daysInMonth && targetDate > 0) {
          offDatesSet.add(`${year}-${String(monthNum).padStart(2, "0")}-${String(targetDate).padStart(2, "0")}`);
        }
      });
    }

    // 3. Monthly pattern (Strict 1:1 match with WeekOff.js)
    if (selectionMode === "monthly" && Array.isArray(record.monthlyPattern) && record.monthlyPattern.length > 0) {
      record.monthlyPattern.forEach(({ occurrence, day }) => {
        const targetDay = WEEK_DAY_MAP_CONFIG[normalizeDayName(day)];
        if (targetDay === undefined) return;
        const matching = [];
        for (let d = 1; d <= daysInMonth; d++) {
          if (new Date(year, monthNum - 1, d).getDay() === targetDay) matching.push(d);
        }
        const occMap = { "1st": 1, "2nd": 2, "3rd": 3, "4th": 4, last: -1 };
        const occ = occMap[occurrence];
        let dayToPush = null;
        if (occ === -1 && matching.length > 0) dayToPush = matching[matching.length - 1];
        else if (occ && matching[occ - 1]) dayToPush = matching[occ - 1];
        if (dayToPush) {
          offDatesSet.add(`${year}-${String(monthNum).padStart(2, "0")}-${String(dayToPush).padStart(2, "0")}`);
        }
      });
    }

    // 4. Specific Dates (Strict 1:1 match with WeekOff.js)
    if (Array.isArray(record.specificDates) && record.specificDates.length > 0) {
      record.specificDates.forEach((d) => {
        if (typeof d === "string" && d.startsWith(targetMonth)) offDatesSet.add(d);
      });
    }
  });

  // Fallback: If no WeekOff policy matched, use employee.weekOffDay (default Sunday)
  if (offDatesSet.size === 0) {
    const targetDay = WEEK_DAY_MAP_CONFIG[normalizeDayName(fallbackWeekOffDay)];
    if (targetDay !== undefined) {
      for (let day = 1; day <= daysInMonth; day++) {
        const d = new Date(year, monthNum - 1, day);
        if (d.getDay() === targetDay) {
          offDatesSet.add(`${year}-${String(monthNum).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
        }
      }
    }
  }

  return Array.from(offDatesSet).sort();
};



// =========================================================================
// 🚀 BULK UPDATE ATTENDANCE (With Week-off Guard & Database Backup)
// =========================================================================
exports.bulkUpdateAttendance = async (req, res) => {
  try {
    const { employeeId, month, updates, actionType, comment } = req.body;

    console.log("🔍 [bulkUpdateAttendance] Request received:", {
      employeeId,
      employeeIdType: typeof employeeId,
      month,
      updatesCount: Array.isArray(updates) ? updates.length : 0,
      actionType,
      comment,
      payloadSample: Array.isArray(updates) && updates.length > 0 ? updates[0] : null
    });

    const hasEmployeeId = employeeId || (Array.isArray(updates) && updates.length > 0 && updates.every(u => u.employeeId));
    if (!hasEmployeeId || !Array.isArray(updates) || updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'employeeId (or per-update employeeId) and a non-empty updates array are required'
      });
    }

    // ✅ Clean employeeId
    const cleanEmployeeId = employeeId ? String(employeeId).trim() : null;

    const Attendance = require("../models/Attendance");
    const Employee = require("../models/Employee");
    const Shift = require("../models/Shift");
    const WeekOff = require("../models/WeekOff");
    const AttendanceBackup = require("../models/AttendanceBackup");

    // Fetch all week-off records to guard week-off dates
    const weekOffRecords = await WeekOff.find().sort({ createdAt: -1 }).lean();
    const allShifts = await Shift.find({});
    const masterShifts = allShifts.filter(s => s.isMasterShift);

    // Employee cache
    const empCache = {};
    const getEmpCached = async (empId) => {
      if (!empId) return null;
      if (!empCache[empId]) {
        empCache[empId] = await Employee.findOne({ employeeId: empId });
      }
      return empCache[empId];
    };

    const primaryEmp = cleanEmployeeId ? await getEmpCached(cleanEmployeeId) : null;
    const shiftInfo = primaryEmp ? getEmployeeShift(cleanEmployeeId, allShifts, masterShifts, primaryEmp) : null;
    const defaultShiftDuration = (shiftInfo?.duration && !isNaN(shiftInfo.duration)) ? shiftInfo.duration : (primaryEmp?.shiftHours || 9);

    const sanitizeDateTime = (str) => {
      if (!str) return null;
      let s = String(str).trim();
      s = s.replace(/T(\d{1,2}):(\d{2})\s*(AM|PM):/i, (m, h, mn, ap) => {
        let hh = parseInt(h, 10);
        const apU = ap.toUpperCase();
        if (apU === 'PM' && hh < 12) hh += 12;
        if (apU === 'AM' && hh === 12) hh = 0;
        return `T${String(hh).padStart(2, '0')}:${mn}:`;
      });
      s = s.replace(/T(\d{1,2}):(\d{2})\s*(AM|PM)$/i, (m, h, mn, ap) => {
        let hh = parseInt(h, 10);
        const apU = ap.toUpperCase();
        if (apU === 'PM' && hh < 12) hh += 12;
        if (apU === 'AM' && hh === 12) hh = 0;
        return `T${String(hh).padStart(2, '0')}:${mn}`;
      });
      s = s.replace(/\s*(AM|PM)/gi, '');
      if (!s.includes('Z') && !s.includes('+') && !s.match(/-\d{2}:\d{2}$/)) {
        s = `${s}+05:30`;
      }
      return s;
    };

    let updatedCount = 0;
    let skippedWeekoffsCount = 0;
    let targetMonth = month;
    const backupRecordsList = [];
    const batchId = `backup_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    for (const item of updates) {
      const currentEmpId = item.employeeId || cleanEmployeeId;
      const currentEmp = await getEmpCached(currentEmpId);
      const currentShiftInfo = currentEmp ? getEmployeeShift(currentEmpId, allShifts, masterShifts, currentEmp) : shiftInfo;
      const shiftDuration = (currentShiftInfo?.duration && !isNaN(currentShiftInfo.duration)) ? currentShiftInfo.duration : (currentEmp?.shiftHours || defaultShiftDuration);

      const { attendanceId, date, hours, region, reason, checkInTime, checkOutTime, comment: itemComment } = item;
      const sanitizedCheckIn = sanitizeDateTime(checkInTime);
      const sanitizedCheckOut = sanitizeDateTime(checkOutTime);

      let newCheckIn = sanitizedCheckIn ? new Date(sanitizedCheckIn) : null;
      if (newCheckIn && isNaN(newCheckIn.getTime())) newCheckIn = null;

      let newCheckOut = sanitizedCheckOut ? new Date(sanitizedCheckOut) : null;
      if (newCheckOut && isNaN(newCheckOut.getTime())) newCheckOut = null;

      let totalHours = parseHoursToDecimal(hours);
      if (newCheckIn && newCheckOut) {
        let diffMs = newCheckOut.getTime() - newCheckIn.getTime();
        if (diffMs < 0) diffMs += 24 * 60 * 60 * 1000;
        const diffHours = parseFloat((diffMs / (1000 * 60 * 60)).toFixed(2));
        if (isNaN(totalHours) || totalHours <= 0 || (totalHours < diffHours && diffHours >= (shiftDuration * 0.85))) {
          totalHours = diffHours;
        }
      } else if (isNaN(totalHours) || totalHours <= 0) {
        totalHours = shiftDuration;
      }

      // Determine date string key
      let dateKey = date ? String(date).slice(0, 10) : "";
      if (!dateKey && newCheckIn) {
        const y = newCheckIn.getFullYear();
        const m = String(newCheckIn.getMonth() + 1).padStart(2, '0');
        const d = String(newCheckIn.getDate()).padStart(2, '0');
        dateKey = `${y}-${m}-${d}`;
      }

      if (!targetMonth) {
        if (dateKey) targetMonth = dateKey.slice(0, 7);
        else if (newCheckIn) targetMonth = `${newCheckIn.getFullYear()}-${String(newCheckIn.getMonth() + 1).padStart(2, "0")}`;
      }

      const itemMonth = (dateKey ? dateKey.slice(0, 7) : targetMonth) || month;

      // 🛡️ WEEK-OFF CHECK: Do NOT update data on week-off days!
      const employeeWeekOffDates = getEmployeeWeekOffDatesForMonth(currentEmpId, itemMonth, weekOffRecords, currentEmp);

      // Check for existing record by ID or by employeeId + dateKey
      let existingRecord = null;
      if (attendanceId && mongoose.Types.ObjectId.isValid(attendanceId)) {
        existingRecord = await Attendance.findById(attendanceId);
        if (!dateKey && existingRecord?.checkInTime) {
          const recDate = new Date(existingRecord.checkInTime);
          dateKey = `${recDate.getFullYear()}-${String(recDate.getMonth() + 1).padStart(2, '0')}-${String(recDate.getDate()).padStart(2, '0')}`;
        }
      }

      const sDay = dateKey ? new Date(dateKey) : null;
      if (sDay) sDay.setHours(0, 0, 0, 0);
      const eDay = dateKey ? new Date(dateKey) : null;
      if (eDay) eDay.setHours(23, 59, 59, 999);

      const dayRecords = (dateKey && sDay && eDay) ? await Attendance.find({
        employeeId: currentEmpId,
        checkInTime: { $gte: sDay, $lte: eDay }
      }).lean() : [];

      if (!existingRecord && dayRecords.length > 0) {
        existingRecord = await Attendance.findById(dayRecords[0]._id);
      }

      if (dateKey && employeeWeekOffDates.includes(dateKey)) {
        console.log(`🛡️ [bulkUpdateAttendance] Protected Week-Off Date skipped: ${dateKey} for employee ${currentEmpId}`);
        skippedWeekoffsCount++;
        continue; // ⛔ SKIP: Never update or overwrite week-offs during bulk update
      }

      // Determine punch type for backup tracking
      let punchType = "regular";
      const isNewRecord = !existingRecord && dayRecords.length === 0;

      if (dayRecords.length > 1) {
        punchType = "multi_punch";
      } else if (existingRecord) {
        if (existingRecord.status === "single_punch" || (existingRecord.checkInTime && !existingRecord.checkOutTime)) {
          punchType = "single_punch";
        } else {
          punchType = "regular";
        }
      } else if (isNewRecord) {
        punchType = "absent_created";
      }

      const backupEntry = {
        attendanceId: existingRecord ? existingRecord._id : null,
        employeeId: currentEmpId,
        employeeName: currentEmp ? currentEmp.name : (existingRecord?.name || ""),
        date: dateKey,
        isNewRecord,
        punchType,
        previousData: existingRecord ? (existingRecord.toObject ? existingRecord.toObject() : existingRecord) : null,
        allExistingDayRecords: dayRecords,
        updatedData: null
      };
      backupRecordsList.push(backupEntry);

      // Perform update or create
      if (existingRecord) {
        const targetId = existingRecord._id;
        const updateData = {
          totalHours,
          hours: totalHours,
          reason: reason || existingRecord.reason || "Onsite",
          comment: itemComment || comment || "Bulk updated by Admin",
          status: newCheckOut ? "checked-out" : (existingRecord.status || "checked-in"),
          onsite: reason === "Onsite",
          dayType: calculateShiftDayType(totalHours, shiftDuration),
          updatedAt: new Date()
        };
        if (newCheckIn) updateData.checkInTime = newCheckIn;
        if (newCheckOut) updateData.checkOutTime = newCheckOut;
        if (region !== undefined) updateData.region = region;

        const updatedDoc = await Attendance.findByIdAndUpdate(targetId, updateData, { new: true, runValidators: false });
        backupEntry.attendanceId = targetId;
        backupEntry.updatedData = updatedDoc ? (updatedDoc.toObject ? updatedDoc.toObject() : updatedDoc) : updateData;
        updatedCount++;
      } else if (dateKey) {
        const effectiveCheckIn = newCheckIn || (currentShiftInfo?.startTime ? new Date(`${dateKey}T${currentShiftInfo.startTime}:00+05:30`) : new Date(`${dateKey}T09:00:00+05:30`));
        const effectiveCheckOut = newCheckOut || (currentShiftInfo?.endTime ? new Date(`${dateKey}T${currentShiftInfo.endTime}:00+05:30`) : new Date(`${dateKey}T18:00:00+05:30`));

        const createdDoc = await Attendance.create({
          employeeId: currentEmpId,
          employeeEmail: currentEmp ? currentEmp.email : "",
          name: currentEmp ? currentEmp.name : "",
          checkInTime: effectiveCheckIn,
          checkOutTime: effectiveCheckOut,
          totalHours,
          hours: totalHours,
          reason: reason || "Onsite",
          comment: itemComment || comment || "Bulk updated by Admin",
          status: effectiveCheckOut ? "checked-out" : "checked-in",
          onsite: reason === "Onsite",
          dayType: calculateShiftDayType(totalHours, shiftDuration)
        });

        backupEntry.attendanceId = createdDoc._id;
        backupEntry.updatedData = createdDoc.toObject ? createdDoc.toObject() : createdDoc;
        updatedCount++;
      }
    }

    // 💾 SAVE DATABASE BACKUP (Safe & Non-blocking)
    try {
      if (backupRecordsList.length > 0) {
        await AttendanceBackup.create({
          batchId,
          batchName: `${actionType || 'Bulk Update'} (${cleanEmployeeId || 'Multi'} - ${targetMonth || month || 'General'})`,
          employeeId: cleanEmployeeId || null,
          employeeName: primaryEmp ? primaryEmp.name : "",
          month: targetMonth || month,
          actionType: actionType || "bulk_update",
          comment: comment || "Bulk updated by Admin",
          totalRecords: backupRecordsList.length,
          skippedWeekoffs: skippedWeekoffsCount,
          records: backupRecordsList
        });
      }
    } catch (bErr) {
      console.warn("⚠️ Failed to write AttendanceBackup (non-fatal):", bErr.message);
    }

    // 🔄 Recalculate summary ONLY for the affected employee (NO deleteMany, NO full-month recalc)
    if (targetMonth && cleanEmployeeId) {
      try {
        console.log("🔍 [bulkUpdateAttendance] Calling calculateSummary for:", {
          month: targetMonth,
          employeeId: cleanEmployeeId
        });
        await exports.calculateSummary(
          { body: { month: targetMonth, employeeId: cleanEmployeeId } },
          { json: () => { } }
        );
      } catch (err) {
        console.warn("⚠️ calculateSummary warning after bulkUpdateAttendance:", err.message);
      }
    } else {
      console.warn("⚠️ [bulkUpdateAttendance] Skipping calculateSummary — missing targetMonth or employeeId:", {
        targetMonth,
        cleanEmployeeId
      });
    }

    return res.json({
      success: true,
      message: `Successfully updated ${updatedCount} attendance records (${skippedWeekoffsCount} week-off days skipped and preserved).`,
      count: updatedCount,
      skippedWeekoffs: skippedWeekoffsCount,
      batchId
    });

  } catch (error) {
    console.error("❌ Error in bulkUpdateAttendance:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.restoreAttendanceBackup = async (req, res) => {
  try {
    const { batchId, backupId, restoredBy } = req.body;
    if (!batchId && !backupId) {
      return res.status(400).json({ success: false, message: "batchId or backupId is required" });
    }

    const AttendanceBackup = require("../models/AttendanceBackup");
    const Attendance = require("../models/Attendance");

    const query = batchId ? { batchId } : { _id: backupId };
    const backup = await AttendanceBackup.findOne(query);

    if (!backup) {
      return res.status(404).json({ success: false, message: "Backup record not found" });
    }

    let restoredCount = 0;
    let deletedNewCount = 0;

    for (const rec of backup.records) {
      if (rec.isNewRecord) {
        // Delete the attendance record that was newly added during bulk update
        if (rec.attendanceId) {
          await Attendance.findByIdAndDelete(rec.attendanceId);
          deletedNewCount++;
        } else if (rec.employeeId && rec.date) {
          const startOfDay = new Date(`${rec.date}T00:00:00.000+05:30`);
          const endOfDay = new Date(`${rec.date}T23:59:59.999+05:30`);
          await Attendance.deleteMany({
            employeeId: rec.employeeId,
            checkInTime: { $gte: startOfDay, $lte: endOfDay }
          });
          deletedNewCount++;
        }
      } else if (rec.previousData) {
        const prev = rec.previousData;
        const targetId = rec.attendanceId || prev._id;

        // Restore multi-punch records if day had multiple punches originally
        if (rec.punchType === "multi_punch" && Array.isArray(rec.allExistingDayRecords) && rec.allExistingDayRecords.length > 1) {
          for (const orig of rec.allExistingDayRecords) {
            await Attendance.findByIdAndUpdate(
              orig._id,
              {
                checkInTime: orig.checkInTime ? new Date(orig.checkInTime) : null,
                checkOutTime: orig.checkOutTime ? new Date(orig.checkOutTime) : null,
                totalHours: orig.totalHours !== undefined ? orig.totalHours : 0,
                hours: orig.hours !== undefined ? orig.hours : 0,
                reason: orig.reason || "Onsite",
                comment: orig.comment || "",
                status: orig.status || (orig.checkOutTime ? "checked-out" : "checked-in"),
                dayType: orig.dayType || null,
                region: orig.region || null,
                onsite: orig.onsite !== undefined ? orig.onsite : false,
                breaks: orig.breaks || [],
                totalBreakMinutes: orig.totalBreakMinutes || 0,
                updatedAt: new Date()
              },
              { upsert: true, new: true, runValidators: false }
            );
          }
        } else {
          // Restore single punch or regular punch
          await Attendance.findByIdAndUpdate(
            targetId,
            {
              checkInTime: prev.checkInTime ? new Date(prev.checkInTime) : null,
              checkOutTime: prev.checkOutTime ? new Date(prev.checkOutTime) : null,
              totalHours: prev.totalHours !== undefined ? prev.totalHours : 0,
              hours: prev.hours !== undefined ? prev.hours : 0,
              reason: prev.reason || "Onsite",
              comment: prev.comment || "",
              status: prev.status || (prev.checkOutTime ? "checked-out" : "checked-in"),
              dayType: prev.dayType || null,
              region: prev.region || null,
              onsite: prev.onsite !== undefined ? prev.onsite : false,
              breaks: prev.breaks || [],
              totalBreakMinutes: prev.totalBreakMinutes || 0,
              updatedAt: new Date()
            },
            { upsert: true, new: true, runValidators: false }
          );
        }

        restoredCount++;
      }
    }

    backup.restored = true;
    backup.restoredAt = new Date();
    backup.restoredBy = restoredBy || "Admin";
    await backup.save();

    if (backup.month) {
      try {
        const AttendanceSummary = require("../models/AttendanceSummary");
        await AttendanceSummary.deleteMany({ month: backup.month });
        await exports.calculateSummary(
          { body: { month: backup.month } },
          { json: () => { } }
        );
      } catch (sumErr) {
        console.warn("⚠️ calculateSummary warning after restore:", sumErr.message);
      }
    }

    summaryCache.flushAll();

    return res.json({
      success: true,
      message: `Backup restored successfully! ${restoredCount} modified records restored, ${deletedNewCount} auto-created records removed.`,
      restoredCount,
      deletedNewCount,
      batchId: backup.batchId
    });

  } catch (error) {
    console.error("❌ Error restoring attendance backup:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

exports.getAttendanceBackups = async (req, res) => {
  try {
    const { employeeId, month, limit = 50 } = req.query;
    const filter = {};
    if (employeeId) {
      filter.$or = [{ employeeId }, { "records.employeeId": employeeId }];
    }
    if (month) filter.month = month;

    const AttendanceBackup = require("../models/AttendanceBackup");
    const backups = await AttendanceBackup.find(filter)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit, 10))
      .lean();

    const formatted = backups.map((b) => {
      let singlePunch = 0;
      let multiPunch = 0;
      let regular = 0;
      let absentCreated = 0;

      (b.records || []).forEach((r) => {
        if (r.punchType === "single_punch") singlePunch++;
        else if (r.punchType === "multi_punch") multiPunch++;
        else if (r.punchType === "absent_created" || r.isNewRecord) absentCreated++;
        else regular++;
      });

      return {
        _id: b._id,
        batchId: b.batchId,
        batchName: b.batchName,
        employeeId: b.employeeId,
        employeeName: b.employeeName,
        month: b.month,
        actionType: b.actionType,
        comment: b.comment,
        totalRecords: b.totalRecords,
        skippedWeekoffs: b.skippedWeekoffs || 0,
        restored: b.restored,
        restoredAt: b.restoredAt,
        restoredBy: b.restoredBy,
        createdAt: b.createdAt,
        breakdown: {
          singlePunch,
          multiPunch,
          regular,
          absentCreated,
        },
        sampleDates: (b.records || []).slice(0, 5).map((r) => r.date),
      };
    });

    return res.json({
      success: true,
      count: formatted.length,
      backups: formatted,
    });
  } catch (error) {
    console.error("❌ Error fetching attendance backups:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};
// =========================================================================
// 🗑️ DELETE ATTENDANCE BACKUP
// =========================================================================
exports.deleteAttendanceBackup = async (req, res) => {
  try {
    const { batchId } = req.params;
    if (!batchId) {
      return res.status(400).json({ success: false, message: "batchId is required" });
    }
    const AttendanceBackup = require("../models/AttendanceBackup");
    await AttendanceBackup.deleteOne({ batchId });
    return res.json({ success: true, message: "Backup deleted successfully" });
  } catch (error) {
    console.error("❌ Error deleting attendance backup:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};


exports.getSingleEmployeePayrollData = async (req, res) => {
  try {
    const { month, employeeId, employeeObjectId } = req.query;

    // ---------- 1. Validate month ----------
    if (!month || !month.match(/^\d{4}-\d{2}$/)) {
      return res.status(400).json({
        success: false,
        message: "Valid month required (YYYY-MM)",
      });
    }
    if (!employeeId && !employeeObjectId) {
      return res.status(400).json({
        success: false,
        message: "employeeId or employeeObjectId required",
      });
    }

    const [year, monthNum] = month.split("-").map(Number);
    const startDate = new Date(year, monthNum - 1, 1, 0, 0, 0, 0);
    const endDate = new Date(year, monthNum, 0, 23, 59, 59, 999);
    const daysInMonth = new Date(year, monthNum, 0).getDate();

    // ---------- 2. Models ----------
    const Employee = require("../models/Employee");
    const Attendance = require("../models/Attendance");
    const Leave = require("../models/Leave");
    const Holiday = require("../models/Holiday");
    const AttendanceSummary = require("../models/AttendanceSummary");
    const WeekOff = require("../models/WeekOff");
    const ClaimedOT = require("../models/ClaimedOT");
    const Shift = require("../models/Shift");

    // ---------- 3. Find employee ----------
    let employeeQuery;
    if (employeeObjectId) {
      employeeQuery = Employee.findById(employeeObjectId);
    } else {
      const trimmed = String(employeeId).trim();
      employeeQuery = Employee.findOne({
        $or: [{ employeeId: trimmed }, { employeeId: Number(trimmed) }],
      });
    }
    const employee = await employeeQuery.lean();
    if (!employee) {
      return res.status(404).json({ success: false, message: "Employee not found" });
    }

    const empIdStr = String(employee.employeeId);

    // ---------- 4. Parallel fetch ----------
    const [
      attendanceRecords,
      leaves,
      allHolidays,
      summaries,
      compOffs,
      weekOffRecords,
      approvedOTClaims,
      allShifts,
    ] = await Promise.all([
      Attendance.find({
        employeeId: empIdStr,
        checkInTime: { $gte: startDate, $lte: endDate },
      }).lean(),

      Leave.find({
        employeeId: empIdStr,
        status: "approved",
        $or: [
          { startDate: { $regex: `^${month}` } },
          { endDate: { $regex: `^${month}` } },
        ],
      }).lean(),

      Holiday.find({ isActive: { $ne: false } }).lean(),

      AttendanceSummary.find({ month, employeeId: empIdStr }).lean(),

      (async () => {
        try {
          const CompOff = require("../models/CompOff");
          return await CompOff.find({
            employeeId: empIdStr,
            status: "approved",
            workDate: { $regex: `^${month}` },
          }).lean();
        } catch (e) {
          return [];
        }
      })(),

      WeekOff.find().sort({ createdAt: -1 }).lean(),

      (async () => {
        try {
          return await ClaimedOT.find({
            employeeId: empIdStr,
            status: "approved",
            date: { $gte: startDate, $lte: endDate },
          }).lean();
        } catch (e) {
          console.error("⚠️ ClaimedOT fetch failed:", e.message);
          return [];
        }
      })(),

      Shift.find({
        $or: [
          { isMasterShift: true, isActive: true },
          { isMasterShift: false, isActive: true },
          { isMasterShift: { $exists: false } },
        ],
      })
        .select(
          "employeeId isMasterShift isActive shiftType shiftName shiftCategory isBrakeShift timeSlots startTime endTime employeeAssignment selectedEmployees"
        )
        .lean(),
    ]);

    // ============================================================================
    // 🚀 ✅ PER-DATE SHIFT RESOLUTION (summary page jaisa — 100% same)
    // ============================================================================

    const HARDCODED = {
      "A": { start: "07:00", end: "17:00" }, "B": { start: "10:00", end: "19:00" },
      "C": { start: "11:00", end: "20:00" }, "D": { start: "09:00", end: "21:00" },
      "E": { start: "07:00", end: "21:30" }, "F": { start: "06:30", end: "22:00" },
      "G": { start: "16:00", end: "23:00" }, "H": { start: "17:00", end: "22:00" },
      "I": { start: "18:00", end: "22:00" }, "J": { start: "10:00", end: "22:00" },
      "K": { start: "10:00", end: "21:30" }, "L": { start: "01:00", end: "12:00" },
      "M": { start: "08:00", end: "14:00" }, "N": { start: "18:00", end: "23:00" },
      "O": { start: "17:00", end: "23:00" }, "P": { start: "06:30", end: "17:00" },
      "S": { start: "06:30", end: "13:00" }, "BR": { start: "07:00", end: "21:30" },
    };

    const parseHM = (t) => {
      if (!t) return null;
      const m = String(t).trim().match(/(\d{1,2})[:.](\d{2})\s*(AM|PM|am|pm)?/i);
      if (!m) return null;
      let h = parseInt(m[1], 10);
      const mn = parseInt(m[2], 10);
      const ampm = m[3] ? m[3].toUpperCase() : null;
      if (ampm === "PM" && h < 12) h += 12;
      if (ampm === "AM" && h === 12) h = 0;
      return { h, m: mn };
    };

    const parseTimeRangePartsGlobal = (range, master) => {
      const out = { startTime: null, endTime: null };
      const splitRange = (r) =>
        String(r || "").split(/[-–]| to /i).map((s) => s.trim()).filter(Boolean);

      if (master?.isBrakeShift && Array.isArray(master.timeSlots) && master.timeSlots.length >= 2) {
        const p1 = splitRange(master.timeSlots[0]?.timeRange);
        const p2 = splitRange(master.timeSlots[1]?.timeRange);
        if (p1[0] && p2[p2.length - 1]) {
          out.startTime = p1[0];
          out.endTime = p2[p2.length - 1];
          return out;
        }
      }
      if (master?.timeSlots?.[0]?.timeRange) {
        const p = splitRange(master.timeSlots[0].timeRange);
        if (p.length >= 2) {
          out.startTime = p[0];
          out.endTime = p[p.length - 1];
          return out;
        }
      }
      if (range) {
        const p = splitRange(range);
        if (p.length >= 2) {
          out.startTime = p[0];
          out.endTime = p[p.length - 1];
        }
      }
      return out;
    };

    const resolveAssignmentForDateGlobal = (assignment, effectiveDateKey) => {
      const ea = assignment?.employeeAssignment || {};
      const monthKey = String(effectiveDateKey || "").slice(0, 7);
      const rangeSchedules = Array.isArray(ea.rangeSchedules) ? ea.rangeSchedules : [];
      const monthlySchedules = Array.isArray(ea.monthlySchedules) ? ea.monthlySchedules : [];

      const matchedRange = rangeSchedules.find(
        (r) => r?.fromDate && r?.toDate && r.fromDate <= effectiveDateKey && r.toDate >= effectiveDateKey
      ) || null;
      const matchedMonth = !matchedRange
        ? (monthlySchedules.find((m) => m?.month === monthKey) || null)
        : null;

      const hasScopedSchedules = monthlySchedules.length > 0 || rangeSchedules.length > 0;
      const legacyMode = ea.assignmentMode || "standard";
      const legacyMonths = Array.isArray(ea.selectedMonths) ? ea.selectedMonths : [];
      const legacyMatches =
        !hasScopedSchedules &&
        (!["monthly", "weekly"].includes(legacyMode) ||
          legacyMonths.length === 0 ||
          legacyMonths.includes(monthKey));

      if (!matchedRange && !matchedMonth && !legacyMatches) {
        return { active: false, mode: "standard", shiftType: null, timeRange: null, weekwiseShifts: [], fromDate: null, toDate: null };
      }

      if (matchedRange) {
        return {
          active: true,
          mode: "standard",
          shiftType: matchedRange.shiftType || assignment?.shiftType || null,
          timeRange: matchedRange.selectedTimeRange || null,
          weekwiseShifts: [],
          fromDate: matchedRange.fromDate,
          toDate: matchedRange.toDate,
        };
      }

      if (matchedMonth) {
        return {
          active: true,
          mode: matchedMonth.assignmentMode || "monthly",
          shiftType: matchedMonth.shiftType || assignment?.shiftType || null,
          timeRange: matchedMonth.selectedTimeRange || null,
          weekwiseShifts: Array.isArray(matchedMonth.weekwiseShifts) ? matchedMonth.weekwiseShifts : [],
          fromDate: null,
          toDate: null,
        };
      }

      return {
        active: Boolean(assignment),
        mode: legacyMode,
        shiftType: assignment?.shiftType || ea.shiftType || null,
        timeRange: ea.selectedTimeRange || null,
        weekwiseShifts: Array.isArray(ea.weekwiseShifts) ? ea.weekwiseShifts : [],
        fromDate: ea.fromDate || null,
        toDate: ea.toDate || null,
      };
    };

    // ── Master shift map + employee shift map ──
    const masterShiftMap = new Map();
    allShifts.filter((s) => s.isMasterShift).forEach((s) => {
      if (s.shiftType) masterShiftMap.set(String(s.shiftType).trim().toUpperCase(), s);
    });

    const shiftMap = {};
    allShifts.forEach((s) => {
      if (s.isMasterShift) return;
      if (s.employeeAssignment?.employeeId) {
        const id = String(s.employeeAssignment.employeeId).trim();
        if (!shiftMap[id] || s.isActive || !shiftMap[id].employeeAssignment) shiftMap[id] = s;
      }
      const addEmp = (emp) => {
        const id = typeof emp === "object" ? emp.employeeId : emp;
        if (id) shiftMap[String(id).trim()] = s;
      };
      s.employeeAssignment?.selectedEmployees?.forEach(addEmp);
      s.selectedEmployees?.forEach(addEmp);
    });

    // ── Default date key for this month (month start / today) ──
    const todayISTKey = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const currentMonthIST = todayISTKey.slice(0, 7);
    const defaultDateKeyForMonth =
      month === currentMonthIST ? todayISTKey : `${month}-01`;

    // ── Per-date timings resolver (summary jaisa) ──
    const timingCache = {};
    const getShiftTimings = (empId, dateKey = null) => {
      const effectiveDateKey =
        typeof dateKey === "string" && dateKey.length >= 10
          ? dateKey.slice(0, 10)
          : defaultDateKeyForMonth;
      const dayNum = parseInt(effectiveDateKey.slice(8, 10), 10) || 1;
      const weekNum = Math.min(5, Math.ceil(dayNum / 7));

      const cacheKey = `${empId}:${effectiveDateKey}`;
      if (timingCache[cacheKey]) return timingCache[cacheKey];

      const assignment = shiftMap[String(empId).trim()];
      const ea = assignment?.employeeAssignment || {};
      const resolved = resolveAssignmentForDateGlobal(assignment, effectiveDateKey);
      const assignmentMode = resolved.mode || "standard";

      let start = null, end = null, shiftType = null;

      const weekShift =
        resolved.active && assignmentMode === "weekly" && Array.isArray(resolved.weekwiseShifts)
          ? resolved.weekwiseShifts.find((w) => Number(w.week) === weekNum && w.shiftType)
          : null;

      if (weekShift) {
        shiftType = String(weekShift.shiftType).trim().toUpperCase();
        const wMaster = masterShiftMap.get(shiftType);
        const parsed = parseTimeRangePartsGlobal(weekShift.timeRange, wMaster);
        start = parsed.startTime;
        end = parsed.endTime;
      } else if (assignment && resolved.active) {
        shiftType = resolved.shiftType || assignment.shiftType || ea.shiftType;
        const bMaster = shiftType ? masterShiftMap.get(String(shiftType).trim().toUpperCase()) : null;
        if (resolved.timeRange) {
          const parsed = parseTimeRangePartsGlobal(resolved.timeRange, bMaster || assignment);
          start = parsed.startTime;
          end = parsed.endTime;
        } else if (ea.startTime && ea.endTime) {
          start = String(ea.startTime).trim();
          end = String(ea.endTime).trim();
        } else if (ea.selectedTimeRange) {
          const parsed = parseTimeRangePartsGlobal(ea.selectedTimeRange, bMaster || assignment);
          start = parsed.startTime;
          end = parsed.endTime;
        } else if (assignment.startTime && assignment.endTime) {
          start = String(assignment.startTime).trim();
          end = String(assignment.endTime).trim();
        } else if (bMaster) {
          const parsed = parseTimeRangePartsGlobal(null, bMaster);
          start = parsed.startTime;
          end = parsed.endTime;
        }
      }

      if (!shiftType && employee?.shiftType) shiftType = employee.shiftType;
      if ((!start || !end) && shiftType) {
        const mShift = masterShiftMap.get(String(shiftType).trim().toUpperCase());
        if (mShift) {
          const parsed = parseTimeRangePartsGlobal(null, mShift);
          start = start || parsed.startTime;
          end = end || parsed.endTime;
        }
      }
      if ((!start || !end) && shiftType && HARDCODED[shiftType]) {
        start = start || HARDCODED[shiftType].start;
        end = end || HARDCODED[shiftType].end;
      }
      if (!start && employee?.shiftStart) start = employee.shiftStart;
      if (!end && employee?.shiftEnd) end = employee.shiftEnd;
      if (!start) start = "09:00";
      if (!end) end = "18:00";

      const st = parseHM(start) || { h: 9, m: 0 };
      const en = parseHM(end) || { h: 18, m: 0 };
      const result = {
        start: `${String(st.h).padStart(2, "0")}:${String(st.m).padStart(2, "0")}`,
        end: `${String(en.h).padStart(2, "0")}:${String(en.m).padStart(2, "0")}`,
        startHour: st.h,
        startMinute: st.m,
        endHour: en.h,
        endMinute: en.m,
        shiftType,
        assignmentMode,
        weekNum,
      };
      timingCache[cacheKey] = result;
      return result;
    };

    const hoursCache = {};
    const getShiftHours = (empId, dateKey = null) => {
      const effectiveDateKey =
        typeof dateKey === "string" && dateKey.length >= 10
          ? dateKey.slice(0, 10)
          : defaultDateKeyForMonth;
      const cacheKey = `${empId}:${effectiveDateKey}`;
      if (hoursCache[cacheKey] !== undefined) return hoursCache[cacheKey];
      const t = getShiftTimings(empId, effectiveDateKey);
      let sm = t.startHour * 60 + t.startMinute;
      let em = t.endHour * 60 + t.endMinute;
      if (em <= sm) em += 1440;
      const h = (em - sm) / 60;
      const out =
        h > 0 && h < 24
          ? +h.toFixed(2)
          : employee?.shiftHours > 0
            ? employee.shiftHours
            : 9;
      hoursCache[cacheKey] = out;
      return out;
    };

    // ✅ Default month ke resolved shift (response ke liye)
    const defaultTimings = getShiftTimings(empIdStr, defaultDateKeyForMonth);
    const shiftHours = getShiftHours(empIdStr, defaultDateKeyForMonth);
    const resolvedDefault = resolveAssignmentForDateGlobal(shiftMap[empIdStr], defaultDateKeyForMonth);

    // ---------- 5. Department-wise holiday filter ----------
    const empDept = (employee.department || "").trim().toLowerCase();
    const myHolidays = allHolidays.filter((h) => {
      let depts = [];
      if (Array.isArray(h.departments) && h.departments.length > 0) {
        depts = h.departments;
      } else if (h.department && typeof h.department === "string") {
        const depStr = h.department.trim();
        if (
          depStr.toLowerCase() !== "all" &&
          depStr.toLowerCase() !== "all departments"
        ) {
          depts = depStr.split(",").map((d) => d.trim()).filter(Boolean);
        }
      }
      if (depts.length === 0) return true;
      if (depts.some((d) => ["all", "all departments"].includes(d.toLowerCase()))) return true;
      if (!empDept) return true;
      return depts.some((d) => d.toLowerCase().trim() === empDept);
    });

    // ============================================================================
    // 🚀 WEEK OFF DATES CALCULATION
    // ============================================================================
    const WEEK_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const DAY_MAP = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };

    const resolveDayName = (dayName) => {
      if (!dayName) return "";
      if (dayName.length === 3) return WEEK_DAYS.find((d) => d.startsWith(dayName)) || dayName;
      return dayName;
    };

    const generateWeeklyDates = (yearVal, monthVal, dayName) => {
      const daysInM = new Date(yearVal, monthVal, 0).getDate();
      const targetDay = DAY_MAP[resolveDayName(dayName)];
      if (targetDay === undefined) return [];
      const dates = [];
      for (let day = 1; day <= daysInM; day++) {
        const d = new Date(yearVal, monthVal - 1, day);
        if (d.getDay() === targetDay) {
          dates.push(`${yearVal}-${String(monthVal).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
        }
      }
      return dates;
    };

    const calculateWeekOffDatesFromRecord = (record, targetMonth) => {
      const [y, m] = targetMonth.split("-").map(Number);
      const daysInM = new Date(y, m, 0).getDate();
      const dates = [];
      const pushDate = (day) => {
        if (day >= 1 && day <= daysInM) {
          dates.push(`${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
        }
      };
      const hasSpecificMonths =
        Array.isArray(record.selectedMonths) && record.selectedMonths.length > 0;
      if (hasSpecificMonths && !record.selectedMonths.includes(targetMonth)) {
        if (Array.isArray(record.specificDates)) {
          return record.specificDates.filter((d) => d.startsWith(targetMonth));
        }
        return [];
      }
      const selectionMode = record.selectionMode || "weekly";
      if (selectionMode === "weekly" && Array.isArray(record.weekOffDays)) {
        record.weekOffDays.forEach((dayName) => {
          const targetDay = DAY_MAP[resolveDayName(dayName)];
          if (targetDay === undefined) return;
          for (let day = 1; day <= daysInM; day++) {
            const d = new Date(y, m - 1, day);
            if (d.getDay() === targetDay) pushDate(day);
          }
        });
      }
      if (selectionMode === "weekwise" && Array.isArray(record.weekwiseSelection)) {
        record.weekwiseSelection.forEach(({ week, day }) => {
          const targetDay = DAY_MAP[resolveDayName(day)];
          if (targetDay === undefined) return;
          const firstDayOfMonth = new Date(y, m - 1, 1);
          const offset = (targetDay - firstDayOfMonth.getDay() + 7) % 7;
          pushDate(1 + offset + (week - 1) * 7);
        });
      }
      if (selectionMode === "monthly" && Array.isArray(record.monthlyPattern)) {
        record.monthlyPattern.forEach(({ occurrence, day }) => {
          const targetDay = DAY_MAP[resolveDayName(day)];
          if (targetDay === undefined) return;
          const matching = [];
          for (let d = 1; d <= daysInM; d++) {
            if (new Date(y, m - 1, d).getDay() === targetDay) matching.push(d);
          }
          const occMap = { "1st": 1, "2nd": 2, "3rd": 3, "4th": 4, last: -1 };
          const occ = occMap[occurrence];
          if (occ === -1) pushDate(matching[matching.length - 1]);
          else if (occ && matching[occ - 1]) pushDate(matching[occ - 1]);
        });
      }
      if (Array.isArray(record.specificDates)) {
        record.specificDates.forEach((d) => {
          if (d.startsWith(targetMonth)) dates.push(d);
        });
      }
      return Array.from(new Set(dates)).sort();
    };

    const fallbackWeekOffDay = employee.weekOffDay || "Sunday";
    const specific = weekOffRecords.find(
      (rec) =>
        !rec.selectAllEmployees &&
        rec.selectedEmployees?.some((e) => String(e.employeeId) === empIdStr)
    );
    const record = specific || weekOffRecords.find((rec) => rec.selectAllEmployees === true);

    let weekOffDates = [];
    if (record) weekOffDates = calculateWeekOffDatesFromRecord(record, month);
    if (!weekOffDates || weekOffDates.length === 0) {
      weekOffDates = generateWeeklyDates(year, monthNum, fallbackWeekOffDay);
    }

    // ============================================================================
    // 🚀 SALARY CALCULATION (EXACT BULK LOGIC)
    // ============================================================================
    const formatDateLocal = (date) => {
      const d = new Date(date);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };

    const weekOffPerMonth = employee.weekOffPerMonth || 4;
    const weekOffDateSet = new Set(weekOffDates);
    const monthPrefix = `${year}-${String(monthNum).padStart(2, "0")}`;

    // ✅ EXACT BULK: Group attendance by date (Array of records)
    const attendanceByDate = {};
    attendanceRecords.forEach((rec) => {
      if (!rec.checkInTime) return;
      const dk = formatDateLocal(rec.checkInTime);
      (attendanceByDate[dk] ??= []).push(rec);
    });

    let presentDays = 0, halfDays = 0, totalWorkingDays = 0, lateDays = 0;
    let totalOT = 0;

    for (const dateKey in attendanceByDate) {
      if (!dateKey.startsWith(monthPrefix)) continue;

      const recs = attendanceByDate[dateKey];
      const dayTimings = getShiftTimings(empIdStr, dateKey);
      const dayShiftHrs = getShiftHours(empIdStr, dateKey);

      let maxHours = 0, bestRec = recs[0];
      for (const r of recs) {
        const h = r.totalHours || r.hours || 0;
        if (h >= maxHours) { maxHours = h; bestRec = r; }
      }

      const type = calculateShiftDayType(maxHours, dayShiftHrs);

      if (type === "full") {
        presentDays++;
        totalWorkingDays += 1;
      } else if (type === "half") {
        halfDays++;
        totalWorkingDays += 0.5;
      }

      // Late Logic
      if (bestRec?.checkInTime) {
        const checkIn = new Date(bestRec.checkInTime);
        const shiftStart = new Date(checkIn);
        shiftStart.setHours(dayTimings.startHour, dayTimings.startMinute, 0, 0);

        const graceTime = new Date(shiftStart.getTime() + 5 * 60000);
        if (checkIn > graceTime) {
          lateDays++;
        }
      }

      const ot = maxHours - dayShiftHrs;
      if (ot > 0.5) totalOT += ot;
    }

    // attendance map (for weekoff/holiday logic)
    const attendanceMap = new Map();
    attendanceRecords.forEach((rec) => {
      if (!rec.date && !rec.checkInTime) return;
      const dateKey = formatDateLocal(rec.date || rec.checkInTime);
      let hours = 0;
      if (rec.totalHours && parseFloat(rec.totalHours) > 0) hours = parseFloat(rec.totalHours);
      else if (rec.workingHours && parseFloat(rec.workingHours) > 0) hours = parseFloat(rec.workingHours);
      else if (rec.checkInTime && rec.checkOutTime) {
        hours = (new Date(rec.checkOutTime) - new Date(rec.checkInTime)) / (1000 * 60 * 60);
      }
      if (hours > 0) attendanceMap.set(dateKey, (attendanceMap.get(dateKey) || 0) + hours);
    });

    // leaves by date
    const leaveDateSet = new Set();
    leaves.forEach((l) => {
      const s = new Date(l.startDate);
      const e = new Date(l.endDate);
      for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
        leaveDateSet.add(formatDateLocal(d));
      }
    });

    const isLeaveDay = (dateKey) => leaveDateSet.has(dateKey);

    // holidays (dept-filtered, range expand)
    const holidayDateSet = new Set();
    myHolidays.forEach((h) => {
      if (!h.fromDate || !h.toDate) return;
      const s = new Date(h.fromDate + "T00:00:00");
      const e = new Date(h.toDate + "T00:00:00");
      for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
        const key = formatDateLocal(d);
        if (key.startsWith(month)) holidayDateSet.add(key);
      }
    });

    // weekoff split (EXACT BULK LOGIC)
    let rawUsedWeekOffs = 0;
    let workedOnWeekOff = 0;

    Array.from(weekOffDateSet).forEach((dk) => {
      if (!dk.startsWith(monthPrefix)) return;
      const dayRecs = attendanceByDate[dk] || [];
      const hrs = dayRecs.reduce((s, r) => s + (r.totalHours || r.hours || 0), 0);

      if (isLeaveDay(dk)) rawUsedWeekOffs++;
      else if (hrs > 0) workedOnWeekOff++;
      else rawUsedWeekOffs++;
    });

    const weekOffDatesInMonth = Array.from(weekOffDateSet).filter((dk) => dk.startsWith(monthPrefix)).length;
    const weekOffCap = weekOffDatesInMonth > 0 ? weekOffDatesInMonth : (weekOffPerMonth || 4);

    const earnedWeekOffs = Math.min(
      Math.floor(totalWorkingDays / (weekOffCap === 5 ? 4 : 5)),
      weekOffCap
    );
    const usedWeekOffs = Math.min(rawUsedWeekOffs, earnedWeekOffs);
    const unearnedAbsentDays = Math.max(0, rawUsedWeekOffs - earnedWeekOffs);

    let holidayCount = 0;
    (myHolidays || []).forEach((h) => {
      if (h.isActive === false) return;
      if (!h.fromDate || !h.toDate) return;
      const endKey = String(h.toDate).slice(0, 10);
      let dk = String(h.fromDate).slice(0, 10);
      for (let guard = 0; dk <= endKey && guard < 400; guard++, dk = formatDateLocal(new Date(new Date(dk).getTime() + 86400000))) {
        if (!dk.startsWith(monthPrefix)) continue;
        const todayKey = formatDateLocal(new Date());
        if (dk > todayKey) continue;
        if (attendanceByDate[dk]?.length > 0) continue;
        if (weekOffDateSet.has(dk)) continue;
        if (isLeaveDay(dk)) continue;
        holidayCount++;
      }
    });

    // salary — month-wise increments resolve (inline)
    let salaryForMonth = employee.salaryPerMonth || 0;
    const activeIncrements = (employee.salaryIncrements || []).filter((inc) => inc.isActive !== false);

    if (activeIncrements.length > 0) {
      const targetMonthStr = month;
      const applicableIncrements = activeIncrements
        .filter((inc) => {
          if (!inc.effectiveFrom) return false;
          const incMonthStr = formatDateLocal(inc.effectiveFrom).slice(0, 7);
          return incMonthStr <= targetMonthStr;
        })
        .sort((a, b) => new Date(b.effectiveFrom) - new Date(a.effectiveFrom));

      if (applicableIncrements.length > 0) {
        salaryForMonth = applicableIncrements[0].newSalaryPerMonth ?? employee.salaryPerMonth ?? 0;
      } else {
        const earliest = [...activeIncrements].sort(
          (a, b) => new Date(a.effectiveFrom) - new Date(b.effectiveFrom)
        )[0];
        salaryForMonth = earliest.oldSalaryPerMonth ?? 0;
      }
    }
    const dailyRate = salaryForMonth > 0 ? salaryForMonth / daysInMonth : 0;
    const originalSalary = activeIncrements.length > 0
      ? [...activeIncrements].sort((a, b) => new Date(a.effectiveFrom) - new Date(b.effectiveFrom))[0].oldSalaryPerMonth ?? 0
      : employee.salaryPerMonth || 0;

    // compoffs
    const compOffDays = compOffs.reduce((s, c) => s + (c.count || 1), 0);
    const compOffAmount = compOffDays * dailyRate;
    const payablePresentDays = presentDays + halfDays * 0.5;

    let baseCalculatedSalary = 0;
    if (salaryForMonth > 0 && daysInMonth > 0) {
      if (presentDays === 0 && halfDays === 0 && usedWeekOffs === 0 && compOffDays === 0 && holidayCount === 0) {
        baseCalculatedSalary = 0;
      } else {
        const effectivePaidDaysRaw = payablePresentDays + usedWeekOffs + compOffDays + holidayCount;
        baseCalculatedSalary = Math.round(Math.min(effectivePaidDaysRaw, daysInMonth) * dailyRate);
      }
    }

    // raw OT (for display) — ✅ per-date shift hours
    let totalOTHours = totalOT;
    totalOTHours = Number(totalOTHours.toFixed(2));
    const formattedOTHours = `${Math.floor(totalOTHours)}h ${Math.round((totalOTHours - Math.floor(totalOTHours)) * 60)}m`;

    // ✅ APPROVED OT FROM CLAIMED_OT
    let approvedOTAmount = 0;
    let approvedOTHours = 0;
    let approvedOTCount = 0;

    (approvedOTClaims || []).forEach((claim) => {
      approvedOTAmount += Number(claim.otAmount) || 0;
      approvedOTHours += Number(claim.otHours) || 0;
      approvedOTCount += 1;
    });

    approvedOTAmount = Math.round(approvedOTAmount);
    approvedOTHours = Number(approvedOTHours.toFixed(2));

    const finalOTAmount = approvedOTAmount > 0 ? approvedOTAmount : 0;
    const finalPay = Math.max(0, Math.round(baseCalculatedSalary + finalOTAmount));

    // leaves breakdown
    const leavesBreakdown = { CL: 0, SL: 0, EL: 0, COFF: 0, LOP: 0, Other: 0, leaveDetails: [] };
    leaves.forEach((l) => {
      const lType = (l.leaveType || "Other").toLowerCase();
      const s = new Date(l.startDate);
      const e = new Date(l.endDate);
      let days = Math.ceil(Math.abs(e - s) / (1000 * 60 * 60 * 24)) + 1;
      const typeMap = {
        "casual": "CL", "casual leave": "CL",
        "sick": "SL", "sick leave": "SL",
        "earned": "EL", "earned leave": "EL",
        "comp off": "COFF", "comp": "COFF",
      };
      const key = typeMap[lType] || "Other";
      leavesBreakdown[key] += days;
      leavesBreakdown.leaveDetails.push({
        type: l.leaveType || "Other",
        startDate: l.startDate,
        endDate: l.endDate,
        days,
        reason: l.reason || "",
        status: l.status || "pending",
      });
    });

    // ✅ Yahan leavesCount calculate kiya gaya hai taaki error na aaye
    const leavesCount = leavesBreakdown.CL + leavesBreakdown.SL + leavesBreakdown.EL + leavesBreakdown.COFF + leavesBreakdown.LOP + leavesBreakdown.Other;

    // month flags
    const today = new Date();
    const todayMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    const isHistoricalMonth = month < todayMonth;
    const isCurrentMonth = month === todayMonth;
    const canDownload = isHistoricalMonth || (isCurrentMonth && today.getDate() >= daysInMonth);
    const includeWeekOffInSalary = isHistoricalMonth || (isCurrentMonth && today.getDate() >= 26);

    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const monthFormatted = `${monthNames[monthNum - 1]} ${year}`;

    const invoiceUrl = `${req.protocol}://${req.get('host')}/api/attendancesummary/download-invoice/${employee.employeeId}?month=${month}`;

    const lopDays = Math.max(0, daysInMonth - (payablePresentDays + usedWeekOffs + compOffDays + holidayCount));
    const lopAmount = Math.round(lopDays * dailyRate);
    const halfDayDeduction = Math.round(halfDays * 0.5 * dailyRate);

    // ---------- 6. Build single record ----------
    const recordData = {
      month,
      monthFormatted,
      monthDays: daysInMonth,

      presentDays,
      halfDays,
      halfDayWorking: halfDays,
      totalWorkingDays,
      workingDays: totalWorkingDays,
      fullDayNotWorking: 0,
      overTimeHours: totalOTHours,
      overTimeHoursFormatted: formattedOTHours,

      weekOffs: usedWeekOffs,
      earnedWeekOffs,
      defaultWeekOffs: weekOffPerMonth,
      targetWeekOffCount: weekOffCap,
      maxAllowedWeekOffs: weekOffCap,
      totalWeekOffDays: weekOffDatesInMonth,
      weekOffDates,
      weekOffDay: employee.weekOffDay || "Sunday",

      salaryPerMonth: salaryForMonth,
      originalSalary,
      salaryPerDay: dailyRate.toFixed(2),
      dailyRate: dailyRate.toFixed(2),
      calculatedSalary: baseCalculatedSalary,
      baseCalculatedSalary,
      finalPay,
      finalOTAmount,
      otAmount: finalOTAmount,
      hasApprovedOT: approvedOTAmount > 0,
      approvedOTAmount,
      approvedOTHours,
      approvedOTClaimCount: approvedOTCount,

      holidayCount,
      holidayDays: holidayCount,
      holidayPay: Math.round(holidayCount * dailyRate),
      holidayDates: Array.from(holidayDateSet).sort(),

      compOffEarned: compOffDays,
      compOffUsed: 0,
      compOffBalance: compOffDays,
      totalLeaves: leavesCount,
      lopDays,
      lopAmount,
      halfDayDeduction,
      leavesBreakdown,

      expectedWorkingDays: totalWorkingDays,
      payablePresentDays,
      carryForwardDays: workedOnWeekOff,

      includeWeekOffInSalary,
      isHistoricalMonth,
      isCurrentMonth,
      canDownload,

      invoiceUrl,
      incrementDetails: null,

      employeeId: employee.employeeId,
      name: employee.name,
      department: employee.department,
      designation: employee.designation || employee.role,
      role: employee.role || employee.designation,
      shiftHours,
      shiftStart: defaultTimings.start,
      shiftEnd: defaultTimings.end,
      shiftType: defaultTimings.shiftType,
      assignmentMode: resolvedDefault.mode || "standard",
      joiningDate: employee.joinDate || employee.joiningDate || "",
      location: employee.location || "",
      bankAccount: employee.bankAccount || employee.bankAccountNo || "",
      bankName: employee.bankName || "",
      panNo: employee.panCard || employee.panNumber || "",
      pfNo: employee.pfNumber || employee.pfNo || "",
      uanNo: employee.uanNumber || employee.uanNo || "",
      esicNo: employee.esicNumber || employee.esicNo || "",
      branch: employee.branch || "",
      basicPay: employee.basicPay || 0,
      hra: employee.hra || 0,
      conveyanceAllowance: employee.conveyanceAllowance || 0,
      medicalAllowance: employee.medicalAllowance || 0,
      performanceAllowance: employee.performanceAllowance || 0,
      specialAllowance: employee.specialAllowance || 0,
      gmcAmount: employee.gmc || employee.gmcAmount || 0,
      ptax: employee.ptax || employee.profTax || 0,
      otherDeductions: employee.otherDeductions || 0,
    };

    // ---------- 7. Stats ----------
    const stats = {
      totalRecords: 1,
      totalNetPay: recordData.finalPay,
      payslipsAvailable: recordData.canDownload ? 1 : 0,
      avgSalary: recordData.finalPay,
      totalHolidayPay: recordData.holidayPay,
      totalOTPay: recordData.approvedOTAmount,
    };

    return res.json({
      success: true,
      employee: {
        _id: employee._id,
        employeeId: employee.employeeId,
        name: employee.name,
        department: employee.department,
        designation: employee.designation || employee.role,
      },
      stats,
      data: [recordData],
    });
  } catch (error) {
    console.error("❌ Single payroll error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};


// ============================================================================
// 🚀 DOWNLOAD INVOICE PDF API
// GET /attendancesummary/download-invoice/:employeeId?month=YYYY-MM
// ============================================================================

const { generateInvoiceHTML } = require("../utils/payslipStorage");

exports.downloadInvoicePDF = async (req, res) => {
  try {
    const { employeeId } = req.params;
    const { month } = req.query;

    if (!month || !month.match(/^\d{4}-\d{2}$/)) {
      return res.status(400).json({ success: false, message: "Valid month required (YYYY-MM)" });
    }

    // 1. Single payroll data nikaalo
    const mockReq = {
      query: { month, employeeId: employeeId },
      protocol: req.protocol,
      get: req.get.bind(req),
    };

    let recordData = null;
    const mockRes = {
      json: (data) => { recordData = data.data[0]; },
      status: (code) => ({
        json: (err) => { throw new Error(err.message); },
      }),
    };

    await exports.getSingleEmployeePayrollData(mockReq, mockRes);

    if (!recordData) {
      return res.status(404).json({ success: false, message: "Payroll data not found" });
    }

    // 2. HTML generate karo
    const html = generateInvoiceHTML(recordData);

    // 3. Puppeteer se PDF banao
    const puppeteer = require("puppeteer");
    const browser = await puppeteer.launch({
      headless: "new",
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });
    const page = await browser.newPage();

    await page.setContent(html, { waitUntil: "networkidle0" });

    const pdfBuffer = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "10mm", right: "10mm", bottom: "10mm", left: "10mm" },
    });
    await browser.close();

    // 4. Send PDF (👇 YAHAN CHANGE HUA HAI 👇)
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Payslip_${employeeId}_${month}.pdf"`, // attachment -> inline
      "Content-Length": pdfBuffer.length,
    });

    res.end(pdfBuffer);

  } catch (error) {
    console.error("❌ Invoice download error:", error.message);
    res.status(500).json({ success: false, message: error.message });
  }
};


exports.getPayrollDashboardStats = async (req, res) => {
  try {
    const t0 = Date.now();
    const { month } = req.query;

    if (!month || !month.match(/^\d{4}-\d{2}$/)) {
      return res.status(400).json({
        success: false,
        message: "Valid month required (YYYY-MM)",
      });
    }

    // ✅ Frontend localStorage data (same as bulk API)
    const parseJSONSafe = (val, fallback) => {
      if (!val) return fallback;
      if (typeof val === "object") return val;
      try {
        return JSON.parse(val);
      } catch {
        return fallback;
      }
    };

    const body = req.body || {};
    const query = req.query || {};

    const manualDeductionMap = parseJSONSafe(
      body.manualDeductionMap || query.manualDeductionMap,
      {}
    );
    const otAppliedMap = parseJSONSafe(
      body.otAppliedMap || query.otAppliedMap,
      {}
    );
    const selectedOTEmployeesRaw = parseJSONSafe(
      body.selectedOTEmployees || query.selectedOTEmployees,
      []
    );
    const otStatusMap = parseJSONSafe(
      body.otStatusMap || query.otStatusMap,
      {}
    );
    const otMultiplierMap = parseJSONSafe(
      body.otMultiplierMap || query.otMultiplierMap,
      {}
    );
    const statusMap = parseJSONSafe(
      body.statusMap || query.statusMap,
      {}
    );
    const statusTimeMap = parseJSONSafe(
      body.statusTimeMap || query.statusTimeMap,
      {}
    );

    const selectedOTSet = new Set(
      (Array.isArray(selectedOTEmployeesRaw)
        ? selectedOTEmployeesRaw
        : []
      ).map(String)
    );

    const [year, monthNum] = month.split("-").map(Number);

    const IST_MS = 330 * 60 * 1000;
    const toDateKey = (date) => {
      const t = new Date(date).getTime();
      if (isNaN(t)) return "";
      return new Date(t + IST_MS).toISOString().slice(0, 10);
    };
    const addDaysKey = (key, n) => {
      const [y, m, d] = key.split("-").map(Number);
      return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
    };
    const todayKey = toDateKey(Date.now());
    const startDate = new Date(Date.UTC(year, monthNum - 1, 1) - IST_MS);
    const endDate = new Date(Date.UTC(year, monthNum, 1) - IST_MS - 1);
    const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
    const monthPrefix = `${year}-${String(monthNum).padStart(2, "0")}`;

    const EMP_FIELDS =
      "employeeId name department role designation joinDate joiningDate salaryPerMonth originalSalary salaryIncrements shiftHours weekOffDay weekOffPerMonth weekOffType bankAccount bankAccountNo panCard panNumber pfNumber pfNo uanNumber uanNo esicNumber esicNo branch basicPay hra conveyanceAllowance medicalAllowance performanceAllowance specialAllowance gmc gmcAmount ptax profTax otherDeductions status isActive isHidden hidden";
    const ATT_FIELDS =
      "employeeId date checkInTime checkOutTime totalHours workingHours hours";

    const Employee = require("../models/Employee");
    const Attendance = require("../models/Attendance");
    const Leave = require("../models/Leave");
    const Holiday = require("../models/Holiday");
    const AttendanceSummary = require("../models/AttendanceSummary");
    const WeekOff = require("../models/WeekOff");
    const Shift = require("../models/Shift"); // ✅ NEW — shift resolution ke liye

    // ✅ NEW — same helpers jo getSummaryPageData / getBulkPayrollData mein hain.
    // Agar shared util file bana rakhi hai to wahan se import karo.
    // Warna yahan apne existing implementations paste kar do.
    const parseTimeRangePartsGlobal = (range, fallback) => {
      // 👇 apna existing implementation yahan paste karo
    };
    const parseHM = (t) => {
      // 👇 apna existing implementation yahan paste karo
    };
    const HARDCODED = {
      // 👇 apna existing implementation yahan paste karo
    };

    let OTClaim;
    for (const name of ["ClaimedOT", "OTClaim", "ClaimedOt"]) {
      try {
        OTClaim = require(`../models/${name}`);
        if (OTClaim) break;
      } catch (e) { }
    }

    const empQuery = Employee.find({});
    empQuery.select(EMP_FIELDS);
    const attQuery = Attendance.find({
      checkInTime: { $gte: startDate, $lte: endDate },
    });
    attQuery.select(ATT_FIELDS);

    const tDb0 = Date.now();
    const [
      employees,
      attendanceRecords,
      leaves,
      holidays,
      summaries,
      compOffs,
      weekOffRecords,
      approvedOTClaims,
      allShifts, // ✅ NEW
    ] = await Promise.all([
      empQuery.lean(),
      attQuery.lean(),
      Leave.find({
        status: "approved",
        $or: [
          { startDate: { $regex: `^${month}` } },
          { endDate: { $regex: `^${month}` } },
        ],
      })
        .select("employeeId startDate endDate leaveType reason status")
        .lean(),
      Holiday.find({
        isActive: { $ne: false },
        $or: [
          { fromDate: { $regex: `^${month}` } },
          { toDate: { $regex: `^${month}` } },
        ],
      })
        .select("name fromDate toDate type departments department isActive")
        .lean(),
      AttendanceSummary.find({ month })
        .select(
          "employeeId month paymentStatus overTimeHours role fullDayNotWorking statusUpdatedAt updatedAt"
        )
        .lean(),
      (async () => {
        try {
          const CompOff = require("../models/CompOff");
          return await CompOff.find({
            status: "approved",
            workDate: { $regex: `^${month}` },
          })
            .select("employeeId workDate count reason")
            .lean();
        } catch (e) {
          return [];
        }
      })(),
      WeekOff.find().sort({ createdAt: -1 }).lean(),
      (async () => {
        if (!OTClaim) return [];
        const statusQ = { $regex: /^approved$/i };
        try {
          const from = new Date(startDate.getTime() - 2 * 86400000);
          const to = new Date(endDate.getTime() + 2 * 86400000);
          const rows = await OTClaim.find({
            status: statusQ,
            date: { $gte: from, $lte: to },
          }).lean();
          if (rows.length > 0) return rows;
        } catch (e) { }
        return OTClaim.find({ status: statusQ }).lean();
      })(),
      // ✅ NEW — bilkul summary / bulk jaisi query
      Shift.find({
        $or: [
          { isMasterShift: true, isActive: true },
          { isMasterShift: false, isActive: true },
          { isMasterShift: { $exists: false } },
        ],
      })
        .select(
          "employeeId isMasterShift isActive shiftType shiftName shiftCategory isBrakeShift timeSlots startTime endTime employeeAssignment selectedEmployees"
        )
        .lean(),
    ]);
    const dbMs = Date.now() - tDb0;

    // ============ HELPERS (same as bulk API) ============
    const formatDateLocal = toDateKey;

    const isEmployeeHidden = (emp) => {
      if (!emp) return false;
      const status = String(emp.status || "").toLowerCase().trim();
      if (status === "inactive") return true;
      if (status === "hidden") return true;
      if (emp.isActive === false) return true;
      if (emp.isHidden === true) return true;
      if (emp.hidden === true) return true;
      return false;
    };

    const WEEK_DAYS = [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ];
    const DAY_MAP = {
      Sunday: 0,
      Monday: 1,
      Tuesday: 2,
      Wednesday: 3,
      Thursday: 4,
      Friday: 5,
      Saturday: 6,
    };

    const resolveDayName = (dayName) => {
      if (!dayName) return "";
      if (dayName.length === 3)
        return WEEK_DAYS.find((d) => d.startsWith(dayName)) || dayName;
      return dayName;
    };

    const generateWeeklyDates = (yearVal, monthVal, dayName) => {
      const daysInM = new Date(yearVal, monthVal, 0).getDate();
      const targetDay = DAY_MAP[resolveDayName(dayName)];
      if (targetDay === undefined) return [];
      const dates = [];
      for (let day = 1; day <= daysInM; day++) {
        const d = new Date(yearVal, monthVal - 1, day);
        if (d.getDay() === targetDay) {
          dates.push(
            `${yearVal}-${String(monthVal).padStart(2, "0")}-${String(
              day
            ).padStart(2, "0")}`
          );
        }
      }
      return dates;
    };

    const calculateWeekOffDatesFromRecord = (record, targetMonth) => {
      const [y, m] = targetMonth.split("-").map(Number);
      const daysInM = new Date(y, m, 0).getDate();
      const dates = [];
      const pushDate = (day) => {
        if (day >= 1 && day <= daysInM)
          dates.push(
            `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`
          );
      };

      const hasSpecificMonths =
        Array.isArray(record.selectedMonths) && record.selectedMonths.length > 0;
      if (hasSpecificMonths && !record.selectedMonths.includes(targetMonth)) {
        if (Array.isArray(record.specificDates))
          return record.specificDates.filter((d) => d.startsWith(targetMonth));
        return [];
      }

      const selectionMode = record.selectionMode || "weekly";
      if (selectionMode === "weekly" && Array.isArray(record.weekOffDays)) {
        record.weekOffDays.forEach((dayName) => {
          const targetDay = DAY_MAP[resolveDayName(dayName)];
          if (targetDay === undefined) return;
          for (let day = 1; day <= daysInM; day++) {
            const d = new Date(y, m - 1, day);
            if (d.getDay() === targetDay) pushDate(day);
          }
        });
      }
      if (
        selectionMode === "weekwise" &&
        Array.isArray(record.weekwiseSelection)
      ) {
        record.weekwiseSelection.forEach(({ week, day }) => {
          const targetDay = DAY_MAP[resolveDayName(day)];
          if (targetDay === undefined) return;
          const firstDayOfMonth = new Date(y, m - 1, 1);
          const offset = (targetDay - firstDayOfMonth.getDay() + 7) % 7;
          pushDate(1 + offset + (week - 1) * 7);
        });
      }
      if (
        selectionMode === "monthly" &&
        Array.isArray(record.monthlyPattern)
      ) {
        record.monthlyPattern.forEach(({ occurrence, day }) => {
          const targetDay = DAY_MAP[resolveDayName(day)];
          if (targetDay === undefined) return;
          const matching = [];
          for (let d = 1; d <= daysInM; d++) {
            if (new Date(y, m - 1, d).getDay() === targetDay) matching.push(d);
          }
          const occMap = { "1st": 1, "2nd": 2, "3rd": 3, "4th": 4, last: -1 };
          const occ = occMap[occurrence];
          if (occ === -1) pushDate(matching[matching.length - 1]);
          else if (occ && matching[occ - 1]) pushDate(matching[occ - 1]);
        });
      }
      if (Array.isArray(record.specificDates)) {
        record.specificDates.forEach((d) => {
          if (d.startsWith(targetMonth)) dates.push(d);
        });
      }
      return Array.from(new Set(dates)).sort();
    };

    const weekOffDatesMap = {};
    employees.forEach((emp) => {
      const empId = String(emp.employeeId);
      const fallbackWeekOffDay = emp.weekOffDay || "Sunday";
      const specific = weekOffRecords.find(
        (rec) =>
          !rec.selectAllEmployees &&
          rec.selectedEmployees?.some((e) => String(e.employeeId) === empId)
      );
      const record =
        specific || weekOffRecords.find((rec) => rec.selectAllEmployees === true);
      let dates = [];
      if (record) dates = calculateWeekOffDatesFromRecord(record, month);
      if (!dates || dates.length === 0)
        dates = generateWeeklyDates(year, monthNum, fallbackWeekOffDay);
      weekOffDatesMap[emp.employeeId] = dates;
    });

    const holidayApplies = (h, dept) => {
      let depts = [];
      if (Array.isArray(h.departments) && h.departments.length > 0)
        depts = h.departments;
      else if (
        h.department &&
        h.department !== "All" &&
        h.department !== "All Departments"
      ) {
        depts = h.department.split(",").map((d) => d.trim()).filter(Boolean);
      }
      if (depts.length === 0) return true;
      if (
        depts.some(
          (d) =>
            d.toLowerCase() === "all" ||
            d.toLowerCase() === "all departments"
        )
      )
        return true;
      if (!dept) return true;
      return depts.some(
        (d) => d.toLowerCase().trim() === String(dept).toLowerCase().trim()
      );
    };

    // ─────────────────────────────────────────────
    // ✅ NEW: SHIFT RESOLUTION (100% same as bulk API)
    // ─────────────────────────────────────────────
    const masterShiftMap = new Map();
    const shiftMap = {};
    allShifts.forEach((s) => {
      if (s.isMasterShift) {
        if (s.shiftType)
          masterShiftMap.set(String(s.shiftType).trim().toUpperCase(), s);
        return;
      }
      if (s.employeeId) shiftMap[s.employeeId] = s;
    });
    allShifts.forEach((s) => {
      if (s.isMasterShift) return;
      if (s.employeeAssignment?.employeeId) {
        const id = s.employeeAssignment.employeeId;
        if (!shiftMap[id] || s.isActive || !shiftMap[id].employeeAssignment)
          shiftMap[id] = s;
      }
      const addEmp = (emp) => {
        const id = typeof emp === "object" ? emp.employeeId : emp;
        if (id) shiftMap[id] = s;
      };
      s.employeeAssignment?.selectedEmployees?.forEach(addEmp);
      s.selectedEmployees?.forEach(addEmp);
    });

    const currentMonthIST = todayKey.slice(0, 7);
    const defaultDateKeyForMonth =
      month === currentMonthIST ? todayKey : `${month}-01`;

    const timingCache = {};
    const getShiftTimings = (employeeId, empDoc, dateKey = null) => {
      const effectiveDateKey =
        typeof dateKey === "string" && dateKey.length >= 10
          ? dateKey.slice(0, 10)
          : defaultDateKeyForMonth;
      const dayNum = parseInt(effectiveDateKey.slice(8, 10), 10) || 1;
      const weekNum = Math.min(5, Math.ceil(dayNum / 7));

      const assignment = shiftMap[employeeId];
      const ea = assignment?.employeeAssignment || {};
      const resolved = resolveAssignmentForDateGlobal(assignment, effectiveDateKey);
      const assignmentMode = resolved.mode || "standard";

      const cacheKey = `${employeeId}:${effectiveDateKey}`;
      if (timingCache[cacheKey]) return timingCache[cacheKey];

      let start = null,
        end = null,
        shiftType = null;

      const weekShift =
        resolved.active && assignmentMode === "weekly" && Array.isArray(resolved.weekwiseShifts)
          ? resolved.weekwiseShifts.find(
            (w) => Number(w.week) === weekNum && w.shiftType
          )
          : null;

      if (weekShift) {
        shiftType = String(weekShift.shiftType).trim().toUpperCase();
        const wMaster = masterShiftMap.get(shiftType);
        const parsed = parseTimeRangePartsGlobal(weekShift.timeRange, wMaster);
        start = parsed.startTime;
        end = parsed.endTime;
      } else if (assignment && resolved.active) {
        shiftType = resolved.shiftType || assignment.shiftType || ea.shiftType;
        const bMaster = shiftType
          ? masterShiftMap.get(String(shiftType).trim().toUpperCase())
          : null;
        if (resolved.timeRange) {
          const parsed = parseTimeRangePartsGlobal(
            resolved.timeRange,
            bMaster || assignment
          );
          start = parsed.startTime;
          end = parsed.endTime;
        } else if (ea.startTime && ea.endTime) {
          start = String(ea.startTime).trim();
          end = String(ea.endTime).trim();
        } else if (ea.selectedTimeRange) {
          const parsed = parseTimeRangePartsGlobal(
            ea.selectedTimeRange,
            bMaster || assignment
          );
          start = parsed.startTime;
          end = parsed.endTime;
        } else if (assignment.startTime && assignment.endTime) {
          start = String(assignment.startTime).trim();
          end = String(assignment.endTime).trim();
        } else if (bMaster) {
          const parsed = parseTimeRangePartsGlobal(null, bMaster);
          start = parsed.startTime;
          end = parsed.endTime;
        }
      }

      if (!shiftType && empDoc?.shiftType) shiftType = empDoc.shiftType;
      if ((!start || !end) && shiftType) {
        const mShift = masterShiftMap.get(String(shiftType).trim().toUpperCase());
        if (mShift) {
          const parsed = parseTimeRangePartsGlobal(null, mShift);
          start = start || parsed.startTime;
          end = end || parsed.endTime;
        }
      }
      if ((!start || !end) && shiftType && HARDCODED[shiftType]) {
        start = HARDCODED[shiftType].start;
        end = HARDCODED[shiftType].end;
      }
      if (!start && empDoc?.shiftStart) start = empDoc.shiftStart;
      if (!end && empDoc?.shiftEnd) end = empDoc.shiftEnd;
      if (!start) start = "09:00";
      if (!end) end = "18:00";

      const st = parseHM(start) || { h: 9, m: 0 };
      const en = parseHM(end) || { h: 18, m: 0 };
      const result = {
        start: `${String(st.h).padStart(2, "0")}:${String(st.m).padStart(2, "0")}`,
        end: `${String(en.h).padStart(2, "0")}:${String(en.m).padStart(2, "0")}`,
        startHour: st.h,
        startMinute: st.m,
        endHour: en.h,
        endMinute: en.m,
        shiftType,
        assignmentMode,
        weekNum,
      };
      timingCache[cacheKey] = result;
      return result;
    };

    const hoursCache = {};
    const getShiftHours = (employeeId, empDoc, dateKey = null) => {
      const t = getShiftTimings(employeeId, empDoc, dateKey);
      const cacheKey =
        t.assignmentMode === "weekly" ? `${employeeId}:w${t.weekNum}` : employeeId;
      if (hoursCache[cacheKey] !== undefined) return hoursCache[cacheKey];
      let sm = t.startHour * 60 + t.startMinute;
      let em = t.endHour * 60 + t.endMinute;
      if (em <= sm) em += 1440;
      const h = (em - sm) / 60;
      const out =
        h > 0 && h < 24
          ? +h.toFixed(2)
          : empDoc?.shiftHours > 0
            ? empDoc.shiftHours
            : 9;
      hoursCache[cacheKey] = out;
      return out;
    };
    // ─────────────────────────────────────────────

    const attendanceByEmployee = {};
    attendanceRecords.forEach((rec) => {
      if (!rec.employeeId) return;
      if (!attendanceByEmployee[rec.employeeId])
        attendanceByEmployee[rec.employeeId] = [];
      attendanceByEmployee[rec.employeeId].push(rec);
    });

    const leavesByEmployee = {};
    leaves.forEach((leave) => {
      if (!leave.employeeId) return;
      if (!leavesByEmployee[leave.employeeId])
        leavesByEmployee[leave.employeeId] = [];
      leavesByEmployee[leave.employeeId].push(leave);
    });

    const compOffsByEmployee = {};
    compOffs.forEach((co) => {
      if (!co.employeeId) return;
      if (!compOffsByEmployee[co.employeeId])
        compOffsByEmployee[co.employeeId] = [];
      compOffsByEmployee[co.employeeId].push(co);
    });

    const approvedOTMap = {};
    const monthClaims = approvedOTClaims.filter(
      (c) =>
        c.employeeId && c.date && formatDateLocal(c.date).startsWith(month)
    );
    monthClaims.forEach((claim) => {
      if (!approvedOTMap[claim.employeeId]) {
        approvedOTMap[claim.employeeId] = {
          totalOTHours: 0,
          totalOTAmount: 0,
        };
      }
      approvedOTMap[claim.employeeId].totalOTHours += claim.otHours || 0;
      approvedOTMap[claim.employeeId].totalOTAmount += claim.otAmount || 0;
    });

    const summaryMap = {};
    summaries.forEach((s) => {
      if (s.employeeId) {
        const raw = String(s.employeeId).trim();
        summaryMap[raw] = s;
        summaryMap[raw.toUpperCase()] = s;
      }
    });

    const cardRecords = [];
    const currentYear = Number(todayKey.slice(0, 4));
    const currentMonth = Number(todayKey.slice(5, 7));
    const isHistorical =
      year < currentYear || (year === currentYear && monthNum < currentMonth);
    const isCurrent = year === currentYear && monthNum === currentMonth;

    const employeesForMonth = employees.filter((emp) => {
      const jdRaw = emp.joinDate || emp.joiningDate;
      if (!jdRaw) return true;
      const jk = formatDateLocal(jdRaw);
      if (!jk) return true;
      const jy = Number(jk.slice(0, 4)),
        jm = Number(jk.slice(5, 7));
      return !(jy > year || (jy === year && jm > monthNum));
    });

    // ✅ SAME per-employee computation as bulk API
    employeesForMonth.forEach((emp) => {
      const cleanId = String(emp.employeeId || "").trim();
      const upperId = cleanId.toUpperCase();
      const summary = summaryMap[cleanId] || summaryMap[upperId] || {};

      const attendanceForEmployee = attendanceByEmployee[emp.employeeId] || [];
      const weekOffDates = weekOffDatesMap[emp.employeeId] || [];
      const weekOffSet = new Set(weekOffDates);

      // ✅ FIX: Employee doc ke bajaye resolved shift use karo
      const shiftHours = getShiftHours(emp.employeeId, emp);

      let salaryForMonth = emp.salaryPerMonth || 0;
      if (
        Array.isArray(emp.salaryIncrements) &&
        emp.salaryIncrements.length > 0
      ) {
        const targetKey = `${monthPrefix}-15`;
        let applicable = emp.originalSalary || emp.salaryPerMonth;
        emp.salaryIncrements.forEach((inc) => {
          if (
            inc.effectiveFrom &&
            formatDateLocal(inc.effectiveFrom) <= targetKey &&
            inc.newSalary
          )
            applicable = inc.newSalary;
        });
        salaryForMonth = applicable;
      }
      const dailyRate = daysInMonth > 0 ? salaryForMonth / daysInMonth : 0;

      const attendanceMap = new Map();
      attendanceForEmployee.forEach((r) => {
        if (!r.date && !r.checkInTime) return;
        const dk = formatDateLocal(r.date || r.checkInTime);
        let h = 0;
        if (r.totalHours && parseFloat(r.totalHours) > 0)
          h = parseFloat(r.totalHours);
        else if (r.workingHours && parseFloat(r.workingHours) > 0)
          h = parseFloat(r.workingHours);
        else if (r.checkInTime && r.checkOutTime)
          h = (new Date(r.checkOutTime) - new Date(r.checkInTime)) / 3600000;
        if (h > 0) attendanceMap.set(dk, (attendanceMap.get(dk) || 0) + h);
      });

      const empLeaves = leavesByEmployee[emp.employeeId] || [];
      const isLeaveDay = (dk) =>
        empLeaves.some(
          (lv) =>
            dk >= formatDateLocal(lv.startDate) &&
            dk <= formatDateLocal(lv.endDate)
        );

      let presentDays = 0,
        halfDays = 0,
        totalWorkingDays = 0;
      for (let dayNo = 1; dayNo <= daysInMonth; dayNo++) {
        const dk = `${monthPrefix}-${String(dayNo).padStart(2, "0")}`;
        if (dk > todayKey) continue;
        if (isLeaveDay(dk)) continue;
        // ✅ FIX: per-day shift hours use karo
        const dayShiftHours = getShiftHours(emp.employeeId, emp, dk);
        const hrs = attendanceMap.get(dk);
        if (hrs !== undefined && hrs > 0) {
          if (hrs >= dayShiftHours * 0.8) {
            presentDays++;
            totalWorkingDays += 1;
          } else if (hrs >= dayShiftHours * 0.4) {
            halfDays += 0.5;
            totalWorkingDays += 0.5;
          }
        }
      }

      const employeeCompOffs = compOffsByEmployee[emp.employeeId] || [];
      const totalCompOffDays = employeeCompOffs.reduce(
        (s, co) => s + (co.count || 1),
        0
      );

      let rawUsedWeekOffs = 0,
        workedOnWeekOff = 0;
      Array.from(weekOffSet).forEach((dk) => {
        if (!dk.startsWith(monthPrefix)) return;
        const hrs = attendanceMap.get(dk);
        if (isLeaveDay(dk)) rawUsedWeekOffs++;
        else if (hrs !== undefined && hrs > 0) workedOnWeekOff++;
        else rawUsedWeekOffs++;
      });

      const weekOffCap = emp.weekOffPerMonth || 4;
      const earnedWeekOffs = Math.min(
        Math.floor(totalWorkingDays / 5),
        weekOffCap
      );
      const usedWeekOffs = Math.min(rawUsedWeekOffs, earnedWeekOffs);
      const unearnedAbsentDays = Math.max(0, rawUsedWeekOffs - earnedWeekOffs);

      let holidayCount = 0;
      (holidays || []).forEach((h) => {
        if (h.isActive === false) return;
        if (!holidayApplies(h, emp.department)) return;
        if (!h.fromDate || !h.toDate) return;
        const endKey = String(h.toDate).slice(0, 10);
        let dk = String(h.fromDate).slice(0, 10);
        for (
          let guard = 0;
          dk <= endKey && guard < 400;
          guard++, dk = addDaysKey(dk, 1)
        ) {
          if (!dk.startsWith(monthPrefix)) continue;
          if (dk > todayKey) continue;
          if (attendanceMap.has(dk) && attendanceMap.get(dk) > 0) continue;
          if (weekOffSet.has(dk)) continue;
          if (isLeaveDay(dk)) continue;
          holidayCount++;
        }
      });

      const payablePresentDays = presentDays + halfDays * 0.5;
      let calculatedSalary = 0;
      if (salaryForMonth > 0 && daysInMonth > 0) {
        if (
          presentDays === 0 &&
          halfDays === 0 &&
          usedWeekOffs === 0 &&
          totalCompOffDays === 0 &&
          holidayCount === 0
        ) {
          calculatedSalary = 0;
        } else {
          const effectivePaidDaysRaw =
            payablePresentDays +
            usedWeekOffs +
            totalCompOffDays +
            holidayCount;
          calculatedSalary =
            Math.min(effectivePaidDaysRaw, daysInMonth) * dailyRate;
        }
      }
      const baseCalculatedSalary = Math.round(calculatedSalary);

      let totalOTHours = Number(summary.overTimeHours) || 0;
      let calculatedOTHours = 0;
      attendanceForEmployee.forEach((r) => {
        let h = 0;
        if (r.hours) h = parseFloat(r.hours);
        else if (r.totalHours) h = parseFloat(r.totalHours);
        else if (r.checkInTime && r.checkOutTime)
          h = (new Date(r.checkOutTime) - new Date(r.checkInTime)) / 3600000;
        // ✅ FIX: per-day shift hours use karo
        const dkOT = formatDateLocal(r.date || r.checkInTime);
        const dayShiftHoursOT = getShiftHours(emp.employeeId, emp, dkOT);
        if (h > dayShiftHoursOT) calculatedOTHours += h - dayShiftHoursOT;
      });
      if (totalOTHours === 0 && calculatedOTHours > 0)
        totalOTHours = calculatedOTHours;
      totalOTHours = Number(totalOTHours.toFixed(2));

      const approvedOTData = approvedOTMap[emp.employeeId] || {
        totalOTAmount: 0,
        totalOTHours: 0,
      };
      const approvedOTAmount = approvedOTData.totalOTAmount || 0;
      const approvedOTHours = approvedOTData.totalOTHours || 0;
      const dashboardOTHours =
        otAppliedMap[emp.employeeId] !== undefined
          ? otAppliedMap[emp.employeeId]
          : null;

      const otRatePerHour = shiftHours > 0 ? dailyRate / shiftHours : 0;
      let finalOTAmount = 0;
      let otSource = "none";

      if (approvedOTAmount > 0) {
        finalOTAmount = approvedOTAmount;
        otSource = "approved";
      } else if (dashboardOTHours !== null && dashboardOTHours > 0) {
        finalOTAmount = dashboardOTHours * otRatePerHour * 2;
        otSource = "dashboard";
      } else {
        const isApprovedInOTPage = otStatusMap[emp.employeeId] === "approved";
        if (
          totalOTHours > 0 &&
          (selectedOTSet.has(String(emp.employeeId)) || isApprovedInOTPage)
        ) {
          const multiplier = Number(otMultiplierMap[emp.employeeId]) || 2;
          finalOTAmount = totalOTHours * otRatePerHour * multiplier;
          otSource = "manual";
        }
      }

      const manualEntry = manualDeductionMap[emp.employeeId] || {
        amount: 0,
        reason: "",
      };
      const manualDeductionAmount = Number(manualEntry.amount) || 0;
      const manualDeductionReason = manualEntry.reason || "";

      const finalPay = Math.max(
        0,
        Math.round(baseCalculatedSalary + finalOTAmount - manualDeductionAmount)
      );

      const cachedStatus =
        statusMap[emp.employeeId] || statusMap[cleanId] || statusMap[upperId];
      let paymentStatus = cachedStatus || summary.paymentStatus;
      if (!paymentStatus) paymentStatus = isHistorical ? "Paid" : "Pending";

      const statusUpdatedAt =
        summary.statusUpdatedAt ||
        summary.updatedAt ||
        statusTimeMap[emp.employeeId] ||
        statusTimeMap[cleanId] ||
        statusTimeMap[upperId] ||
        null;

      const lopDays = Math.max(
        0,
        daysInMonth -
        (payablePresentDays + usedWeekOffs + totalCompOffDays + holidayCount)
      );
      const lopAmount = Math.round(lopDays * dailyRate);
      const halfDayDeduction = Math.round(halfDays * 0.5 * dailyRate);
      const gmcAmount = emp.gmc || emp.gmcAmount || 0;
      const profTax = emp.ptax || emp.profTax || 0;
      const otherDeductions = emp.otherDeductions || 0;
      const holidayAmount = Math.round(holidayCount * dailyRate);
      const compOffAmount = Math.round(totalCompOffDays * dailyRate);
      const designation = summary.role || emp.role || emp.designation || "";

      cardRecords.push({
        employeeId: emp.employeeId,
        name: emp.name,
        department: emp.department || "Other",
        designation,
        role: designation,
        month,

        // attendance
        presentDays,
        halfDayWorking: halfDays,
        workingDays: totalWorkingDays,
        totalWorkingDays,
        fullDayNotWorking: summary.fullDayNotWorking ?? 0,
        overTimeHours: totalOTHours,
        totalOtHours: totalOTHours,
        otHours: totalOTHours,

        // week offs
        earnedWeekOffs,
        usedWeekOffs,
        unearnedAbsentDays,
        weekOffs: usedWeekOffs,
        workedOnWeekOff,
        carryForwardWeekOffs: workedOnWeekOff,

        // holidays / comp-off
        holidayCount,
        holidayAmount,
        compOffDays: totalCompOffDays,
        compOffAmount,

        // salary
        salaryPerMonth: salaryForMonth,
        currentSalary: emp.salaryPerMonth || 0,
        originalSalary: emp.originalSalary || emp.salaryPerMonth || 0,
        salaryPerDay: dailyRate,
        calculatedSalary: baseCalculatedSalary,
        baseCalculatedSalary,

        // OT
        shiftHours,
        hourlyRate: otRatePerHour,
        otAmount: Math.round(finalOTAmount),
        finalOTAmount: Math.round(finalOTAmount),
        hasApprovedOT: approvedOTAmount > 0,
        approvedOTAmount,
        approvedOTHours,
        dashboardOTHours,
        otAppliedHours: dashboardOTHours,
        otSource,

        // final
        finalPay,
        manualDeduction: manualDeductionAmount,
        manualDeductionReason,

        // deductions
        lopDays,
        lopAmount,
        halfDayDeduction,
        gmcAmount,
        profTax,
        otherDeductions,
        deductions:
          lopAmount +
          halfDayDeduction +
          gmcAmount +
          profTax +
          otherDeductions +
          manualDeductionAmount,

        // allowances
        basicPay: emp.basicPay || 0,
        hra: emp.hra || 0,
        conveyanceAllowance: emp.conveyanceAllowance || 0,
        medicalAllowance: emp.medicalAllowance || 0,
        performanceAllowance: emp.performanceAllowance || 0,
        specialAllowance: emp.specialAllowance || 0,

        // meta
        paymentStatus,
        statusUpdatedAt,
        isProcessed: paymentStatus === "Paid",
        isInactive: isEmployeeHidden(emp),
        monthDays: daysInMonth,
        isHistoricalMonth: isHistorical,
        isCurrentMonth: isCurrent,
      });
    });

    // ============ STATS BUILDER (same as bulk) ============
    const buildCardStats = (list) => {
      const sum = (arr, key) => arr.reduce((s, e) => s + (e[key] || 0), 0);
      const processedList = list.filter((r) => r.paymentStatus === "Paid");
      const pendingList = list.filter((r) => r.paymentStatus === "Pending");

      const totalGrossPayroll = sum(list, "finalPay");
      const totalPaidAmount = sum(processedList, "finalPay");
      const totalPendingAmount = sum(pendingList, "finalPay");

      // status analytics
      const total = list.length;
      const completedIds = new Set(processedList.map((e) => e.employeeId));
      const notStartedList = list.filter(
        (e) =>
          !completedIds.has(e.employeeId) &&
          ((e.finalPay || 0) === 0 || (e.presentDays || 0) === 0)
      );
      const notStartedIds = new Set(notStartedList.map((e) => e.employeeId));
      const delayedList = list.filter(
        (e) =>
          !completedIds.has(e.employeeId) &&
          !notStartedIds.has(e.employeeId) &&
          ((e.manualDeduction || 0) > 0 || (e.lopDays || 0) >= 5)
      );
      const delayedIds = new Set(delayedList.map((e) => e.employeeId));
      const inProgressList = list.filter(
        (e) =>
          !completedIds.has(e.employeeId) &&
          !notStartedIds.has(e.employeeId) &&
          !delayedIds.has(e.employeeId)
      );
      const pct = (n) =>
        total > 0 ? ((n / total) * 100).toFixed(1) : "0.0";

      const statusAnalytics = {
        total,
        completed: processedList.length,
        completedPct: pct(processedList.length),
        inProgress: inProgressList.length,
        inProgressPct: pct(inProgressList.length),
        delayed: delayedList.length,
        delayedPct: pct(delayedList.length),
        notStarted: notStartedList.length,
        notStartedPct: pct(notStartedList.length),
      };

      // department bar data
      const deptMap = {};
      list.forEach((emp) => {
        const dept = emp.department || "General";
        if (!deptMap[dept])
          deptMap[dept] = {
            name: dept,
            budget: 0,
            spent: 0,
            count: 0,
            paidCount: 0,
          };
        deptMap[dept].budget += emp.finalPay || 0;
        deptMap[dept].count += 1;
        if (emp.paymentStatus === "Paid") {
          deptMap[dept].spent += emp.finalPay || 0;
          deptMap[dept].paidCount += 1;
        }
      });
      const deptList = Object.values(deptMap).sort(
        (a, b) => b.budget - a.budget
      );

      // totals
      const totalBasic = sum(list, "basicPay");
      const totalHra = sum(list, "hra");
      const totalConveyance = sum(list, "conveyanceAllowance");
      const totalMedical = sum(list, "medicalAllowance");
      const totalPerformance = sum(list, "performanceAllowance");
      const totalSpecial = sum(list, "specialAllowance");
      const totalAllowances =
        totalConveyance + totalMedical + totalPerformance + totalSpecial;
      const totalHolidayAmount = sum(list, "holidayAmount");
      const totalOT = sum(list, "otAmount");
      const totalCompOffAmount = sum(list, "compOffAmount");

      return {
        summary: {
          totalEmployees: total,
          processedCount: processedList.length,
          pendingCount: pendingList.length,
          totalGrossPayroll,
          totalNetPay: totalGrossPayroll,
          totalPaidAmount,
          totalPendingAmount,
          totalDeductions: sum(list, "deductions"),
          totalAssignedSalary: Math.round(sum(list, "salaryPerMonth")),
          budgetUtilization:
            totalGrossPayroll > 0
              ? ((totalPaidAmount / totalGrossPayroll) * 100).toFixed(1)
              : "0.0",
        },
        statusAnalytics,
        departmentBarData: deptList.slice(0, 6),
        progressItems: deptList.slice(0, 8).map((d) => ({
          name: d.name,
          progress:
            d.budget > 0
              ? Math.min(100, Math.round((d.spent / d.budget) * 100))
              : d.paidCount === d.count && d.count > 0
                ? 100
                : 0,
        })),
        totals: {
          totalBasic,
          totalHra,
          totalConveyance,
          totalMedical,
          totalPerformance,
          totalSpecial,
          totalAllowances,
          totalHolidayAmount,
          totalOT,
          totalCompOffDays: sum(list, "compOffDays"),
          totalCompOffAmount,
          totalLOP: sum(list, "lopAmount"),
          totalHalfDayDed: sum(list, "halfDayDeduction"),
          totalGMC: sum(list, "gmcAmount"),
          totalProfTax: sum(list, "profTax"),
          totalOtherDed: sum(list, "otherDeductions"),
          totalManualDeduction: sum(list, "manualDeduction"),
          totalPresentDays: sum(list, "presentDays"),
          totalLeavesDays: list.reduce(
            (s, e) => s + (e.halfDayWorking || 0) * 0.5,
            0
          ),
          totalWeekoffs: sum(list, "weekOffs"),
          totalOTHours: sum(list, "totalOtHours"),
          totalFinalPay: totalGrossPayroll,
          grandGross:
            totalBasic +
            totalHra +
            totalAllowances +
            totalHolidayAmount +
            totalOT +
            totalCompOffAmount,
        },
      };
    };

    // ✅ All / Active / Inactive — teeno ka pura detail ek saath
    const activeList = cardRecords.filter((r) => !r.isInactive);
    const inactiveList = cardRecords.filter((r) => r.isInactive);

    const allStats = buildCardStats(cardRecords);
    const activeStats = buildCardStats(activeList);
    const inactiveStats = buildCardStats(inactiveList);

    const modes = {
      all: {
        ...allStats,
        summary: {
          ...allStats.summary,
          activeEmployees: activeList.length,
          inactiveEmployees: inactiveList.length,
          allEmployees: cardRecords.length,
        },
        employees: cardRecords,
      },
      active: {
        ...activeStats,
        summary: {
          ...activeStats.summary,
          activeEmployees: activeList.length,
          inactiveEmployees: inactiveList.length,
          allEmployees: cardRecords.length,
        },
        employees: activeList,
      },
      inactive: {
        ...inactiveStats,
        summary: {
          ...inactiveStats.summary,
          activeEmployees: activeList.length,
          inactiveEmployees: inactiveList.length,
          allEmployees: cardRecords.length,
        },
        employees: inactiveList,
      },
    };

    const totalMs = Date.now() - t0;

    res.set(
      "Server-Timing",
      `db;dur=${dbMs}, compute;dur=${totalMs - dbMs}, total;dur=${totalMs}`
    );

    res.json({
      success: true,
      month,
      daysInMonth,

      // ✅ Teeno modes — frontend tab switch pe API call nahi karna padega
      modes,

      // convenience: default mode (all) top-level bhi
      // taaki purana frontend code (data.statusAnalytics etc.) bhi kaam kare
      ...allStats,

      meta: {
        timezone: "IST (forced in code)",
        todayKey,
        timingsMs: { db: dbMs, compute: totalMs - dbMs, total: totalMs },
        otModelLoaded: !!OTClaim,
        approvedClaimsThisMonth: monthClaims.length,
        inputsReceived: {
          manualDeductions: Object.keys(manualDeductionMap).length,
          otApplied: Object.keys(otAppliedMap).length,
          statusOverrides: Object.keys(statusMap).length,
        },
      },
    });
  } catch (error) {
    console.error("❌ Payroll dashboard stats error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};