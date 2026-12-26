// const mongoose = require("mongoose");
// const Attendance = require("../models/Attendance");
// const Employee = require("../models/Employee");

// // ✅ Office Coordinates (update only if office moves)
// const OFFICE_COORDS = { lat: 17.448294, lng: 78.391487 };
// const ONSITE_RADIUS_M = 50; // allowed distance in meters

// // ✅ Haversine Formula (to calculate distance in meters)
// function haversineDistance(lat1, lon1, lat2, lon2) {
//   const R = 6371000; // radius of Earth in meters
//   const toRad = (deg) => (deg * Math.PI) / 180;
//   const dLat = toRad(lat2 - lat1);
//   const dLon = toRad(lon2 - lon1);

//   const a =
//     Math.sin(dLat / 2) ** 2 +
//     Math.cos(toRad(lat1)) *
//       Math.cos(toRad(lat2)) *
//       Math.sin(dLon / 2) ** 2;

//   const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
//   return Math.round(R * c); // rounded to nearest meter
// }

// // ✅ Check-In Controller
// exports.checkIn = async (req, res) => {
//   try {
//     const { employeeId, employeeEmail, latitude, longitude } = req.body;

//     if (!employeeId)
//       return res.status(400).json({ message: "Employee ID required" });
//     if (!latitude || !longitude)
//       return res.status(400).json({ message: "Latitude/Longitude required" });

//     const userLat = parseFloat(latitude);
//     const userLng = parseFloat(longitude);

//     // 🧭 Calculate distance & onsite status
//     const distance = haversineDistance(
//       OFFICE_COORDS.lat,
//       OFFICE_COORDS.lng,
//       userLat,
//       userLng
//     );
//     const onsite = distance <= ONSITE_RADIUS_M;

//     // 🪵 Debug Logs
//     console.log("Office:", OFFICE_COORDS);
//     console.log("User:", { userLat, userLng });
//     console.log("Distance (m):", distance);
//     console.log("Onsite:", onsite);

//     // ✅ Save Check-In Record
//     const attendance = await Attendance.create({
//       employeeId,
//       employeeEmail,
//       checkInTime: new Date(),
//       latitude: userLat,
//       longitude: userLng,
//       distance,
//       onsite,
//       status: "checked-in",
//     });

//     res.status(200).json({
//       message: onsite
//         ? `✅ Check-In successful (Onsite: ${distance}m away)`
//         : `🚫 Check-In successful (Offsite: ${distance}m away)`,
//       attendance,
//     });
//   } catch (err) {
//     console.error("❌ Check-In Error:", err);
//     res.status(500).json({ message: "Check-In failed", error: err.message });
//   }
// };

// // ✅ Check-Out Controller
// exports.checkOut = async (req, res) => {
//   try {
//     const { employeeId, employeeEmail, latitude, longitude } = req.body;

//     if (!employeeId)
//       return res.status(400).json({ message: "Employee ID required" });
//     if (!latitude || !longitude)
//       return res.status(400).json({ message: "Latitude/Longitude required" });

//     const userLat = parseFloat(latitude);
//     const userLng = parseFloat(longitude);

//     const distance = haversineDistance(
//       OFFICE_COORDS.lat,
//       OFFICE_COORDS.lng,
//       userLat,
//       userLng
//     );
//     const onsite = distance <= ONSITE_RADIUS_M;

//     // 🪵 Debug Logs
//     console.log("Office:", OFFICE_COORDS);
//     console.log("User:", { userLat, userLng });
//     console.log("Distance (m):", distance);
//     console.log("Onsite:", onsite);

//     const startOfToday = new Date();
//     startOfToday.setHours(0, 0, 0, 0);

//     const attendance = await Attendance.findOne({
//       employeeId,
//       status: "checked-in",
//       checkInTime: { $gte: startOfToday },
//     }).sort({ checkInTime: -1 });

//     if (!attendance)
//       return res
//         .status(400)
//         .json({ message: "No check-in record found for today" });

//     const checkOutTime = new Date();
//     const totalHours = (checkOutTime - attendance.checkInTime) / 1000 / 3600;

//     attendance.checkOutTime = checkOutTime;
//     attendance.distance = distance;
//     attendance.onsite = onsite;
//     attendance.totalHours = parseFloat(totalHours.toFixed(2));
//     attendance.status = "checked-out";

//     await attendance.save();

//     res.status(200).json({
//       message: onsite
//         ? `✅ Check-Out successful (Onsite: ${distance}m away)`
//         : `🚫 Check-Out successful (Offsite: ${distance}m away)`,
//       attendance,
//     });
//   } catch (err) {
//     console.error("❌ Check-Out Error:", err);
//     res.status(500).json({ message: "Check-Out failed", error: err.message });
//   }
// };

// // ✅ Get Attendance for One Employee
// exports.getEmployeeAttendance = async (req, res) => {
//   try {
//     const { employeeId } = req.params;

//     if (!employeeId)
//       return res.status(400).json({ message: "Employee ID is required" });

//     const records = await Attendance.find({ employeeId }).sort({
//       checkInTime: -1,
//     });

//     res.status(200).json({
//       message: "Employee attendance records fetched successfully",
//       records,
//     });
//   } catch (err) {
//     console.error("Get Employee Attendance error:", err);
//     res.status(500).json({
//       message: "Failed to fetch attendance records",
//       error: err.message,
//     });
//   }
// };

// // ✅ Get All Attendance
// exports.getAllAttendance = async (req, res) => {
//   try {
//     const records = await Attendance.find().sort({ checkInTime: -1 });

//     res.status(200).json({
//       message: "All employee attendance records fetched successfully",
//       records,
//     });
//   } catch (err) {
//     console.error("Get All Attendance error:", err);
//     res.status(500).json({
//       message: "Failed to fetch attendance records",
//       error: err.message,
//     });
//   }
// };

// // ✅ Get Today's Attendance
// exports.getTodayAttendance = async (req, res) => {
//   try {
//     const todayStart = new Date();
//     todayStart.setHours(0, 0, 0, 0);
//     const todayEnd = new Date();
//     todayEnd.setHours(23, 59, 59, 999);

//     const records = await Attendance.find({
//       checkInTime: { $gte: todayStart, $lte: todayEnd },
//     }).sort({ checkInTime: -1 });

//     res.status(200).json({
//       message: "Today's attendance records fetched successfully",
//       records,
//     });
//   } catch (err) {
//     console.error("Get Today Attendance error:", err);
//     res.status(500).json({
//       message: "Failed to fetch today's attendance",
//       error: err.message,
//     });
//   }
// };

// // ✅ Get Late Attendance
// exports.getLateAttendance = async (req, res) => {
//   try {
//     const today = new Date();
//     today.setHours(0, 0, 0, 0);

//     const tenAM = new Date(today);
//     tenAM.setHours(10, 0, 0, 0);

//     const lateRecords = await Attendance.find({
//       checkInTime: { $gte: tenAM },
//       createdAt: { $gte: today },
//     }).sort({ checkInTime: 1 });

//     res.status(200).json({
//       message: "Late attendance records fetched successfully",
//       records: lateRecords,
//     });
//   } catch (err) {
//     console.error("Get Late Attendance error:", err);
//     res.status(500).json({
//       message: "Failed to fetch late attendance records",
//       error: err.message,
//     });
//   }
// };

// // ✅ Attendance Summary API (for Dashboard)
// exports.getAttendanceSummary = async (req, res) => {
//   try {
//     const today = new Date();
//     today.setHours(0, 0, 0, 0);
//     const endOfDay = new Date();
//     endOfDay.setHours(23, 59, 59, 999);

//     // 1️⃣ Count all employees
//     const totalEmployees = await Employee.countDocuments();

//     // 2️⃣ Get today's attendance
//     const todayRecords = await Attendance.find({
//       checkInTime: { $gte: today, $lte: endOfDay },
//     });

//     const presentToday = todayRecords.length;

//     // 3️⃣ Late employees (check-in after 10 AM)
//     const tenAM = new Date(today);
//     tenAM.setHours(10, 0, 0, 0);

//     const lateToday = todayRecords.filter(
//       (rec) => new Date(rec.checkInTime) >= tenAM
//     ).length;

//     // 4️⃣ Absent = total - present
//     const absentToday = Math.max(totalEmployees - presentToday, 0);

//     // 5️⃣ Attendance Rate %
//     const attendanceRate = totalEmployees
//       ? ((presentToday / totalEmployees) * 100).toFixed(1)
//       : 0;

//     res.status(200).json({
//       message: "Attendance summary fetched successfully",
//       totals: {
//         employees: totalEmployees,
//         presentToday,
//         absentToday,
//         lateToday,
//         attendanceRate,
//       },
//     });
//   } catch (err) {
//     console.error("❌ Attendance Summary Error:", err);
//     res.status(500).json({
//       message: "Failed to fetch attendance summary",
//       error: err.message,
//     });
//   }
// };


// const Attendance = require("../models/Attendance");
// const Employee = require("../models/Employee");

// const OFFICE_COORDS = { lat: 17.448294, lng: 78.391487 };
// const ONSITE_RADIUS_M = 50;

// function haversineDistance(lat1, lon1, lat2, lon2) {
//   const R = 6371000;
//   const toRad = (deg) => (deg * Math.PI) / 180;
//   const dLat = toRad(lat2 - lat1);
//   const dLon = toRad(lon2 - lon1);
//   const a =
//     Math.sin(dLat / 2) ** 2 +
//     Math.cos(toRad(lat1)) *
//       Math.cos(toRad(lat2)) *
//       Math.sin(dLon / 2) ** 2;
//   const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
//   return Math.round(R * c);
// }

// exports.checkIn = async (req, res) => {
//   try {
//     const { employeeId, employeeEmail, latitude, longitude } = req.body;
//     if (!employeeId || !employeeEmail)
//       return res.status(400).json({ message: "Employee data missing" });
//     if (!latitude || !longitude)
//       return res.status(400).json({ message: "Latitude/Longitude required" });

//     const userLat = parseFloat(latitude);
//     const userLng = parseFloat(longitude);

//     const distance = haversineDistance(
//       OFFICE_COORDS.lat,
//       OFFICE_COORDS.lng,
//       userLat,
//       userLng
//     );
//     const onsite = distance <= ONSITE_RADIUS_M;

//     // ✅ Check if employee already checked-in today
//     const startOfToday = new Date();
//     startOfToday.setHours(0, 0, 0, 0);

//     const existing = await Attendance.findOne({
//       employeeId,
//       checkInTime: { $gte: startOfToday },
//       status: "checked-in",
//     });

//     if (existing)
//       return res
//         .status(400)
//         .json({ message: "Already checked-in for today" });

//     // ✅ Create new check-in record
//     const attendance = await Attendance.create({
//       employeeId,
//       employeeEmail,
//       checkInTime: new Date(),
//       latitude: userLat,
//       longitude: userLng,
//       distance,
//       onsite,
//       status: "checked-in",
//     });

//     res.status(200).json({
//       message: onsite
//         ? `✅ Check-In successful (Onsite: ${distance}m away)`
//         : `✅ Check-In successful (Outside: ${distance}m away)`,
//       attendance,
//     });
//   } catch (err) {
//     console.error("Check-In Error:", err);
//     res.status(500).json({ message: "Check-In failed", error: err.message });
//   }
// };


// // ---------------- Check-Out ----------------
// exports.checkOut = async (req, res) => {
//   try {
//     const { employeeId, latitude, longitude } = req.body;
//     if (!employeeId || !latitude || !longitude)
//       return res.status(400).json({ message: "Missing required data" });

//     const startOfToday = new Date();
//     startOfToday.setHours(0, 0, 0, 0);

//     const attendance = await Attendance.findOne({
//       employeeId,
//       status: "checked-in",
//       checkInTime: { $gte: startOfToday },
//     }).sort({ checkInTime: -1 });

//     if (!attendance)
//       return res.status(400).json({ message: "❌ No check-in found for today" });

//     const distance = haversineDistance(latitude, longitude, OFFICE_COORDS.lat, OFFICE_COORDS.lng);
//     const onsite = distance <= ONSITE_RADIUS_M;

//     attendance.checkOutTime = new Date();
//     attendance.totalHours = parseFloat(((attendance.checkOutTime - attendance.checkInTime) / 3600000).toFixed(2));
//     attendance.distance = distance;
//     attendance.onsite = onsite;
//     attendance.status = "checked-out";

//     await attendance.save();

//     res.status(200).json({
//       message: onsite ? `✅ Checked out onsite (${distance} m)` : `🚫 Checked out offsite (${distance} m)`,
//       attendance,
//     });
//   } catch (err) {
//     console.error("Check-Out Error:", err);
//     res.status(500).json({ message: "Check-Out failed", error: err.message });
//   }
// };


// // ✅ Get Attendance for One Employee
// exports.getEmployeeAttendance = async (req, res) => {
//   try {
//     const { employeeId } = req.params;
//     if (!employeeId)
//       return res.status(400).json({ message: "Employee ID required" });

//     const records = await Attendance.find({ employeeId }).sort({
//       checkInTime: -1,
//     });

//     res.status(200).json({
//       message: "Employee attendance fetched successfully",
//       records,
//     });
//   } catch (err) {
//     console.error("Get Employee Attendance Error:", err);
//     res.status(500).json({ message: "Failed to fetch attendance", error: err.message });
//   }
// };

// // ✅ Get All Attendance
// exports.getAllAttendance = async (req, res) => {
//   try {
//     const records = await Attendance.find().sort({ checkInTime: -1 });
//     res.status(200).json({
//       message: "All attendance records fetched successfully",
//       records,
//     });
//   } catch (err) {
//     console.error("Get All Attendance Error:", err);
//     res.status(500).json({ message: "Failed to fetch attendance", error: err.message });
//   }
// };

// // ✅ Get Today's Attendance
// exports.getTodayAttendance = async (req, res) => {
//   try {
//     const todayStart = new Date();
//     todayStart.setHours(0, 0, 0, 0);
//     const todayEnd = new Date();
//     todayEnd.setHours(23, 59, 59, 999);

//     const records = await Attendance.find({
//       checkInTime: { $gte: todayStart, $lte: todayEnd },
//     }).sort({ checkInTime: -1 });

//     res.status(200).json({
//       message: "Today's attendance fetched successfully",
//       records,
//     });
//   } catch (err) {
//     console.error("Get Today Attendance Error:", err);
//     res.status(500).json({ message: "Failed to fetch today's attendance", error: err.message });
//   }
// };

// // ✅ Late Attendance
// exports.getLateAttendance = async (req, res) => {
//   try {
//     const today = new Date();
//     today.setHours(0, 0, 0, 0);

//     const tenAM = new Date(today);
//     tenAM.setHours(10, 0, 0, 0);

//     const lateRecords = await Attendance.find({
//       checkInTime: { $gte: tenAM },
//       createdAt: { $gte: today },
//     }).sort({ checkInTime: 1 });

//     res.status(200).json({
//       message: "Late attendance fetched successfully",
//       records: lateRecords,
//     });
//   } catch (err) {
//     console.error("Get Late Attendance Error:", err);
//     res.status(500).json({ message: "Failed to fetch late attendance", error: err.message });
//   }
// };

// // ✅ Attendance Summary
// exports.getAttendanceSummary = async (req, res) => {
//   try {
//     const today = new Date();
//     today.setHours(0, 0, 0, 0);
//     const endOfDay = new Date();
//     endOfDay.setHours(23, 59, 59, 999);

//     const totalEmployees = await Employee.countDocuments();
//     const todayRecords = await Attendance.find({
//       checkInTime: { $gte: today, $lte: endOfDay },
//     });

//     const presentToday = todayRecords.length;

//     const tenAM = new Date(today);
//     tenAM.setHours(10, 0, 0, 0);

//     const lateToday = todayRecords.filter(
//       (rec) => new Date(rec.checkInTime) >= tenAM
//     ).length;

//     const absentToday = Math.max(totalEmployees - presentToday, 0);
//     const attendanceRate = totalEmployees
//       ? ((presentToday / totalEmployees) * 100).toFixed(1)
//       : 0;

//     res.status(200).json({
//       message: "Attendance summary fetched successfully",
//       totals: {
//         employees: totalEmployees,
//         presentToday,
//         absentToday,
//         lateToday,
//         attendanceRate,
//       },
//     });
//   } catch (err) {
//     console.error("❌ Attendance Summary Error:", err);
//     res.status(500).json({ message: "Failed to fetch summary", error: err.message });
//   }
// };


// const Attendance = require("../models/Attendance");
// const Employee = require("../models/Employee");

// const OFFICE_COORDS = { lat: 17.448294, lng: 78.391487 };
// const ONSITE_RADIUS_M = 600;

// // Haversine formula
// function haversineDistance(lat1, lon1, lat2, lon2) {
//   const R = 6371000;
//   const toRad = (deg) => (deg * Math.PI) / 180;
//   const dLat = toRad(lat2 - lat1);
//   const dLon = toRad(lon2 - lon1);
//   const a =
//     Math.sin(dLat / 2) ** 2 +
//     Math.cos(toRad(lat1)) *
//       Math.cos(toRad(lat2)) *
//       Math.sin(dLon / 2) ** 2;
//   const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
//   return Math.round(R * c);
// }

// // ---------------- Check-In ----------------
// exports.checkIn = async (req, res) => {
//   try {
//     const { employeeId, employeeEmail, latitude, longitude } = req.body;
//     if (!employeeId || !employeeEmail)
//       return res.status(400).json({ message: "Employee data missing" });
//     if (!latitude || !longitude)
//       return res.status(400).json({ message: "Latitude/Longitude required" });

//     const userLat = parseFloat(latitude);
//     const userLng = parseFloat(longitude);

//     const distance = haversineDistance(
//       OFFICE_COORDS.lat,
//       OFFICE_COORDS.lng,
//       userLat,
//       userLng
//     );
//     const onsite = distance <= ONSITE_RADIUS_M;

//     const startOfToday = new Date();
//     startOfToday.setHours(0, 0, 0, 0);

//     const existing = await Attendance.findOne({
//       employeeId,
//       checkInTime: { $gte: startOfToday },
//       status: "checked-in",
//     });

//     if (existing)
//       return res
//         .status(400)
//         .json({ message: "Already checked-in for today" });

//     const attendance = await Attendance.create({
//       employeeId,
//       employeeEmail,
//       checkInTime: new Date(),
//       latitude: userLat,
//       longitude: userLng,
//       distance,
//       onsite,
//       status: "checked-in",
//     });

//     res.status(200).json({
//       message: onsite
//         ? `✅ Check-In successful (Onsite: ${distance}m away)`
//         : `✅ Check-In successful (Outside: ${distance}m away)`,
//       attendance,
//     });
//   } catch (err) {
//     console.error("Check-In Error:", err);
//     res.status(500).json({ message: "Check-In failed", error: err.message });
//   }
// };

// // ---------------- Check-Out ----------------
// exports.checkOut = async (req, res) => {
//   try {
//     const { employeeId, latitude, longitude } = req.body;
//     if (!employeeId)
//       return res.status(400).json({ message: "Employee ID required" });
//     if (!latitude || !longitude)
//       return res.status(400).json({ message: "Latitude/Longitude required" });

//     const userLat = parseFloat(latitude);
//     const userLng = parseFloat(longitude);

//     const distance = haversineDistance(
//       OFFICE_COORDS.lat,
//       OFFICE_COORDS.lng,
//       userLat,
//       userLng
//     );
//     const onsite = distance <= ONSITE_RADIUS_M;

//     const startOfToday = new Date();
//     startOfToday.setHours(0, 0, 0, 0);

//     const attendance = await Attendance.findOne({
//       employeeId,
//       checkInTime: { $gte: startOfToday },
//       status: "checked-in",
//     });

//     if (!attendance)
//       return res.status(400).json({ message: "No check-in found for today" });

//     attendance.checkOutTime = new Date();
//     attendance.distance = distance;
//     attendance.onsite = onsite;
//     attendance.status = "checked-out";
//     attendance.totalHours =
//       (attendance.checkOutTime - attendance.checkInTime) / 1000 / 3600;

//     await attendance.save();

//     res.status(200).json({
//       message: onsite
//         ? `✅ Check-Out successful (Onsite: ${distance}m away)`
//         : `✅ Check-Out successful (Outside: ${distance}m away)`,
//       attendance,
//     });
//   } catch (err) {
//     console.error("Check-Out Error:", err);
//     res.status(500).json({ message: "Check-Out failed", error: err.message });
//   }
// };

// // ---------------- Employee Attendance ----------------
// exports.getEmployeeAttendance = async (req, res) => {
//   try {
//     const { employeeId } = req.params;
//     if (!employeeId)
//       return res.status(400).json({ message: "Employee ID required" });

//     const records = await Attendance.find({ employeeId }).sort({
//       checkInTime: -1,
//     });

//     res.status(200).json({
//       message: "Employee attendance fetched successfully",
//       records,
//     });
//   } catch (err) {
//     console.error("Get Employee Attendance Error:", err);
//     res.status(500).json({
//       message: "Failed to fetch attendance",
//       error: err.message,
//     });
//   }
// };

// // ---------------- All Attendance ----------------
// exports.getAllAttendance = async (req, res) => {
//   try {
//     const records = await Attendance.find().sort({ checkInTime: -1 });
//     res.status(200).json({
//       message: "All attendance records fetched successfully",
//       records,
//     });
//   } catch (err) {
//     console.error("Get All Attendance Error:", err);
//     res.status(500).json({ message: "Failed to fetch attendance", error: err.message });
//   }
// };

// // ---------------- Today's Attendance ----------------
// // ✅ Get Today's Attendance
// exports.getTodayAttendance = async (req, res) => {
//   try {
//     const todayStart = new Date();
//     todayStart.setHours(0, 0, 0, 0);

//     const todayEnd = new Date();
//     todayEnd.setHours(23, 59, 59, 999);

//     const records = await Attendance.find({
//       checkInTime: { $gte: todayStart, $lte: todayEnd },
//     }).sort({ checkInTime: -1 });

//     res.status(200).json({
//       message: "Today's attendance fetched successfully",
//       records,
//     });
//   } catch (err) {
//     console.error("Get Today Attendance Error:", err);
//     res.status(500).json({ message: "Failed to fetch today's attendance", error: err.message });
//   }
// };

// // ✅ Get Absent Today
// exports.getAbsentToday = async (req, res) => {
//   try {
//     const todayStart = new Date();
//     todayStart.setHours(0, 0, 0, 0);

//     const todayEnd = new Date();
//     todayEnd.setHours(23, 59, 59, 999);

//     // Employees who checked in today
//     const attendanceToday = await Attendance.find({
//       checkInTime: { $gte: todayStart, $lte: todayEnd },
//     }).select("employeeId");

//     const presentEmployeeIds = attendanceToday.map((rec) => rec.employeeId);

//     // Employees who are NOT present today
//     const absentEmployees = await Employee.find({
//       _id: { $nin: presentEmployeeIds },
//     });

//     res.status(200).json({
//       message: "Absent employees fetched successfully",
//       records: absentEmployees,
//     });
//   } catch (err) {
//     console.error("Get Absent Today Error:", err);
//     res.status(500).json({ message: "Failed to fetch absent employees", error: err.message });
//   }
// };
// // ---------------- Late Attendance ----------------
// exports.getLateAttendance = async (req, res) => {
//   try {
//     const today = new Date();
//     today.setHours(0, 0, 0, 0);
//     const tenAM = new Date(today);
//     tenAM.setHours(10, 0, 0, 0);

//     const lateRecords = await Attendance.find({
//       checkInTime: { $gte: tenAM },
//       createdAt: { $gte: today },
//     }).sort({ checkInTime: 1 });

//     res.status(200).json({
//       message: "Late attendance fetched successfully",
//       records: lateRecords,
//     });
//   } catch (err) {
//     console.error("Get Late Attendance Error:", err);
//     res.status(500).json({ message: "Failed to fetch late attendance", error: err.message });
//   }
// };

// // // ---------------- SUMMARY ----------------
// exports.getAttendanceSummary = async (req, res) => {
//   try {
//     const attendance = await Attendance.find();

//     // --------------------------
//     // Helpers
//     // --------------------------
//     const isToday = (date) => {
//       const today = new Date();
//       return (
//         date.getDate() === today.getDate() &&
//         date.getMonth() === today.getMonth() &&
//         date.getFullYear() === today.getFullYear()
//       );
//     };

//     const isThisWeek = (date) => {
//       const today = new Date();
//       const firstDay = new Date(today.setDate(today.getDate() - today.getDay()));
//       const lastDay = new Date(today.setDate(today.getDate() - today.getDay() + 6));
//       return date >= firstDay && date <= lastDay;
//     };

//     const isThisMonth = (date) => {
//       const today = new Date();
//       return (
//         date.getMonth() === today.getMonth() &&
//         date.getFullYear() === today.getFullYear()
//       );
//     };

//     // --------------------------
//     // Half Day / Full Day Logic FIXED
//     // --------------------------
//     const isHalfDay = (h) => h >= 4.5 && h < 9;
//     const isFullDay = (h) => h >= 9;

//     // Utility: extract hours safely
//     const getHours = (att) => Number(att.totalHours || 0);

//     // --------------------------
//     // TODAY STATS
//     // --------------------------
//     const todayAttendance = attendance.filter(a => isToday(a.checkInTime));
//     const todayHalf = todayAttendance.filter(a => isHalfDay(getHours(a))).length;
//     const todayFull = todayAttendance.filter(a => isFullDay(getHours(a))).length;
//     const todayWorking = todayFull + todayHalf * 0.5;

//     // --------------------------
//     // WEEKLY STATS
//     // --------------------------
//     const weekAttendance = attendance.filter(a => isThisWeek(a.checkInTime));
//     const weekHalf = weekAttendance.filter(a => isHalfDay(getHours(a))).length;
//     const weekFull = weekAttendance.filter(a => isFullDay(getHours(a))).length;
//     const weekWorking = weekFull + weekHalf * 0.5;

//     // --------------------------
//     // MONTHLY STATS
//     // --------------------------
//     const monthAttendance = attendance.filter(a => isThisMonth(a.checkInTime));
//     const monthHalf = monthAttendance.filter(a => isHalfDay(getHours(a))).length;
//     const monthFull = monthAttendance.filter(a => isFullDay(getHours(a))).length;
//     const monthWorking = monthFull + monthHalf * 0.5;

//     res.status(200).json({
//       success: true,

//       today: {
//         present: todayAttendance.length,
//         halfDay: todayHalf,
//         fullDay: todayFull,
//         workingDays: todayWorking,
//       },

//       weekly: {
//         present: weekAttendance.length,
//         halfDay: weekHalf,
//         fullDay: weekFull,
//         workingDays: weekWorking,
//       },

//       monthly: {
//         present: monthAttendance.length,
//         halfDay: monthHalf,
//         fullDay: monthFull,
//         workingDays: monthWorking,
//       }
//     });

//   } catch (error) {
//     res.status(500).json({ error: error.message });
//   }
// };


// const Attendance = require("../models/Attendance");
// const Employee = require("../models/Employee");

// // Config
// const shifts = {
//   A: "10:00",
//   B: "09:00",
//   C: "07:00",
//   D: "06:30",
//   E: "14:00",
//   F: "08:00",
//   G: "10:30",
//   H: "07:00",
//   I: "11:00",
// };
// const OFFICE_COORDS = { lat: 17.448294, lng: 78.391487 }; // fallback
// const ONSITE_RADIUS_M = 50; // keep your expected value

// // Haversine
// function haversineDistance(lat1, lon1, lat2, lon2) {
//   const R = 6371000;
//   const toRad = (deg) => (deg * Math.PI) / 180;
//   const dLat = toRad(lat2 - lat1);
//   const dLon = toRad(lon2 - lon1);
//   const a =
//     Math.sin(dLat / 2) ** 2 +
//     Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
//   const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
//   return Math.round(R * c);
// }

// // ---------------- CHECK-IN ----------------
// exports.checkIn = async (req, res) => {
//   try {
//     console.log("CHECKIN REQ BODY:", req.body);

//     let { employeeId, employeeEmail, latitude, longitude, reason, shiftCode } = req.body;

//     // basic validation
//     if (!employeeId || !employeeEmail) {
//       console.log("Missing employeeId or employeeEmail");
//       return res.status(400).json({ message: "Employee ID and email required" });
//     }
//     if (latitude == null || longitude == null) {
//       console.log("Missing lat/lng");
//       return res.status(400).json({ message: "Latitude & Longitude required" });
//     }

//     // convert & validate numbers
//     latitude = parseFloat(latitude);
//     longitude = parseFloat(longitude);
//     if (!isFinite(latitude) || !isFinite(longitude)) {
//       console.log("Invalid lat/lng:", latitude, longitude);
//       return res.status(400).json({ message: "Latitude & Longitude must be valid numbers" });
//     }

//     // fetch employee (populate location)
//     const employee = await Employee.findOne({ employeeId }).populate("location");
//     if (!employee) {
//       console.log("Employee not found:", employeeId);
//       return res.status(404).json({ message: "Employee not found" });
//     }

//     // location fallback
//     const assigned = employee.location;
//     const locLat = assigned && isFinite(assigned.latitude) ? assigned.latitude : OFFICE_COORDS.lat;
//     const locLng = assigned && isFinite(assigned.longitude) ? assigned.longitude : OFFICE_COORDS.lng;
//     const officeName = assigned?.name || "Default Office";

//     // distance + onsite
//     const distance = haversineDistance(locLat, locLng, latitude, longitude);
//     const onsite = distance <= ONSITE_RADIUS_M;

//     // check duplicate for same day (use full day range)
//     const todayStart = new Date();
//     todayStart.setHours(0, 0, 0, 0);
//     const todayEnd = new Date();
//     todayEnd.setHours(23, 59, 59, 999);

//     const existing = await Attendance.findOne({
//       employeeId,
//       checkInTime: { $gte: todayStart, $lte: todayEnd },
//       status: "checked-in",
//     });

//     if (existing) {
//       console.log("Already checked-in record exists:", existing._id);
//       return res.status(400).json({ message: "Already checked-in for today" });
//     }

//     // shift -> default A if not provided
//     const workingShift = shiftCode && shifts[shiftCode] ? shiftCode : "A";
//     const [shH, shM] = shifts[workingShift].split(":").map((n) => Number(n));
//     const shiftStart = new Date();
//     shiftStart.setHours(shH, shM, 0, 0);
//     const graceMin = 5;
//     const shiftWithGrace = new Date(shiftStart.getTime() + graceMin * 60000);
//     const lateToday = new Date() > shiftWithGrace;

//     // create attendance (fields must match Attendance schema)
//     const attendance = await Attendance.create({
//       employeeId: employee.employeeId,
//       employeeEmail: employee.email || employeeEmail,
//       name: employee.name || "Unknown",
//       shiftCode: workingShift,
//       lateToday,
//       checkInTime: new Date(),
//       latitude,
//       longitude,
//       distance,
//       onsite,
//       officeName,
//       status: "checked-in",
//       reason: reason || undefined,
//     });

//     console.log("Check-in created:", attendance._id);
//     return res.status(200).json({
//       message: "Check-in successful",
//       lateToday,
//       onsite,
//       distance,
//       attendance,
//     });
//   } catch (err) {
//     console.error("CHECK-IN ERROR:", err);
//     return res.status(500).json({ message: "Check-In failed", error: err.message });
//   }
// };

// // ---------------- CHECK-OUT ----------------
// exports.checkOut = async (req, res) => {
//   try {
//     console.log("CHECKOUT REQ BODY:", req.body);
//     let { employeeId, latitude, longitude, reason } = req.body;

//     if (!employeeId) {
//       return res.status(400).json({ message: "Employee ID required" });
//     }
//     if (latitude == null || longitude == null) {
//       return res.status(400).json({ message: "Latitude & Longitude required" });
//     }

//     latitude = parseFloat(latitude);
//     longitude = parseFloat(longitude);
//     if (!isFinite(latitude) || !isFinite(longitude)) {
//       return res.status(400).json({ message: "Latitude & Longitude must be valid numbers" });
//     }

//     const employee = await Employee.findOne({ employeeId }).populate("location");
//     if (!employee) return res.status(404).json({ message: "Employee not found" });

//     const assigned = employee.location;
//     const locLat = assigned && isFinite(assigned.latitude) ? assigned.latitude : OFFICE_COORDS.lat;
//     const locLng = assigned && isFinite(assigned.longitude) ? assigned.longitude : OFFICE_COORDS.lng;

//     const distance = haversineDistance(locLat, locLng, latitude, longitude);
//     const onsite = distance <= ONSITE_RADIUS_M;

//     const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
//     const todayEnd = new Date(); todayEnd.setHours(23, 59, 59, 999);

//     const record = await Attendance.findOne({
//       employeeId,
//       checkInTime: { $gte: todayStart, $lte: todayEnd },
//       status: "checked-in",
//     });

//     if (!record) {
//       console.log("No check-in found for:", employeeId);
//       return res.status(400).json({ message: "No check-in found for today" });
//     }

//     const checkOutTime = new Date();
//     const totalHours = ((checkOutTime - new Date(record.checkInTime)) / (1000 * 60 * 60)).toFixed(2);

//     const updated = await Attendance.findByIdAndUpdate(
//       record._id,
//       {
//         checkOutTime,
//         totalHours: Number(totalHours),
//         status: "checked-out",
//         latitude,
//         longitude,
//         distance,
//         onsite,
//         reason: onsite ? record.reason : reason || record.reason || "No reason provided",
//       },
//       { new: true }
//     );

//     console.log("Check-out updated:", updated._id);
//     return res.status(200).json({ message: "Check-out successful", attendance: updated });
//   } catch (err) {
//     console.error("CHECK-OUT ERROR:", err);
//     return res.status(500).json({ message: "Check-Out failed", error: err.message });
//   }
// };

// // ---------------- GET EMPLOYEE ATTENDANCE ----------------
// exports.getEmployeeAttendance = async (req,res)=>{
//   try{
//     const { employeeId } = req.params;
//     const records = await Attendance.find({ employeeId }).sort({ checkInTime:-1 });
//     res.status(200).json({ records });
//   }catch(err){
//     res.status(500).json({message:"Error", error:err.message});
//   }
// };

// // ---------------- ALL ATTENDANCE ----------------
// exports.getAllAttendance = async (req,res)=>{
//   try{
//     const records = await Attendance.find().sort({ checkInTime:-1 });
//     res.status(200).json({ records });
//   }catch(err){
//     res.status(500).json({message:"Error", error:err.message});
//   }
// };

// // ---------------- TODAY ATTENDANCE ----------------
// exports.getTodayAttendance = async (req,res)=>{
//   try{
//     const start = new Date(); start.setHours(0,0,0,0);
//     const end = new Date(); end.setHours(23,59,59,999);
//     const records = await Attendance.find({ checkInTime:{ $gte:start, $lte:end } }).sort({ checkInTime:-1 });
//     res.status(200).json({ records });
//   }catch(err){
//     res.status(500).json({message:"Error", error:err.message});
//   }
// };

// // ---------------- LATE ATTENDANCE ----------------
// exports.getLateAttendance = async (req,res)=>{
//   try{
//     const start = new Date(); start.setHours(0,0,0,0);
//     const end = new Date(); end.setHours(23,59,59,999);
//     const records = await Attendance.find({ lateToday:true, checkInTime:{ $gte:start, $lte:end } }).sort({ checkInTime:1 });
//     res.status(200).json({ records });
//   }catch(err){
//     res.status(500).json({message:"Error", error:err.message});
//   }
// };

// // ---------------- ABSENT TODAY ----------------
// exports.getAbsentToday = async (req,res)=>{
//   try{
//     const start = new Date(); start.setHours(0,0,0,0);
//     const end = new Date(); end.setHours(23,59,59,999);

//     const attended = await Attendance.find({ checkInTime:{ $gte:start, $lte:end } });
//     const presentIds = attended.map(a=>a.employeeId);

//     const absent = await Employee.find({ employeeId: { $nin: presentIds } });
//     res.status(200).json({ records: absent });
//   }catch(err){
//     res.status(500).json({message:"Error", error:err.message});
//   }
// };

// // ---------------- SUMMARY ----------------
// exports.getAttendanceSummary = async (req,res)=>{
//   try{
//     const attendance = await Attendance.find();

//     const isToday = date => {
//       const t = new Date();
//       return date.getDate()===t.getDate() && date.getMonth()===t.getMonth() && date.getFullYear()===t.getFullYear();
//     };

//     const isThisWeek = date => {
//       const t = new Date();
//       const firstDay = new Date(t.setDate(t.getDate()-t.getDay()));
//       const lastDay = new Date(t.setDate(t.getDate()-t.getDay()+6));
//       return date>=firstDay && date<=lastDay;
//     };

//     const isThisMonth = date => {
//       const t = new Date();
//       return date.getMonth()===t.getMonth() && date.getFullYear()===t.getFullYear();
//     };

//     const isHalfDay = h => h>=4.5 && h<9;
//     const isFullDay = h => h>=9;
//     const getHours = att => Number(att.totalHours || 0);

//     const todayAttendance = attendance.filter(a=>isToday(a.checkInTime));
//     const todayHalf = todayAttendance.filter(a=>isHalfDay(getHours(a))).length;
//     const todayFull = todayAttendance.filter(a=>isFullDay(getHours(a))).length;
//     const todayWorking = todayFull + todayHalf*0.5;

//     const weekAttendance = attendance.filter(a=>isThisWeek(a.checkInTime));
//     const weekHalf = weekAttendance.filter(a=>isHalfDay(getHours(a))).length;
//     const weekFull = weekAttendance.filter(a=>isFullDay(getHours(a))).length;
//     const weekWorking = weekFull + weekHalf*0.5;

//     const monthAttendance = attendance.filter(a=>isThisMonth(a.checkInTime));
//     const monthHalf = monthAttendance.filter(a=>isHalfDay(getHours(a))).length;
//     const monthFull = monthAttendance.filter(a=>isFullDay(getHours(a))).length;
//     const monthWorking = monthFull + monthHalf*0.5;

//     res.status(200).json({
//       success:true,
//       today:{ present: todayAttendance.length, halfDay: todayHalf, fullDay: todayFull, workingDays: todayWorking },
//       weekly:{ present: weekAttendance.length, halfDay: weekHalf, fullDay: weekFull, workingDays: weekWorking },
//       monthly:{ present: monthAttendance.length, halfDay: monthHalf, fullDay: monthFull, workingDays: monthWorking }
//     });
//   }catch(err){
//     res.status(500).json({message:"Error", error:err.message});
//   }
// };

const Attendance = require("../models/Attendance");
const Employee = require("../models/Employee");
// const Shift = require("../models/Shift"); // Assuming Shift model exists
const Location = require("../models/Location");
const { logActivity } = require("./userActivity.controller");
const AttendanceSummary = require("../models/AttendanceSummary");
const CompanyIP = require("../models/CompanyIP");
const { sendToToken } = require("../services/notificationService");
const ClaimedOT = require("../models/ClaimedOT");
const Shift = require("../models/Shift");



const NodeGeocoder = require("node-geocoder");



const clearSummaryCacheSafe = () => {
  try {
    const summaryCtrl = require("./attendanceSummary.controller");
    if (typeof summaryCtrl.clearSummaryCache === "function") {
      summaryCtrl.clearSummaryCache();
    }
  } catch (e) {}
};

const parseShiftRangeHours = (timeRange) => {
  if (!timeRange) return null;
  const parseHM = (str) => {
    const m = String(str || "").trim().match(/(\d{1,2})[:.](\d{2})\s*(AM|PM)?/i);
    if (!m) return null;
    let h = parseInt(m[1], 10);
    const mn = parseInt(m[2], 10);
    const ap = m[3]?.toUpperCase();
    if (ap === "PM" && h < 12) h += 12;
    if (ap === "AM" && h === 12) h = 0;
    return h * 60 + mn;
  };
  const parts = String(timeRange).split(/[-]| to /i).map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const sm = parseHM(parts[0]);
  const em0 = parseHM(parts[parts.length - 1]);
  if (sm == null || em0 == null) return null;
  const em = em0 <= sm ? em0 + 1440 : em0;
  const h = Number(((em - sm) / 60).toFixed(2));
  return h > 0 && h <= 24 ? h : null;
};

const resolveShiftHoursFromDoc = (shiftDoc, employee, dateInput = new Date()) => {
  const fallback = employee?.shiftHours > 0 ? employee.shiftHours : 9;
  if (!shiftDoc) return fallback;

  const ea = shiftDoc.employeeAssignment || {};
  const mode = ea.assignmentMode || "standard";
  const d = dateInput ? new Date(dateInput) : new Date();
  const dateKey = !isNaN(d.getTime())
    ? d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
    : new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const dayNum = parseInt(dateKey.slice(8, 10), 10) || 1;
  const weekNum = Math.min(5, Math.ceil(dayNum / 7));

  if (mode === "weekly" && Array.isArray(ea.weekwiseShifts) && ea.weekwiseShifts.length > 0) {
    const ws = ea.weekwiseShifts.find((w) => Number(w.week) === weekNum);
    if (ws?.timeRange) {
      const parsed = parseShiftRangeHours(ws.timeRange);
      if (parsed) return parsed;
    }
  }

  if (ea.startTime && ea.endTime) {
    const parsed = parseShiftRangeHours(`${ea.startTime} - ${ea.endTime}`);
    if (parsed) return parsed;
  }
  if (ea.selectedTimeRange) {
    const parsed = parseShiftRangeHours(ea.selectedTimeRange);
    if (parsed) return parsed;
  }
  if (shiftDoc.startTime && shiftDoc.endTime) {
    const parsed = parseShiftRangeHours(`${shiftDoc.startTime} - ${shiftDoc.endTime}`);
    if (parsed) return parsed;
  }
  return fallback;
};

const geocoder = NodeGeocoder({
  provider: "openstreetmap",
});

// ─── Rate Limiter ───
let lastRequestTime = 0;
const MIN_REQUEST_INTERVAL = 1100; // 1.1 seconds




// ─── Get Address from Coordinates ───
const getAddressFromCoords = async (lat, lng) => {
  if (!lat || !lng) return null;
  
  try {
    // Rate limiting
    const now = Date.now();
    const timeSinceLastRequest = now - lastRequestTime;
    if (timeSinceLastRequest < MIN_REQUEST_INTERVAL) {
      await new Promise(resolve => 
        setTimeout(resolve, MIN_REQUEST_INTERVAL - timeSinceLastRequest)
      );
    }
    lastRequestTime = Date.now();

    const location = await geocoder.reverse({
      lat: lat,
      lon: lng,
    });

    if (location && location.length > 0) {
      return location[0].formattedAddress ||
        `${location[0].city || ""}, ${location[0].state || ""}, ${location[0].country || ""}`;
    }
    return null;
  } catch (err) {
    console.log(`Geocoder Error:`, err.message);
    return null;
  }
};



// Constants
const ONSITE_RADIUS_M = 50; // 50 meters

// Haversine distance function
function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371000; // meters
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
    Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

// exports.checkIn = async (req, res) => {
//   try {
//     const { employeeId, employeeEmail, latitude, longitude, reason } = req.body;

//     // Required fields check
//     if (!employeeId || !employeeEmail || !latitude || !longitude) {
//       return res.status(400).json({ message: "Employee ID, email, and location are required" });
//     }

//     // Get employee with assigned location
//     const employee = await Employee.findOne({ employeeId }).populate("location");
//     if (!employee) {
//       return res.status(404).json({ message: "Employee not found" });
//     }

//     const assignedLocation = employee.location;
//     if (!assignedLocation) {
//       return res.status(404).json({ message: "No location assigned to employee" });
//     }

//     // Calculate distance
//     const distance = haversineDistance(
//       assignedLocation.latitude,
//       assignedLocation.longitude,
//       latitude,
//       longitude
//     );

//     const onsite = distance <= ONSITE_RADIUS_M;

//     // Check if already checked in today
//     const startOfToday = new Date();
//     startOfToday.setHours(0, 0, 0, 0);

//     const existingCheckIn = await Attendance.findOne({
//       employeeId,
//       checkInTime: { $gte: startOfToday },
//       status: "checked-in",
//     });

//     if (existingCheckIn) {
//       const checkInH = new Date(existingCheckIn.checkInTime).getHours();
//       const nowH = new Date().getHours();

//       // If previous check-in was in the morning (< 13:00) and now it is afternoon/evening (>= 14:00)
//       // This means they forgot to check out of the first half of a brake shift.
//       if (checkInH < 13 && nowH >= 14) {
//         const autoCheckOutTime = new Date(existingCheckIn.checkInTime.getTime() + 6 * 60 * 60 * 1000); // Assume 6 hours
//         existingCheckIn.checkOutTime = autoCheckOutTime;
//         existingCheckIn.totalHours = 6;
//         existingCheckIn.status = "checked-out";
//         existingCheckIn.reason = "Auto-checkout (missing first half checkout)";
//         await existingCheckIn.save();
//       } else {
//         return res.status(400).json({ message: "Already checked-in for today" });
//       }
//     }

//     // Save attendance record
//     const attendanceData = {
//       employeeId,
//       employeeEmail,
//       checkInTime: new Date(),
//       latitude,
//       longitude,
//       distance,
//       onsite,
//       officeName: assignedLocation.name,
//       status: "checked-in",
//     };

//     // ✅ Store reason only if provided
//     if (reason) {
//       attendanceData.reason = reason.trim();
//     }

//     const attendance = await Attendance.create(attendanceData);

//     // ✅ Add employee name to response (not to database)
//     const employeeName = employee.name || employeeEmail.split('@')[0];

//     res.status(200).json({
//       message: onsite
//         ? `✅ Welcome to the office, ${employeeName}! Check-in successful (Inside assigned location: ${distance}m away)`
//         : `✅ Check-in successful, ${employeeName} (Outside assigned location: ${distance}m away)`,
//       attendance,
//       employeeName: employeeName, // ✅ Return employee name
//     });
//   } catch (err) {
//     console.error("Check-in error:", err);
//     res.status(500).json({ message: "Check-In failed", error: err.message });
//   }
// }; agr kaam nhi kre to ye comment out kr lo 


// exports.checkIn = async (req, res) => {
//   try {
//     const { employeeId, employeeEmail, latitude, longitude, reason } = req.body;

//     if (!employeeId || !employeeEmail || !latitude || !longitude) {
//       return res.status(400).json({ message: "Employee ID, email, and location are required" });
//     }

//     const employee = await Employee.findOne({ employeeId }).populate("location");
//     if (!employee) {
//       return res.status(404).json({ message: "Employee not found" });
//     }

//     const assignedLocation = employee.location;
//     if (!assignedLocation) {
//       return res.status(404).json({ message: "No location assigned to employee" });
//     }

//     const distance = haversineDistance(
//       assignedLocation.latitude,
//       assignedLocation.longitude,
//       latitude,
//       longitude
//     );

//     const onsite = distance <= ONSITE_RADIUS_M;

//     const startOfToday = new Date();
//     startOfToday.setHours(0, 0, 0, 0);

//     const existingCheckIn = await Attendance.findOne({
//       employeeId,
//       checkInTime: { $gte: startOfToday },
//       status: "checked-in",
//     });

//     if (existingCheckIn) {
//       const checkInH = new Date(existingCheckIn.checkInTime).getHours();
//       const nowH = new Date().getHours();

//       if (checkInH < 13 && nowH >= 14) {
//         const autoCheckOutTime = new Date(existingCheckIn.checkInTime.getTime() + 6 * 60 * 60 * 1000);
//         existingCheckIn.checkOutTime = autoCheckOutTime;
//         existingCheckIn.totalHours = 6;
//         existingCheckIn.status = "checked-out";
//         existingCheckIn.reason = "Auto-checkout (missing first half checkout)";
//         await existingCheckIn.save();
//       } else {
//         return res.status(400).json({ message: "Already checked-in for today" });
//       }
//     }

//     const attendanceData = {
//       employeeId,
//       employeeEmail,
//       checkInTime: new Date(),
//       latitude,
//       longitude,
//       distance,
//       onsite,
//       officeName: assignedLocation.name,
//       status: "checked-in",
//     };

//     if (reason) {
//       attendanceData.reason = reason.trim();
//     }

//     const attendance = await Attendance.create(attendanceData);
//     const employeeName = employee.name || employeeEmail.split('@')[0];

//     res.status(200).json({
//       message: onsite
//         ? `✅ Welcome to the office, ${employeeName}! Check-in successful (Inside assigned location: ${distance}m away)`
//         : `✅ Check-in successful, ${employeeName} (Outside assigned location: ${distance}m away)`,
//       attendance,
//       employeeName: employeeName,
//     });
//   } catch (err) {
//     console.error("Check-in error:", err);
//     res.status(500).json({ message: "Check-In failed", error: err.message });
//   }
// };



// // ==================== CHECK-IN WITH IMAGE ====================
// exports.checkIn = async (req, res) => {
//   try {
//     const { employeeId, employeeEmail, latitude, longitude, reason } = req.body;
    
//     // ✅ Get image from multer and convert to custom path
//     let checkInImage = null;
//     if (req.file) {
//       // Convert Windows path to URL path
//       const fileName = req.file.filename;
//       checkInImage = `/uploads/attendanceimage/${fileName}`;
//     }

//     if (!employeeId || !employeeEmail || !latitude || !longitude) {
//       return res.status(400).json({ message: "Employee ID, email, and location are required" });
//     }

//     const employee = await Employee.findOne({ employeeId }).populate("location");
//     if (!employee) {
//       return res.status(404).json({ message: "Employee not found" });
//     }

//     // ✅ Get address from coordinates
//     const address = await getAddressFromCoords(latitude, longitude);

//     // ⭐ UPDATE: Save location in employee DB on check-in WITH ADDRESS
//     employee.latitude = latitude;
//     employee.longitude = longitude;
//     employee.address = address;
//     employee.lastCheckInLocation = {
//       latitude: latitude,
//       longitude: longitude,
//       timestamp: new Date(),
//       address: address
//     };
//     await employee.save();

//     const assignedLocation = employee.location;
//     if (!assignedLocation) {
//       return res.status(404).json({ message: "No location assigned to employee" });
//     }

//     const distance = haversineDistance(
//       assignedLocation.latitude,
//       assignedLocation.longitude,
//       latitude,
//       longitude
//     );

//     const onsite = distance <= ONSITE_RADIUS_M;

//     const startOfToday = new Date();
//     startOfToday.setHours(0, 0, 0, 0);

//     const existingCheckIn = await Attendance.findOne({
//       employeeId,
//       checkInTime: { $gte: startOfToday },
//       status: "checked-in",
//     });

//     if (existingCheckIn) {
//       const checkInH = new Date(existingCheckIn.checkInTime).getHours();
//       const nowH = new Date().getHours();

//       if (checkInH < 13 && nowH >= 14) {
//         const autoCheckOutTime = new Date(existingCheckIn.checkInTime.getTime() + 6 * 60 * 60 * 1000);
//         existingCheckIn.checkOutTime = autoCheckOutTime;
//         existingCheckIn.totalHours = 6;
//         existingCheckIn.status = "checked-out";
//         existingCheckIn.reason = "Auto-checkout (missing first half checkout)";
//         await existingCheckIn.save();
//       } else {
//         return res.status(400).json({ message: "Already checked-in for today" });
//       }
//     }

//     const attendanceData = {
//       employeeId,
//       employeeEmail,
//       name: employee.name || employeeEmail.split('@')[0],
//       checkInTime: new Date(),
//       latitude,
//       longitude,
//       distance,
//       onsite,
//       officeName: assignedLocation.name,
//       status: "checked-in",
//       checkInImage: checkInImage, // ✅ Save check-in image with custom path
//     };

//     if (reason) {
//       attendanceData.reason = reason.trim();
//     }

//     const attendance = await Attendance.create(attendanceData);
//     const employeeName = employee.name || employeeEmail.split('@')[0];

//     res.status(200).json({
//       message: onsite
//         ? `✅ Welcome to the office, ${employeeName}! Check-in successful (Inside assigned location: ${distance}m away)`
//         : `✅ Check-in successful, ${employeeName} (Outside assigned location: ${distance}m away)`,
//       attendance,
//       employeeName: employeeName,
//       employeeLocation: {
//         latitude: employee.latitude,
//         longitude: employee.longitude,
//         address: employee.address,
//         lastUpdated: employee.lastCheckInLocation?.timestamp || new Date()
//       }
//     });
//   } catch (err) {
//     console.error("Check-in error:", err);
//     res.status(500).json({ message: "Check-In failed", error: err.message });
//   }
// };


exports.checkIn = async (req, res) => {
  console.log("\n========================================");
  console.log("📍 [CHECK-IN] Request received at:", new Date().toISOString());

  try {
    const { employeeId, employeeEmail, latitude, longitude, reason } = req.body;

    console.log("📥 [CHECK-IN] Payload:", {
      employeeId: employeeId || null,
      employeeEmail: employeeEmail || null,
      latitude,
      longitude,
      reason: reason || null,
      hasImage: !!req.file,
    });

    // ✅ Get image from multer and convert to custom path
    let checkInImage = null;
    if (req.file) {
      const fileName = req.file.filename;
      checkInImage = `/uploads/attendanceimage/${fileName}`;
      console.log("🖼️ [CHECK-IN] Image uploaded:", checkInImage);
    }

    if (!employeeId || !employeeEmail || !latitude || !longitude) {
      console.log("❌ [CHECK-IN] Validation failed: missing required fields");
      return res.status(400).json({ message: "Employee ID, email, and location are required" });
    }

    const employee = await Employee.findOne({ employeeId }).populate("location");
    if (!employee) {
      console.log("❌ [CHECK-IN] Employee not found:", employeeId);
      return res.status(404).json({ message: "Employee not found" });
    }
    console.log("✅ [CHECK-IN] Employee found:", employee.name, "|", employee.employeeId);

    // ✅ Get address from coordinates
    const address = await getAddressFromCoords(latitude, longitude);

    // ⭐ UPDATE: Save location in employee DB on check-in WITH ADDRESS
    employee.latitude = latitude;
    employee.longitude = longitude;
    employee.address = address;
    employee.lastCheckInLocation = {
      latitude: latitude,
      longitude: longitude,
      timestamp: new Date(),
      address: address,
    };
    await employee.save();

    const assignedLocation = employee.location;
    if (!assignedLocation) {
      console.log("❌ [CHECK-IN] No location assigned to employee");
      return res.status(404).json({ message: "No location assigned to employee" });
    }

    const distance = haversineDistance(
      assignedLocation.latitude,
      assignedLocation.longitude,
      latitude,
      longitude
    );

    const onsite = distance <= ONSITE_RADIUS_M;

    console.log("📏 [CHECK-IN] Distance:", Math.round(distance) + "m", "| Onsite:", onsite);

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const existingCheckIn = await Attendance.findOne({
      employeeId,
      checkInTime: { $gte: startOfToday },
      status: "checked-in",
    });

    if (existingCheckIn) {
      const checkInH = new Date(existingCheckIn.checkInTime).getHours();
      const nowH = new Date().getHours();

      if (checkInH < 13 && nowH >= 14) {
        const autoCheckOutTime = new Date(existingCheckIn.checkInTime.getTime() + 6 * 60 * 60 * 1000);
        existingCheckIn.checkOutTime = autoCheckOutTime;
        existingCheckIn.totalHours = 6;
        existingCheckIn.status = "checked-out";
        existingCheckIn.reason = "Auto-checkout (missing first half checkout)";
        await existingCheckIn.save();
        console.log("🔄 [CHECK-IN] Auto-checkout applied to previous check-in");
      } else {
        console.log("⚠️ [CHECK-IN] Already checked-in for today");
        return res.status(400).json({ message: "Already checked-in for today" });
      }
    }

    const empShiftDoc = await Shift.findOne({
      $or: [
        { "employeeAssignment.employeeId": employeeId, isActive: true, isMasterShift: false },
        { employeeId, isMasterShift: { $exists: false } }
      ]
    }).lean();
    const resolvedShiftHours = resolveShiftHoursFromDoc(empShiftDoc, employee, new Date());

    const attendanceData = {
      employeeId,
      employeeEmail,
      name: employee.name || employeeEmail.split('@')[0],
      checkInTime: new Date(),
      latitude,
      longitude,
      distance,
      onsite,
      officeName: assignedLocation.name,
      status: "checked-in",
      checkInImage: checkInImage,
      assignedShiftHours: resolvedShiftHours,
    };

    if (reason) {
      attendanceData.reason = reason.trim();
    }

    const attendance = await Attendance.create(attendanceData);
    clearSummaryCacheSafe();
    const employeeName = employee.name || employeeEmail.split('@')[0];
    console.log("✅ [CHECK-IN] Attendance created:", attendance._id);

    // ========================================
    // 📤 PUSH NOTIFICATION ON CHECK-IN (fire & forget — response me kuch nahi)
    // ========================================
    const tokenToUse = employee.fcmToken;

    console.log("🔔 [FCM] Token available:", tokenToUse ? `${tokenToUse.substring(0, 20)}...` : "NO");

    if (tokenToUse) {
      const title = "Check-In Successful ✅";
      const body = onsite
        ? `Welcome to the office, ${employeeName}! You checked in at ${assignedLocation.name} (${Math.round(distance)}m away).`
        : `Check-in successful, ${employeeName}! You are outside the office (${Math.round(distance)}m away).`;

      console.log("📤 [FCM] Sending check-in push to:", `${tokenToUse.substring(0, 20)}...`);
      console.log("📤 [FCM] Title:", title);
      console.log("📤 [FCM] Body:", body);

      try {
        const result = await sendToToken({
          token: tokenToUse,
          title,
          body,
          data: {
            type: "CHECK_IN_SUCCESS",
            employeeId: String(employee.employeeId),
            attendanceId: String(attendance._id),
            onsite: String(onsite),
            distance: String(Math.round(distance)),
            timestamp: new Date().toISOString(),
          },
        });

        if (result.success) {
          console.log("✅ [FCM] CHECK-IN PUSH SENT. MessageId:", result.messageId);
        } else {
          console.error(
            "❌ [FCM] CHECK-IN PUSH FAILED. Code:",
            result.code,
            "| Error:",
            result.error
          );

          // 🧹 Invalid token — clear from DB
          if (
            result.code === "messaging/registration-token-not-registered" ||
            result.error === "NotRegistered" ||
            result.code === "messaging/invalid-registration-token"
          ) {
            console.log("🧹 [FCM] Invalid token — clearing from DB");
            employee.fcmToken = null;
            employee.isFcmTokenStored = false;
            employee.fcmUpdatedAt = new Date();
            await employee.save();
          }
        }
      } catch (e) {
        console.error("❌ [FCM] CHECK-IN PUSH EXCEPTION:", e.message);
      }
    } else {
      console.log("⚠️ [FCM] No token available — skipping check-in push");
    }

    console.log("📨 [CHECK-IN] Sending response");
    console.log("========================================\n");

    // ✅ RESPONSE — bilkul original jaisa, kuch change nahi
    res.status(200).json({
      message: onsite
        ? `✅ Welcome to the office, ${employeeName}! Check-in successful (Inside assigned location: ${distance}m away)`
        : `✅ Check-in successful, ${employeeName} (Outside assigned location: ${distance}m away)`,
      attendance,
      employeeName: employeeName,
      employeeLocation: {
        latitude: employee.latitude,
        longitude: employee.longitude,
        address: employee.address,
        lastUpdated: employee.lastCheckInLocation?.timestamp || new Date()
      }
    });
  } catch (err) {
    console.error("❌ [CHECK-IN] EXCEPTION:", err);
    console.log("========================================\n");
    res.status(500).json({ message: "Check-In failed", error: err.message });
  }
};


// exports.checkOut = async (req, res) => {
//   try {
//     const { employeeId, latitude, longitude, reason } = req.body;
//     if (!employeeId || latitude == null || longitude == null) {
//       return res.status(400).json({ message: "Employee ID and location are required" });
//     }

//     // 1️⃣ Get Employee with assigned location
//     const employee = await Employee.findOne({ employeeId }).populate("location");
//     if (!employee) {
//       return res.status(404).json({ message: "Employee not found" });
//     }

//     const assignedLocation = employee.location;
//     if (!assignedLocation) {
//       return res.status(404).json({ message: "No location assigned to employee" });
//     }

//     // 2️⃣ Calculate distance between employee and assigned location
//     const distance = haversineDistance(
//       assignedLocation.latitude,
//       assignedLocation.longitude,
//       latitude,
//       longitude
//     );

//     const onsite = distance <= ONSITE_RADIUS_M;

//     // 3️⃣ Find today's check-in
//     const startOfToday = new Date();
//     startOfToday.setHours(0, 0, 0, 0);

//     const existingCheckIn = await Attendance.findOne({
//       employeeId,
//       checkInTime: { $gte: startOfToday },
//       status: "checked-in",
//     });

//     if (!existingCheckIn) {
//       return res.status(400).json({ message: "No check-in found for today" });
//     }

//     // 4️⃣ Calculate total hours
//     const checkOutTime = new Date();
//     const checkInTime = new Date(existingCheckIn.checkInTime);
//     const totalHours = ((checkOutTime - checkInTime) / (1000 * 60 * 60)).toFixed(2);

//     // 5️⃣ Update attendance record
//     const updateData = {
//       checkOutTime,
//       totalHours,
//       status: "checked-out",
//       latitude,
//       longitude,
//       distance,
//       onsite,
//     };

//     if (!onsite) {
//       updateData.reason = reason || "No reason provided";
//     }

//     const attendance = await Attendance.findByIdAndUpdate(
//       existingCheckIn._id,
//       updateData,
//       { new: true }
//     );

//     // ✅ Add employee name to response
//     const employeeName = employee.name || "Employee";

//     // ✅ Log checkout activity
//     await logActivity({
//       userId: employeeId,
//       userName: employeeName,
//       userEmail: employee.email || "",
//       userRole: "employee",
//       action: "logout",
//       actionDetails: `Employee checked out after ${totalHours} hours`,
//       ipAddress: req.ip || req.connection.remoteAddress,
//       metadata: {
//         checkInTime: checkInTime,
//         checkOutTime: checkOutTime,
//         totalHours: totalHours,
//         location: assignedLocation.name,
//         onsite: onsite,
//         distance: distance
//       },
//     });

//     res.status(200).json({
//       message: onsite
//         ? `✅ Goodbye, ${employeeName}! Check-out successful. Total hours: ${totalHours} (Inside assigned location: ${distance}m away)`
//         : `✅ Goodbye, ${employeeName}! Check-out successful. Total hours: ${totalHours} (Outside assigned location: ${distance}m away)`,
//       attendance,
//       employeeName: employeeName, // ✅ Return employee name
//       totalHours,
//     });
//   } catch (err) {
//     console.error("Check-out error:", err);
//     res.status(500).json({ message: "Check-Out failed", error: err.message });
//   }
// };



// exports.checkOut = async (req, res) => {
//   try {

//     const {
//       employeeId,
//       latitude,
//       longitude,
//       reason,
//     } = req.body;

//     if (
//       !employeeId ||
//       latitude == null ||
//       longitude == null
//     ) {
//       return res.status(400).json({
//         message:
//           "Employee ID and location are required",
//       });
//     }

//     // =========================
//     // GET EMPLOYEE
//     // =========================

//     const employee = await Employee.findOne({
//       employeeId,
//     }).populate("location");

//     if (!employee) {
//       return res.status(404).json({
//         message: "Employee not found",
//       });
//     }

//     const assignedLocation = employee.location;

//     if (!assignedLocation) {
//       return res.status(404).json({
//         message:
//           "No location assigned to employee",
//       });
//     }

//     // =========================
//     // CALCULATE DISTANCE
//     // =========================

//     const distance = haversineDistance(
//       assignedLocation.latitude,
//       assignedLocation.longitude,
//       latitude,
//       longitude
//     );

//     const onsite =
//       distance <= ONSITE_RADIUS_M;

//     // =========================
//     // FIND TODAY ATTENDANCE
//     // =========================

//     const startOfToday = new Date();

//     startOfToday.setHours(0, 0, 0, 0);

//     const existingCheckIn =
//       await Attendance.findOne({
//         employeeId,
//         checkInTime: {
//           $gte: startOfToday,
//         },
//         status: {
//           $in: [
//             "checked-in",
//             "on-break",
//           ],
//         },
//       });

//     if (!existingCheckIn) {
//       return res.status(400).json({
//         message:
//           "No active check-in found for today",
//       });
//     }

//     // =========================
//     // AUTO CLOSE ACTIVE BREAK
//     // =========================

//     const activeBreak =
//       existingCheckIn.breaks.find(
//         (b) => b.breakIn && !b.breakOut
//       );

//     if (activeBreak) {

//       activeBreak.breakOut =
//         new Date();

//       const breakMinutes =
//         (activeBreak.breakOut -
//           activeBreak.breakIn) /
//         (1000 * 60);

//       activeBreak.breakMinutes =
//         Math.round(breakMinutes);
//     }

//     // =========================
//     // TOTAL BREAK MINUTES
//     // =========================

//     existingCheckIn.totalBreakMinutes =
//       existingCheckIn.breaks.reduce(
//         (sum, b) =>
//           sum + (b.breakMinutes || 0),
//         0
//       );

//     // =========================
//     // TIME CALCULATIONS
//     // =========================

//     const checkOutTime = new Date();

//     const checkInTime = new Date(
//       existingCheckIn.checkInTime
//     );

//     // Presence Hours
//     const totalHours =
//       (checkOutTime - checkInTime) /
//       (1000 * 60 * 60);

//     // Working Hours
//     const workingHours =
//       totalHours -
//       (existingCheckIn.totalBreakMinutes /
//         60);

//     // OT Hours
//     const otHours =
//       workingHours >
//       existingCheckIn.assignedShiftHours
//         ? workingHours -
//           existingCheckIn.assignedShiftHours
//         : 0;

//     // Hourly Rate
//     const hourlyRate =
//       existingCheckIn.basicSalary /
//       existingCheckIn.workingDays /
//       existingCheckIn.assignedShiftHours;

//     // OT Rate
//     const otRate =
//       hourlyRate *
//       existingCheckIn.otMultiplier;

//     // OT Amount
//     const otAmount =
//       otHours * otRate;

//     // =========================
//     // UPDATE DATA
//     // =========================

//     existingCheckIn.checkOutTime =
//       checkOutTime;

//     existingCheckIn.totalHours =
//       totalHours.toFixed(2);

//     existingCheckIn.workingHours =
//       workingHours.toFixed(2);

//     existingCheckIn.otHours =
//       otHours.toFixed(2);

//     existingCheckIn.hourlyRate =
//       hourlyRate.toFixed(2);

//     existingCheckIn.otRate =
//       otRate.toFixed(2);

//     existingCheckIn.otAmount =
//       otAmount.toFixed(2);

//     existingCheckIn.status =
//       "checked-out";

//     existingCheckIn.latitude =
//       latitude;

//     existingCheckIn.longitude =
//       longitude;

//     existingCheckIn.distance =
//       distance;

//     existingCheckIn.onsite =
//       onsite;

//     if (!onsite) {
//       existingCheckIn.reason =
//         reason || "No reason provided";
//     }

//     await existingCheckIn.save();

//     // =========================
//     // EMPLOYEE NAME
//     // =========================

//     const employeeName =
//       employee.name || "Employee";

//     // =========================
//     // ACTIVITY LOG
//     // =========================

//     await logActivity({
//       userId: employeeId,

//       userName: employeeName,

//       userEmail:
//         employee.email || "",

//       userRole: "employee",

//       action: "logout",

//       actionDetails:
//         `Employee checked out after ${workingHours.toFixed(2)} working hours`,

//       ipAddress:
//         req.ip ||
//         req.connection.remoteAddress,

//       metadata: {
//         checkInTime,
//         checkOutTime,

//         totalHours:
//           totalHours.toFixed(2),

//         workingHours:
//           workingHours.toFixed(2),

//         totalBreakMinutes:
//           existingCheckIn.totalBreakMinutes,

//         otHours:
//           otHours.toFixed(2),

//         otAmount:
//           otAmount.toFixed(2),

//         location:
//           assignedLocation.name,

//         onsite,

//         distance,
//       },
//     });

//     // =========================
//     // RESPONSE
//     // =========================

//     res.status(200).json({
//       message: onsite
//         ? `✅ Goodbye, ${employeeName}! Check-out successful`
//         : `✅ Goodbye, ${employeeName}! Check-out successful (Outside office location)`,

//       employeeName,

//       attendance: existingCheckIn,

//       summary: {
//         totalHours:
//           totalHours.toFixed(2),

//         breakMinutes:
//           existingCheckIn.totalBreakMinutes,

//         workingHours:
//           workingHours.toFixed(2),

//         otHours:
//           otHours.toFixed(2),

//         otAmount:
//           otAmount.toFixed(2),
//       },
//     });

//   } catch (err) {

//     console.error(
//       "Check-out error:",
//       err
//     );

//     res.status(500).json({
//       message: "Check-Out failed",
//       error: err.message,
//     });

//   }
// }; agr kaam nhi kiya to ye comment out kr od ok


// exports.checkOut = async (req, res) => {
//   try {
//     const { employeeId, latitude, longitude, reason } = req.body;

//     if (!employeeId || latitude == null || longitude == null) {
//       return res.status(400).json({ message: "Employee ID and location are required" });
//     }

//     const employee = await Employee.findOne({ employeeId }).populate("location");
//     if (!employee) {
//       return res.status(404).json({ message: "Employee not found" });
//     }

//     const assignedLocation = employee.location;
//     if (!assignedLocation) {
//       return res.status(404).json({ message: "No location assigned to employee" });
//     }

//     const distance = haversineDistance(
//       assignedLocation.latitude,
//       assignedLocation.longitude,
//       latitude,
//       longitude
//     );
//     const onsite = distance <= ONSITE_RADIUS_M;

//     const startOfToday = new Date();
//     startOfToday.setHours(0, 0, 0, 0);

//     const existingCheckIn = await Attendance.findOne({
//       employeeId,
//       checkInTime: { $gte: startOfToday },
//       status: { $in: ["checked-in", "on-break"] },
//     });

//     if (!existingCheckIn) {
//       return res.status(400).json({ message: "No active check-in found for today" });
//     }

//     const activeBreak = existingCheckIn.breaks.find((b) => b.breakIn && !b.breakOut);
//     if (activeBreak) {
//       activeBreak.breakOut = new Date();
//       const breakMinutes = (activeBreak.breakOut - activeBreak.breakIn) / (1000 * 60);
//       activeBreak.breakMinutes = Math.round(breakMinutes);
//     }

//     existingCheckIn.totalBreakMinutes = existingCheckIn.breaks.reduce((sum, b) => sum + (b.breakMinutes || 0), 0);

//     const checkOutTime = new Date();
//     const checkInTime = new Date(existingCheckIn.checkInTime);
//     const totalHours = (checkOutTime - checkInTime) / (1000 * 60 * 60);
//     const workingHours = totalHours - (existingCheckIn.totalBreakMinutes / 60);
//     const assignedShiftHours = employee.shiftHours || 8;
//     const otHours = workingHours > assignedShiftHours ? workingHours - assignedShiftHours : 0;

//     const hourlyRate = existingCheckIn.basicSalary / existingCheckIn.workingDays / existingCheckIn.assignedShiftHours;
//     const otRate = hourlyRate * existingCheckIn.otMultiplier;
//     const otAmount = otHours * otRate;

//     existingCheckIn.checkOutTime = checkOutTime;
//     existingCheckIn.totalHours = totalHours.toFixed(2);
//     existingCheckIn.workingHours = workingHours.toFixed(2);
//     existingCheckIn.otHours = otHours.toFixed(2);
//     existingCheckIn.hourlyRate = hourlyRate.toFixed(2);
//     existingCheckIn.otRate = otRate.toFixed(2);
//     existingCheckIn.otAmount = otAmount.toFixed(2);
//     existingCheckIn.status = "checked-out";
//     existingCheckIn.latitude = latitude;
//     existingCheckIn.longitude = longitude;
//     existingCheckIn.distance = distance;
//     existingCheckIn.onsite = onsite;

//     if (!onsite) {
//       existingCheckIn.reason = reason || "No reason provided";
//     }

//     await existingCheckIn.save();

//     // ============================================
//     // ============================================
//     // EXTRA DAYS TRACKING - ADD THIS LOGIC
//     // ============================================
//     // ============================================
//     const today = new Date();
//     const currentMonth = today.getMonth() + 1;
//     const currentYear = today.getFullYear();
//     const monthKey = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;

//     // Get employee with extraDays array
//     const emp = await Employee.findOne({ employeeId });

//     if (emp) {
//       // Get count of working days this month
//       const startOfMonth = new Date(currentYear, currentMonth - 1, 1);
//       const endOfMonth = new Date(currentYear, currentMonth, 0, 23, 59, 59);

//       const attendanceCount = await Attendance.countDocuments({
//         employeeId: employeeId,
//         status: "checked-out",
//         checkInTime: { $gte: startOfMonth, $lte: endOfMonth }
//       });

//       // If total working days exceed assignedWorkingDays
//       if (attendanceCount > (emp.assignedWorkingDays || 26)) {
//         // Check if this day is already recorded as extra day
//         const existingExtraDay = emp.extraDays.find(ed => {
//           const edDate = new Date(ed.date);
//           return edDate.toDateString() === today.toDateString();
//         });

//         if (!existingExtraDay) {
//           const extraHours = Math.max(0, workingHours - assignedShiftHours);
//           const usedBefore = new Date(today);
//           usedBefore.setMonth(usedBefore.getMonth() - 1); // 1 month before

//           const extraDayEntry = {
//             date: today,
//             day: today.toLocaleDateString('en-US', { 
//               weekday: 'long', 
//               day: 'numeric', 
//               month: 'long', 
//               year: 'numeric' 
//             }),
//             totalHours: Math.round(workingHours * 100) / 100,
//             extraHours: Math.round(extraHours * 100) / 100,
//             checkInTime: checkInTime,
//             checkOutTime: checkOutTime,
//             isCompOffRequested: false,
//             compOffRequestId: null,
//             month: monthKey,
//             year: currentYear,
//             monthNumber: currentMonth,
//             usedBefore: usedBefore,
//             status: 'active'
//           };

//           emp.extraDays.push(extraDayEntry);
//           await emp.save();

//           console.log(`✅ Extra day recorded for ${emp.name} on ${today.toDateString()}`);
//         }
//       }
//     }

//     const employeeName = employee.name || "Employee";

//     await logActivity({
//       userId: employeeId,
//       userName: employeeName,
//       userEmail: employee.email || "",
//       userRole: "employee",
//       action: "logout",
//       actionDetails: `Employee checked out after ${workingHours.toFixed(2)} working hours`,
//       ipAddress: req.ip || req.connection.remoteAddress,
//       metadata: {
//         checkInTime,
//         checkOutTime,
//         totalHours: totalHours.toFixed(2),
//         workingHours: workingHours.toFixed(2),
//         totalBreakMinutes: existingCheckIn.totalBreakMinutes,
//         otHours: otHours.toFixed(2),
//         otAmount: otAmount.toFixed(2),
//         location: assignedLocation.name,
//         onsite,
//         distance,
//       },
//     });

//     res.status(200).json({
//       message: onsite
//         ? `✅ Goodbye, ${employeeName}! Check-out successful`
//         : `✅ Goodbye, ${employeeName}! Check-out successful (Outside office location)`,
//       employeeName,
//       attendance: existingCheckIn,
//       summary: {
//         totalHours: totalHours.toFixed(2),
//         breakMinutes: existingCheckIn.totalBreakMinutes,
//         workingHours: workingHours.toFixed(2),
//         otHours: otHours.toFixed(2),
//         otAmount: otAmount.toFixed(2),
//       },
//     });

//   } catch (err) {
//     console.error("Check-out error:", err);
//     res.status(500).json({
//       message: "Check-Out failed",
//       error: err.message,
//     });
//   }
// };



// // ==================== CHECK-OUT WITH IMAGE ====================
// exports.checkOut = async (req, res) => {
//   try {
//     const { employeeId, latitude, longitude, reason } = req.body;
    
//     // ✅ Get image from multer and convert to custom path
//     let checkOutImage = null;
//     if (req.file) {
//       // Convert Windows path to URL path
//       const fileName = req.file.filename;
//       checkOutImage = `/uploads/attendanceimage/${fileName}`;
//     }

//     if (!employeeId || latitude == null || longitude == null) {
//       return res.status(400).json({ message: "Employee ID and location are required" });
//     }

//     const employee = await Employee.findOne({ employeeId }).populate("location");
//     if (!employee) {
//       return res.status(404).json({ message: "Employee not found" });
//     }

//     // ✅ Get address from coordinates
//     const address = await getAddressFromCoords(latitude, longitude);

//     // ⭐ UPDATE: Save location in employee DB on check-out WITH ADDRESS
//     employee.latitude = latitude;
//     employee.longitude = longitude;
//     employee.address = address;
//     employee.lastCheckOutLocation = {
//       latitude: latitude,
//       longitude: longitude,
//       timestamp: new Date(),
//       address: address
//     };
//     await employee.save();

//     const assignedLocation = employee.location;
//     if (!assignedLocation) {
//       return res.status(404).json({ message: "No location assigned to employee" });
//     }

//     const distance = haversineDistance(
//       assignedLocation.latitude,
//       assignedLocation.longitude,
//       latitude,
//       longitude
//     );
//     const onsite = distance <= ONSITE_RADIUS_M;

//     const startOfToday = new Date();
//     startOfToday.setHours(0, 0, 0, 0);

//     const existingCheckIn = await Attendance.findOne({
//       employeeId,
//       checkInTime: { $gte: startOfToday },
//       status: { $in: ["checked-in", "on-break"] },
//     });

//     if (!existingCheckIn) {
//       return res.status(400).json({ message: "No active check-in found for today" });
//     }

//     const activeBreak = existingCheckIn.breaks.find((b) => b.breakIn && !b.breakOut);
//     if (activeBreak) {
//       activeBreak.breakOut = new Date();
//       const breakMinutes = (activeBreak.breakOut - activeBreak.breakIn) / (1000 * 60);
//       activeBreak.breakMinutes = Math.round(breakMinutes);
//     }

//     existingCheckIn.totalBreakMinutes = existingCheckIn.breaks.reduce((sum, b) => sum + (b.breakMinutes || 0), 0);

//     const checkOutTime = new Date();
//     const checkInTime = new Date(existingCheckIn.checkInTime);
//     const totalHours = (checkOutTime - checkInTime) / (1000 * 60 * 60);
//     const workingHours = totalHours - (existingCheckIn.totalBreakMinutes / 60);
//     const assignedShiftHours = employee.shiftHours || 8;
//     const otHours = workingHours > assignedShiftHours ? workingHours - assignedShiftHours : 0;

//     const hourlyRate = existingCheckIn.basicSalary / existingCheckIn.workingDays / existingCheckIn.assignedShiftHours;
//     const otRate = hourlyRate * existingCheckIn.otMultiplier;
//     const otAmount = otHours * otRate;

//     existingCheckIn.checkOutTime = checkOutTime;
//     existingCheckIn.totalHours = totalHours.toFixed(2);
//     existingCheckIn.workingHours = workingHours.toFixed(2);
//     existingCheckIn.otHours = otHours.toFixed(2);
//     existingCheckIn.hourlyRate = hourlyRate.toFixed(2);
//     existingCheckIn.otRate = otRate.toFixed(2);
//     existingCheckIn.otAmount = otAmount.toFixed(2);
//     existingCheckIn.status = "checked-out";
//     existingCheckIn.latitude = latitude;
//     existingCheckIn.longitude = longitude;
//     existingCheckIn.distance = distance;
//     existingCheckIn.onsite = onsite;
//     existingCheckIn.checkOutImage = checkOutImage; // ✅ Save check-out image with custom path

//     if (!onsite) {
//       existingCheckIn.reason = reason || "No reason provided";
//     }

//     await existingCheckIn.save();

//     // ============================================
//     // EXTRA DAYS TRACKING
//     // ============================================
//     const today = new Date();
//     const currentMonth = today.getMonth() + 1;
//     const currentYear = today.getFullYear();
//     const monthKey = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;

//     const emp = await Employee.findOne({ employeeId });

//     if (emp) {
//       const startOfMonth = new Date(currentYear, currentMonth - 1, 1);
//       const endOfMonth = new Date(currentYear, currentMonth, 0, 23, 59, 59);

//       const attendanceCount = await Attendance.countDocuments({
//         employeeId: employeeId,
//         status: "checked-out",
//         checkInTime: { $gte: startOfMonth, $lte: endOfMonth }
//       });

//       if (attendanceCount > (emp.assignedWorkingDays || 26)) {
//         const existingExtraDay = emp.extraDays.find(ed => {
//           const edDate = new Date(ed.date);
//           return edDate.toDateString() === today.toDateString();
//         });

//         if (!existingExtraDay) {
//           const extraHours = Math.max(0, workingHours - assignedShiftHours);
//           const usedBefore = new Date(today);
//           usedBefore.setMonth(usedBefore.getMonth() - 1);

//           const extraDayEntry = {
//             date: today,
//             day: today.toLocaleDateString('en-US', { 
//               weekday: 'long', 
//               day: 'numeric', 
//               month: 'long', 
//               year: 'numeric' 
//             }),
//             totalHours: Math.round(workingHours * 100) / 100,
//             extraHours: Math.round(extraHours * 100) / 100,
//             checkInTime: checkInTime,
//             checkOutTime: checkOutTime,
//             isCompOffRequested: false,
//             compOffRequestId: null,
//             month: monthKey,
//             year: currentYear,
//             monthNumber: currentMonth,
//             usedBefore: usedBefore,
//             status: 'active'
//           };

//           emp.extraDays.push(extraDayEntry);
//           await emp.save();
//           console.log(`✅ Extra day recorded for ${emp.name} on ${today.toDateString()}`);
//         }
//       }
//     }

//     const employeeName = employee.name || "Employee";

//     await logActivity({
//       userId: employeeId,
//       userName: employeeName,
//       userEmail: employee.email || "",
//       userRole: "employee",
//       action: "logout",
//       actionDetails: `Employee checked out after ${workingHours.toFixed(2)} working hours`,
//       ipAddress: req.ip || req.connection.remoteAddress,
//       metadata: {
//         checkInTime,
//         checkOutTime,
//         totalHours: totalHours.toFixed(2),
//         workingHours: workingHours.toFixed(2),
//         totalBreakMinutes: existingCheckIn.totalBreakMinutes,
//         otHours: otHours.toFixed(2),
//         otAmount: otAmount.toFixed(2),
//         location: assignedLocation.name,
//         onsite,
//         distance,
//         checkoutLocation: {
//           latitude: latitude,
//           longitude: longitude,
//           address: address
//         },
//         checkInImage: existingCheckIn.checkInImage,
//         checkOutImage: existingCheckIn.checkOutImage,
//       },
//     });

//     res.status(200).json({
//       message: onsite
//         ? `✅ Goodbye, ${employeeName}! Check-out successful`
//         : `✅ Goodbye, ${employeeName}! Check-out successful (Outside office location)`,
//       employeeName,
//       attendance: existingCheckIn,
//       summary: {
//         totalHours: totalHours.toFixed(2),
//         breakMinutes: existingCheckIn.totalBreakMinutes,
//         workingHours: workingHours.toFixed(2),
//         otHours: otHours.toFixed(2),
//         otAmount: otAmount.toFixed(2),
//       },
//       employeeLocation: {
//         latitude: employee.latitude,
//         longitude: employee.longitude,
//         address: employee.address,
//         lastCheckIn: employee.lastCheckInLocation?.timestamp || null,
//         lastCheckOut: employee.lastCheckOutLocation?.timestamp || new Date()
//       }
//     });

//   } catch (err) {
//     console.error("Check-out error:", err);
//     res.status(500).json({
//       message: "Check-Out failed",
//       error: err.message,
//     });
//   }
// };




exports.checkOut = async (req, res) => {
  console.log("\n========================================");
  console.log("📍 [CHECK-OUT] Request received at:", new Date().toISOString());

  try {
    const { employeeId, latitude, longitude, reason } = req.body;

    console.log("📥 [CHECK-OUT] Payload:", {
      employeeId: employeeId || null,
      latitude,
      longitude,
      reason: reason || null,
      hasImage: !!req.file,
    });

    // ✅ Get image from multer and convert to custom path
    let checkOutImage = null;
    if (req.file) {
      const fileName = req.file.filename;
      checkOutImage = `/uploads/attendanceimage/${fileName}`;
      console.log("🖼️ [CHECK-OUT] Image uploaded:", checkOutImage);
    }

    if (!employeeId || latitude == null || longitude == null) {
      console.log("❌ [CHECK-OUT] Validation failed: missing required fields");
      return res.status(400).json({ message: "Employee ID and location are required" });
    }

    const employee = await Employee.findOne({ employeeId }).populate("location");
    if (!employee) {
      console.log("❌ [CHECK-OUT] Employee not found:", employeeId);
      return res.status(404).json({ message: "Employee not found" });
    }
    console.log("✅ [CHECK-OUT] Employee found:", employee.name, "|", employee.employeeId);

    // ✅ Get address from coordinates
    const address = await getAddressFromCoords(latitude, longitude);

    // ⭐ UPDATE: Save location in employee DB on check-out WITH ADDRESS
    employee.latitude = latitude;
    employee.longitude = longitude;
    employee.address = address;
    employee.lastCheckOutLocation = {
      latitude: latitude,
      longitude: longitude,
      timestamp: new Date(),
      address: address,
    };
    await employee.save();

    const assignedLocation = employee.location;
    if (!assignedLocation) {
      console.log("❌ [CHECK-OUT] No location assigned to employee");
      return res.status(404).json({ message: "No location assigned to employee" });
    }

    const distance = haversineDistance(
      assignedLocation.latitude,
      assignedLocation.longitude,
      latitude,
      longitude
    );
    const onsite = distance <= ONSITE_RADIUS_M;

    console.log("📏 [CHECK-OUT] Distance:", Math.round(distance) + "m", "| Onsite:", onsite);

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const existingCheckIn = await Attendance.findOne({
      employeeId,
      checkInTime: { $gte: startOfToday },
      status: { $in: ["checked-in", "on-break"] },
    });

    if (!existingCheckIn) {
      console.log("❌ [CHECK-OUT] No active check-in found for today");
      return res.status(400).json({ message: "No active check-in found for today" });
    }

    const activeBreak = existingCheckIn.breaks.find((b) => b.breakIn && !b.breakOut);
    if (activeBreak) {
      activeBreak.breakOut = new Date();
      const breakMinutes = (activeBreak.breakOut - activeBreak.breakIn) / (1000 * 60);
      activeBreak.breakMinutes = Math.round(breakMinutes);
    }

    existingCheckIn.totalBreakMinutes = existingCheckIn.breaks.reduce(
      (sum, b) => sum + (b.breakMinutes || 0),
      0
    );

    const empShiftDoc = await Shift.findOne({
      $or: [
        { "employeeAssignment.employeeId": employeeId, isActive: true, isMasterShift: false },
        { employeeId, isMasterShift: { $exists: false } }
      ]
    }).lean();

    const checkOutTime = new Date();
    const checkInTime = new Date(existingCheckIn.checkInTime);
    const totalHours = (checkOutTime - checkInTime) / (1000 * 60 * 60);
    const workingHours = totalHours - existingCheckIn.totalBreakMinutes / 60;
    const assignedShiftHours = resolveShiftHoursFromDoc(empShiftDoc, employee, checkInTime);
    const otHours = workingHours > assignedShiftHours ? workingHours - assignedShiftHours : 0;

    const hourlyRate =
      existingCheckIn.basicSalary /
      existingCheckIn.workingDays /
      (assignedShiftHours || existingCheckIn.assignedShiftHours || 9);
    const otRate = hourlyRate * existingCheckIn.otMultiplier;
    const otAmount = otHours * otRate;

    existingCheckIn.assignedShiftHours = assignedShiftHours;
    existingCheckIn.checkOutTime = checkOutTime;
    existingCheckIn.totalHours = totalHours.toFixed(2);
    existingCheckIn.workingHours = workingHours.toFixed(2);
    existingCheckIn.otHours = otHours.toFixed(2);
    existingCheckIn.hourlyRate = hourlyRate.toFixed(2);
    existingCheckIn.otRate = otRate.toFixed(2);
    existingCheckIn.otAmount = otAmount.toFixed(2);
    existingCheckIn.status = "checked-out";
    existingCheckIn.latitude = latitude;
    existingCheckIn.longitude = longitude;
    existingCheckIn.distance = distance;
    existingCheckIn.onsite = onsite;
    existingCheckIn.checkOutImage = checkOutImage;

    if (!onsite) {
      existingCheckIn.reason = reason || "No reason provided";
    }

    await existingCheckIn.save();
    clearSummaryCacheSafe();
    console.log("✅ [CHECK-OUT] Attendance updated. Working hours:", workingHours.toFixed(2));

    // ============================================
    // EXTRA DAYS TRACKING
    // ============================================
    const today = new Date();
    const currentMonth = today.getMonth() + 1;
    const currentYear = today.getFullYear();
    const monthKey = `${currentYear}-${String(currentMonth).padStart(2, "0")}`;

    const emp = await Employee.findOne({ employeeId });

    if (emp) {
      const startOfMonth = new Date(currentYear, currentMonth - 1, 1);
      const endOfMonth = new Date(currentYear, currentMonth, 0, 23, 59, 59);

      const attendanceCount = await Attendance.countDocuments({
        employeeId: employeeId,
        status: "checked-out",
        checkInTime: { $gte: startOfMonth, $lte: endOfMonth },
      });

      if (attendanceCount > (emp.assignedWorkingDays || 26)) {
        const existingExtraDay = emp.extraDays.find((ed) => {
          const edDate = new Date(ed.date);
          return edDate.toDateString() === today.toDateString();
        });

        if (!existingExtraDay) {
          const extraHours = Math.max(0, workingHours - assignedShiftHours);
          const usedBefore = new Date(today);
          usedBefore.setMonth(usedBefore.getMonth() - 1);

          const extraDayEntry = {
            date: today,
            day: today.toLocaleDateString("en-US", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            }),
            totalHours: Math.round(workingHours * 100) / 100,
            extraHours: Math.round(extraHours * 100) / 100,
            checkInTime: checkInTime,
            checkOutTime: checkOutTime,
            isCompOffRequested: false,
            compOffRequestId: null,
            month: monthKey,
            year: currentYear,
            monthNumber: currentMonth,
            usedBefore: usedBefore,
            status: "active",
          };

          emp.extraDays.push(extraDayEntry);
          await emp.save();
          console.log(`✅ [CHECK-OUT] Extra day recorded for ${emp.name} on ${today.toDateString()}`);
        }
      }
    }

    const employeeName = employee.name || "Employee";

    await logActivity({
      userId: employeeId,
      userName: employeeName,
      userEmail: employee.email || "",
      userRole: "employee",
      action: "logout",
      actionDetails: `Employee checked out after ${workingHours.toFixed(2)} working hours`,
      ipAddress: req.ip || req.connection.remoteAddress,
      metadata: {
        checkInTime,
        checkOutTime,
        totalHours: totalHours.toFixed(2),
        workingHours: workingHours.toFixed(2),
        totalBreakMinutes: existingCheckIn.totalBreakMinutes,
        otHours: otHours.toFixed(2),
        otAmount: otAmount.toFixed(2),
        location: assignedLocation.name,
        onsite,
        distance,
        checkoutLocation: {
          latitude: latitude,
          longitude: longitude,
          address: address,
        },
        checkInImage: existingCheckIn.checkInImage,
        checkOutImage: existingCheckIn.checkOutImage,
      },
    });

    // ========================================
    // 📤 PUSH NOTIFICATION ON CHECK-OUT (fire & forget — response me kuch nahi)
    // ========================================
    const tokenToUse = employee.fcmToken;
    console.log("🔔 [FCM] Token available:", tokenToUse ? `${tokenToUse.substring(0, 20)}...` : "NO");

    if (tokenToUse) {
      const title = "Check-Out Successful ✅";
      const body = onsite
        ? `Goodbye, ${employeeName}! You worked ${workingHours.toFixed(2)} hours today.`
        : `Goodbye, ${employeeName}! Check-out successful (Outside office, ${Math.round(distance)}m away).`;

      console.log("📤 [FCM] Sending check-out push to:", `${tokenToUse.substring(0, 20)}...`);
      console.log("📤 [FCM] Title:", title);
      console.log("📤 [FCM] Body:", body);

      try {
        const result = await sendToToken({
          token: tokenToUse,
          title,
          body,
          data: {
            type: "CHECK_OUT_SUCCESS",
            employeeId: String(employee.employeeId),
            attendanceId: String(existingCheckIn._id),
            onsite: String(onsite),
            distance: String(Math.round(distance)),
            workingHours: workingHours.toFixed(2),
            timestamp: new Date().toISOString(),
          },
        });

        if (result.success) {
          console.log("✅ [FCM] CHECK-OUT PUSH SENT. MessageId:", result.messageId);
        } else {
          console.error(
            "❌ [FCM] CHECK-OUT PUSH FAILED. Code:",
            result.code,
            "| Error:",
            result.error
          );

          // 🧹 Invalid token — clear from DB
          if (
            result.code === "messaging/registration-token-not-registered" ||
            result.error === "NotRegistered" ||
            result.code === "messaging/invalid-registration-token"
          ) {
            console.log("🧹 [FCM] Invalid token — clearing from DB");
            employee.fcmToken = null;
            employee.isFcmTokenStored = false;
            employee.fcmUpdatedAt = new Date();
            await employee.save();
          }
        }
      } catch (e) {
        console.error("❌ [FCM] CHECK-OUT PUSH EXCEPTION:", e.message);
      }
    } else {
      console.log("⚠️ [FCM] No token available — skipping check-out push");
    }

    console.log("📨 [CHECK-OUT] Sending response");
    console.log("========================================\n");

    // ✅ RESPONSE — bilkul original jaisa, kuch change nahi
    res.status(200).json({
      message: onsite
        ? `✅ Goodbye, ${employeeName}! Check-out successful`
        : `✅ Goodbye, ${employeeName}! Check-out successful (Outside office location)`,
      employeeName,
      attendance: existingCheckIn,
      summary: {
        totalHours: totalHours.toFixed(2),
        breakMinutes: existingCheckIn.totalBreakMinutes,
        workingHours: workingHours.toFixed(2),
        otHours: otHours.toFixed(2),
        otAmount: otAmount.toFixed(2),
      },
      employeeLocation: {
        latitude: employee.latitude,
        longitude: employee.longitude,
        address: employee.address,
        lastCheckIn: employee.lastCheckInLocation?.timestamp || null,
        lastCheckOut: employee.lastCheckOutLocation?.timestamp || new Date(),
      },
    });
  } catch (err) {
    console.error("❌ [CHECK-OUT] EXCEPTION:", err);
    console.log("========================================\n");
    res.status(500).json({
      message: "Check-Out failed",
      error: err.message,
    });
  }
};



exports.checkInForQR = async (req, res) => {
  try {
    const { employeeId, employeeEmail, latitude, longitude, reason, publicIp } = req.body;

    if (!employeeId || !employeeEmail || !latitude || !longitude) {
      return res.status(400).json({ message: "Employee ID, email, and location are required" });
    }

    const employee = await Employee.findOne({ employeeId }).populate("location");
    if (!employee) {
      return res.status(404).json({ message: "Employee not found" });
    }

    // ============ IP VALIDATION ============
    // Get the company ID from employee or use default
    const companyId = employee.companyId || 'COMP001';
    
    // Fetch company IP from database
    const companyIPRecord = await CompanyIP.findOne({ companyId });
    
    // Get the actual IP from request (either from body or from request IP)
    const clientIP = publicIp || req.ip || req.connection.remoteAddress;
    
    let ipValid = false;
    let ipMessage = '';
    
    if (companyIPRecord && companyIPRecord.publicIp) {
      // Check if client IP matches stored company IP
      // Handle IPv6 localhost and IPv4 comparison
      const storedIP = companyIPRecord.publicIp;
      const normalizedClientIP = clientIP.replace(/^::ffff:/, ''); // Remove IPv6 prefix if present
      const normalizedStoredIP = storedIP.replace(/^::ffff:/, '');
      
      ipValid = normalizedClientIP === normalizedStoredIP;
      
      if (ipValid) {
        ipMessage = `✅ IP validated successfully (${storedIP})`;
      } else {
        ipMessage = `⚠️ IP mismatch: Client IP (${normalizedClientIP}) does not match company IP (${storedIP})`;
      }
    } else {
      ipMessage = '⚠️ No company IP configured for validation';
    }
    // ========================================

    const assignedLocation = employee.location;
    if (!assignedLocation) {
      return res.status(404).json({ message: "No location assigned to employee" });
    }

    const distance = haversineDistance(
      assignedLocation.latitude,
      assignedLocation.longitude,
      latitude,
      longitude
    );

    const onsite = distance <= ONSITE_RADIUS_M;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const existingCheckIn = await Attendance.findOne({
      employeeId,
      checkInTime: { $gte: startOfToday },
      status: "checked-in",
    });

    if (existingCheckIn) {
      const checkInH = new Date(existingCheckIn.checkInTime).getHours();
      const nowH = new Date().getHours();

      if (checkInH < 13 && nowH >= 14) {
        const autoCheckOutTime = new Date(existingCheckIn.checkInTime.getTime() + 6 * 60 * 60 * 1000);
        existingCheckIn.checkOutTime = autoCheckOutTime;
        existingCheckIn.totalHours = 6;
        existingCheckIn.status = "checked-out";
        existingCheckIn.reason = "Auto-checkout (missing first half checkout)";
        await existingCheckIn.save();
      } else {
        return res.status(400).json({ message: "Already checked-in for today" });
      }
    }

    const attendanceData = {
      employeeId,
      employeeEmail,
      checkInTime: new Date(),
      latitude,
      longitude,
      distance,
      onsite,
      officeName: assignedLocation.name,
      status: "checked-in",
      ipAddress: clientIP, // Store the IP address
      ipValid: ipValid, // Store validation status
    };

    if (reason) {
      attendanceData.reason = reason.trim();
    }

    const attendance = await Attendance.create(attendanceData);
    const employeeName = employee.name || employeeEmail.split('@')[0];

    // Build response message
    let responseMessage = '';
    if (onsite && ipValid) {
      responseMessage = `✅ Welcome to the office, ${employeeName}! Check-in successful (Inside location: ${distance}m away)`;
    } else if (onsite && !ipValid) {
      responseMessage = `⚠️ Check-in successful but IP not validated. ${ipMessage}`;
    } else if (!onsite && ipValid) {
      responseMessage = `✅ Check-in successful (Outside location: ${distance}m away, IP validated)`;
    } else {
      responseMessage = `⚠️ Check-in successful (Outside location: ${distance}m away, IP validation failed)`;
    }

    res.status(200).json({
      message: responseMessage,
      attendance,
      employeeName: employeeName,
      ipValidation: {
        valid: ipValid,
        clientIP: clientIP,
        companyIP: companyIPRecord?.publicIp || 'Not configured',
        message: ipMessage
      }
    });
  } catch (err) {
    console.error("Check-in error:", err);
    res.status(500).json({ message: "Check-In failed", error: err.message });
  }
};



// =========================
// BREAK-IN CONTROLLER - FIXED
// =========================
exports.breakIn = async (req, res) => {
  try {
    const { employeeId, reason } = req.body;

    if (!employeeId) {
      return res.status(400).json({
        success: false,
        message: "Employee ID is required",
      });
    }

    // Latest attendance find karo (bina date filter ke)
    const attendance = await Attendance.findOne({ 
      employeeId: employeeId 
    }).sort({ checkInTime: -1 });

    if (!attendance) {
      return res.status(404).json({
        success: false,
        message: "No attendance found. Please check in first.",
      });
    }

    // Sirf status check
    if (attendance.status === "on-break") {
      return res.status(400).json({
        success: false,
        message: "You are already on a break",
      });
    }

    if (attendance.status === "checked-out") {
      return res.status(400).json({
        success: false,
        message: "You have already checked out for today",
      });
    }

    // Break add karo
    attendance.breaks.push({
      breakIn: new Date(),
      breakOut: null,
      breakMinutes: 0,
      reason: reason || "Break",
    });

    attendance.status = "on-break";
    await attendance.save();

    res.status(200).json({
      success: true,
      message: "Break started successfully",
      attendance,
    });

  } catch (err) {
    console.error("Break-In Error:", err);
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// =========================
// BREAK-OUT CONTROLLER - FIXED
// =========================
exports.breakOut = async (req, res) => {
  try {
    const { employeeId } = req.body;

    if (!employeeId) {
      return res.status(400).json({
        success: false,
        message: "Employee ID is required",
      });
    }

    // Latest attendance find karo jiska status on-break ho
    const attendance = await Attendance.findOne({ 
      employeeId: employeeId,
      status: "on-break"
    }).sort({ checkInTime: -1 });

    if (!attendance) {
      return res.status(400).json({
        success: false,
        message: "You are not on a break",
      });
    }

    // Active break dhundho
    let activeBreak = null;
    for (let i = attendance.breaks.length - 1; i >= 0; i--) {
      if (attendance.breaks[i].breakIn && !attendance.breaks[i].breakOut) {
        activeBreak = attendance.breaks[i];
        break;
      }
    }

    if (!activeBreak) {
      return res.status(400).json({
        success: false,
        message: "No active break found",
      });
    }

    // Break out
    activeBreak.breakOut = new Date();
    const breakMinutes = Math.round((activeBreak.breakOut - new Date(activeBreak.breakIn)) / 1000 / 60);
    activeBreak.breakMinutes = breakMinutes;

    // Total break minutes calculate karo
    let totalBreak = 0;
    for (const b of attendance.breaks) {
      totalBreak += (b.breakMinutes || 0);
    }
    attendance.totalBreakMinutes = totalBreak;

    // Status wapas checked-in
    attendance.status = "checked-in";
    await attendance.save();

    res.status(200).json({
      success: true,
      message: "Break ended successfully",
      breakMinutes: breakMinutes,
      totalBreakMinutes: totalBreak,
    });

  } catch (err) {
    console.error("Break-Out Error:", err);
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};



// ---------------- Employee Attendance ----------------
exports.getEmployeeAttendance = async (req, res) => {
  try {
    const { employeeId } = req.params;
    if (!employeeId)
      return res.status(400).json({ message: "Employee ID required" });

    const { month, year, all } = req.query;
    let filter = { employeeId };

    // ✅ If month and year provided (and not explicitly requesting all records), filter by month
    if (!all && month && year) {
      const m = parseInt(month, 10);
      const y = parseInt(year, 10);
      if (!isNaN(m) && !isNaN(y) && m >= 1 && m <= 12) {
        // Date range with buffer for timezone variations (IST UTC+5:30)
        const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0));
        start.setHours(start.getHours() - 12);
        const end = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
        end.setHours(end.getHours() + 12);

        filter.$or = [
          { checkInTime: { $gte: start, $lte: end } },
          { date: { $gte: start, $lte: end } },
          { createdAt: { $gte: start, $lte: end } }
        ];
      }
    }

    const [rawRecords, employee, empShiftDoc] = await Promise.all([
      Attendance.find(filter).sort({ checkInTime: -1 }).lean(),
      Employee.findOne({ employeeId }).lean(),
      Shift.findOne({
        $or: [
          { "employeeAssignment.employeeId": employeeId, isActive: true, isMasterShift: false },
          { employeeId, isMasterShift: { $exists: false } }
        ]
      }).lean()
    ]);

    const employeeName = employee ? employee.name : null;
    const records = empShiftDoc
      ? rawRecords.map((rec) => ({
          ...rec,
          assignedShiftHours: resolveShiftHoursFromDoc(
            empShiftDoc,
            employee,
            rec.checkInTime || rec.date || rec.createdAt
          ),
        }))
      : rawRecords;

    res.status(200).json({
      message: "Employee attendance fetched successfully",
      records,
      employeeName: employeeName, // ✅ Return employee name
    });
  } catch (err) {
    console.error("Get Employee Attendance Error:", err);
    res.status(500).json({
      message: "Failed to fetch attendance",
      error: err.message,
    });
  }
};

// ---------------- All Attendance ----------------
// exports.getAllAttendance = async (req, res) => {
//   try {
//     const { employeeId, fromDate, toDate } = req.query;

//     let filter = {};

//     // 🔹 Employee Filter
//     if (employeeId) {
//       filter.employeeId = employeeId;
//     }

//     // 🔹 Date Filter
//     if (fromDate && toDate) {
//       filter.checkInTime = {
//         $gte: new Date(fromDate),
//         $lte: new Date(toDate + "T23:59:59"),
//       };
//     }

//     // 🔹 Fetch with Filter
//     const records = await Attendance.find(filter).sort({ checkInTime: -1 });

//     res.status(200).json({
//       message: "Attendance records fetched successfully",
//       records,
//     });
//   } catch (err) {
//     console.error("Get All Attendance Error:", err);
//     res.status(500).json({
//       message: "Failed to fetch attendance",
//       error: err.message,
//     });
//   }
// };

// ---------------- All Attendance ----------------
exports.getAllAttendance = async (req, res) => {
  try {
    const { employeeId, fromDate, toDate, month, year, monthNum } = req.query;

    let filter = {};

    // 🔹 Employee Filter
    if (employeeId) {
      filter.employeeId = employeeId;
    }

    // 🔹 Month Filter (NEW)
    if (month) {
      // month format: "2026-04"
      const [yearStr, monthStr] = month.split('-');
      const startDate = new Date(parseInt(yearStr), parseInt(monthStr) - 1, 1);
      const endDate = new Date(parseInt(yearStr), parseInt(monthStr), 0);
      endDate.setHours(23, 59, 59, 999);
      
      filter.checkInTime = {
        $gte: startDate,
        $lte: endDate
      };
    }
    // 🔹 Alternative month filter using year and monthNum
    else if (year && monthNum) {
      const startDate = new Date(parseInt(year), parseInt(monthNum) - 1, 1);
      const endDate = new Date(parseInt(year), parseInt(monthNum), 0);
      endDate.setHours(23, 59, 59, 999);
      
      filter.checkInTime = {
        $gte: startDate,
        $lte: endDate
      };
    }
    // 🔹 Date Range Filter
    else if (fromDate && toDate) {
      filter.checkInTime = {
        $gte: new Date(fromDate),
        $lte: new Date(toDate + "T23:59:59"),
      };
    }
    // 🔹 Single Date Filter (fromDate only)
    else if (fromDate) {
      const startDate = new Date(fromDate);
      startDate.setHours(0, 0, 0, 0);
      const endDate = new Date(fromDate);
      endDate.setHours(23, 59, 59, 999);
      
      filter.checkInTime = {
        $gte: startDate,
        $lte: endDate
      };
    }

    // 🔹 Fetch with Filter
    const records = await Attendance.find(filter).sort({ checkInTime: -1 });

    res.status(200).json({
      message: "Attendance records fetched successfully",
      records,
    });
  } catch (err) {
    console.error("Get All Attendance Error:", err);
    res.status(500).json({
      message: "Failed to fetch attendance",
      error: err.message,
    });
  }
};



// ---------------- Today's Attendance (Optimized + Stats) ----------------
exports.getTodayAttendance = async (req, res) => {
  const startTime = process.hrtime.bigint();

  try {
    const {
      fromDate,
      toDate,
      month,
      page = 1,
      limit = 100,
      withTotal = "false",
      withStats = "true", // ✅ stats default ON
      cursor,
    } = req.query;

    let startDate, endDate;

    // ---------- UTC-safe date parser ----------
    const parseDate = (date) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
      const [year, month, day] = date.split("-").map(Number);
      const parsed = new Date(Date.UTC(year, month - 1, day));
      if (
        parsed.getUTCFullYear() !== year ||
        parsed.getUTCMonth() !== month - 1 ||
        parsed.getUTCDate() !== day
      ) return null;
      return parsed;
    };

    // ---------- Date range logic ----------
    if (month) {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
        return res.status(400).json({ message: "Invalid month format. Use YYYY-MM" });
      }
      const [year, monthNum] = month.split("-").map(Number);
      startDate = new Date(Date.UTC(year, monthNum - 1, 1));
      endDate = new Date(Date.UTC(year, monthNum, 1));
    } else if (fromDate || toDate) {
      if (fromDate) {
        startDate = parseDate(fromDate);
        if (!startDate) return res.status(400).json({ message: "Invalid fromDate. Use YYYY-MM-DD" });
      } else startDate = new Date(0);

      if (toDate) {
        const parsedEndDate = parseDate(toDate);
        if (!parsedEndDate) return res.status(400).json({ message: "Invalid toDate. Use YYYY-MM-DD" });
        endDate = new Date(parsedEndDate);
        endDate.setUTCDate(endDate.getUTCDate() + 1);
      } else endDate = new Date();

      if (startDate >= endDate) {
        return res.status(400).json({ message: "fromDate must be before or equal to toDate" });
      }
    } else {
      const now = new Date();
      startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      endDate = new Date(startDate);
      endDate.setUTCDate(endDate.getUTCDate() + 1);
    }

    const query = { checkInTime: { $gte: startDate, $lt: endDate } };

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 100));
    const skip = (pageNum - 1) * limitNum;

    const queryStart = process.hrtime.bigint();

    // ---------- Stats aggregate (fast, index-backed) ----------
    // ✅ Checked-in + Onsite + Remote counts ek hi aggregation me
    let statsPromise = Promise.resolve(null);
    if (withStats === "true") {
      statsPromise = Attendance.aggregate([
        { $match: query },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: {
              $sum: { $cond: [{ $eq: [{ $toLower: "$status" }, "checked-in"] }, 1, 0] },
            },
            onsite: {
              $sum: { $cond: [{ $eq: ["$onsite", true] }, 1, 0] },
            },
            remote: {
              $sum: { $cond: [{ $eq: ["$onsite", false] }, 1, 0] },
            },
          },
        },
        { $project: { _id: 0 } },
      ]).exec();
    }

    // ---------- Data query ----------
    let findQuery = Attendance.find(query)
      .sort({ checkInTime: -1, _id: -1 })
      .lean({ virtuals: false });

    if (cursor) findQuery = findQuery.where("_id").lt(cursor);
    else findQuery = findQuery.skip(skip);

    findQuery = findQuery.limit(limitNum);

    const needsTotal = withTotal === "true";

    // ✅ Parallel: data + stats + (optional) total
    const promises = [findQuery.exec(), statsPromise];
    if (needsTotal) promises.push(Attendance.countDocuments(query));

    const results = await Promise.all(promises);

    const records = results[0];
    const statsArr = results[1];
    const total = needsTotal ? results[2] : undefined;

    // Stats normalize
    const stats = {
      total: statsArr?.[0]?.total || 0,
      active: statsArr?.[0]?.active || 0,
      onsite: statsArr?.[0]?.onsite || 0,
      remote: statsArr?.[0]?.remote || 0,
    };

    const queryEnd = process.hrtime.bigint();
    const queryTime = Number(queryEnd - queryStart) / 1e6;
    const totalTime = Number(process.hrtime.bigint() - startTime) / 1e6;

    console.log("\n========== ATTENDANCE PERFORMANCE ==========");
    console.log("Range:", startDate.toISOString(), "→", endDate.toISOString());
    console.log("Page:", pageNum, "| Limit:", limitNum, "| Total:", total ?? "skipped");
    console.log("Returned:", records.length, "| Cursor:", cursor || "none");
    console.log("Stats:", stats);
    console.log("MongoDB Query:", queryTime.toFixed(2), "ms");
    console.log("Total Controller:", totalTime.toFixed(2), "ms");
    console.log("============================================\n");

    const response = {
      message: "Attendance fetched successfully",
      stats, // ✅ Stats cards ke liye
      pagination: {
        page: pageNum,
        limit: limitNum,
        returned: records.length,
        nextCursor: records.length === limitNum ? records[records.length - 1]._id : null,
        ...(needsTotal && { total, totalPages: Math.ceil(total / limitNum) }),
      },
      records,
    };

    return res.status(200).json(response);
  } catch (err) {
    console.error("Get Attendance Error:", err);
    return res.status(500).json({ message: "Failed to fetch attendance", error: err.message });
  }
};
 exports.getAbsentToday = async (req, res) => {
  try {
    const { fromDate, toDate, month } = req.query;

    let startDate, endDate;

    // ─── 1. Date Range Setup ───
    if (month) {
      const [year, monthNum] = month.split('-');
      startDate = new Date(year, parseInt(monthNum) - 1, 1);
      endDate = new Date(year, parseInt(monthNum), 0, 23, 59, 59, 999);
    } else if (fromDate && toDate) {
      startDate = new Date(fromDate);
      startDate.setHours(0, 0, 0, 0);
      endDate = new Date(toDate);
      endDate.setHours(23, 59, 59, 999);
    } else {
      startDate = new Date();
      startDate.setHours(0, 0, 0, 0);
      endDate = new Date();
      endDate.setHours(23, 59, 59, 999);
    }

    // ─── 2. Fetch Active Employees ───
    const activeEmployees = await Employee.find({
      status: { $ne: "inactive" },
    }).select("employeeId name department designation role profilePicture").lean();

    const activeEmployeesCount = activeEmployees.length;

    // ─── 3. Fetch Attendance in Range ───
    const attendanceRecords = await Attendance.find({
      checkInTime: { $gte: startDate, $lte: endDate },
    }).select("employeeId checkInTime").lean();

    // Set of present combinations: "EMP_ID_YYYY-MM-DD"
    const presentSet = new Set();
    attendanceRecords.forEach((rec) => {
      const dateObj = new Date(rec.checkInTime);
      const dateStr = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
      
      // Handle employeeId being object or string
      const empId = typeof rec.employeeId === 'object' ? rec.employeeId?.employeeId || rec.employeeId?._id : rec.employeeId;
      if (empId) {
        presentSet.add(`${empId}_${dateStr}`);
      }
    });

    // ─── 4. Generate Absent Records ───
    const absentRecords = [];
    
    // Loop through each day in the date range
    let currentDate = new Date(startDate);
    
    // Agar current month hai, toh aaj ke baad ke din mat count karo
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    if (currentDate <= today && endDate > today) {
      endDate = today;
    }

    while (currentDate <= endDate) {
      const dateStr = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`;
      const displayDateStr = currentDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, ' '); // e.g., "29 Nov 2026"

      // Har active employee ke liye check karo
      activeEmployees.forEach((emp) => {
        const empId = emp.employeeId;
        const isPresent = presentSet.has(`${empId}_${dateStr}`);

        if (!isPresent) {
          absentRecords.push({
            _id: `${emp._id}_${dateStr}`, // Unique ID for frontend mapping
            employeeId: emp.employeeId,
            name: emp.name,
            department: emp.department || "N/A",
            designation: emp.role || emp.designation || "N/A",
            profilePicture: emp.profilePicture || null,
            absentDate: displayDateStr,
            rawDate: dateStr, // YYYY-MM-DD format for sorting
          });
        }
      });

      // Next day
      currentDate.setDate(currentDate.getDate() + 1);
    }

    // ─── 5. Sort by Date (Descending) then Employee Name ───
    absentRecords.sort((a, b) => {
      if (a.rawDate !== b.rawDate) {
        return new Date(b.rawDate) - new Date(a.rawDate); // Latest date first
      }
      return a.name.localeCompare(b.name);
    });

    // ─── 6. Stats Calculation ───
    const totalAbsences = absentRecords.length;
    
    // Average Absent Rate (Total Absences / (Active Employees * Total Days))
    const diffTime = Math.abs(endDate - startDate);
    const totalDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) || 1;
    const totalPossibleAttendances = activeEmployeesCount * totalDays;
    
    const avgAbsentRate = totalPossibleAttendances > 0 
      ? Number(((totalAbsences / totalPossibleAttendances) * 100).toFixed(1)) 
      : 0;

    const stats = {
      totalAbsences,
      filteredAbsences: totalAbsences, // As no separate filters yet
      activeEmployees: activeEmployeesCount,
      avgAbsentRate: `${avgAbsentRate}%`,
    };

    console.log("\n========== ABSENT EMPLOYEE STATISTICS ==========");
    console.log(`Range: ${startDate.toDateString()} to ${endDate.toDateString()}`);
    console.log("Total Absences (Day-wise):", totalAbsences);
    console.log("Active Employees:", activeEmployeesCount);
    console.log("================================================\n");

    res.status(200).json({
      message: "Absent employees fetched successfully",
      stats,
      records: absentRecords,
    });

  } catch (err) {
    console.error("Get Absent Today Error:", err);
    res.status(500).json({
      message: "Failed to fetch absent employees",
      error: err.message,
    });
  }
};


exports.getLateAttendance = async (req, res) => {
  try {
    const { today, fromDate, toDate, month } = req.query;

    const TIME_ZONE = "Asia/Kolkata";
    const IST_OFFSET = 330; // 5 hours 30 minutes

    // ─── IST Date Helpers ───
    const getISTParts = (date = new Date()) => {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(date);

      const result = {};
      parts.forEach((p) => {
        result[p.type] = p.value;
      });

      return {
        year: Number(result.year),
        month: Number(result.month),
        day: Number(result.day),
      };
    };

    // Convert IST date/time to UTC Date
    const istToUTC = (year, month, day, hours = 0, minutes = 0, seconds = 0, ms = 0) => {
      return new Date(
        Date.UTC(year, month - 1, day, hours, minutes, seconds, ms)
        - IST_OFFSET * 60000
      );
    };

    const parseDate = (dateString) => {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString || "");

      if (!match) return null;

      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);

      const check = new Date(Date.UTC(year, month - 1, day));

      if (
        check.getUTCFullYear() !== year ||
        check.getUTCMonth() !== month - 1 ||
        check.getUTCDate() !== day
      ) {
        return null;
      }

      return { year, month, day };
    };

    // ─── 1. Date Range (Always IST) ───
    let rangeStart;
    let rangeEnd;

    if (month) {
      const match = /^(\d{4})-(\d{2})$/.exec(month);

      if (!match) {
        return res.status(400).json({
          message: "Invalid month format. Use YYYY-MM",
        });
      }

      const year = Number(match[1]);
      const monthNum = Number(match[2]);

      if (monthNum < 1 || monthNum > 12) {
        return res.status(400).json({
          message: "Invalid month",
        });
      }

      rangeStart = istToUTC(year, monthNum, 1);

      rangeEnd = istToUTC(
        year,
        monthNum + 1,
        0,
        23, 59, 59, 999
      );

    } else if (today === "true" || today === "1" || today === "") {

      const { year, month, day } = getISTParts();

      rangeStart = istToUTC(year, month, day);

      rangeEnd = istToUTC(
        year, month, day, 23, 59, 59, 999
      );

    } else if (fromDate || toDate) {

      const start = parseDate(fromDate || toDate);
      const end = parseDate(toDate || fromDate);

      if (!start || !end) {
        return res.status(400).json({
          message: "Invalid date format. Use YYYY-MM-DD",
        });
      }

      rangeStart = istToUTC(
        start.year, start.month, start.day
      );

      rangeEnd = istToUTC(
        end.year, end.month, end.day, 23, 59, 59, 999
      );

      if (rangeStart > rangeEnd) {
        return res.status(400).json({
          message: "fromDate cannot be greater than toDate",
        });
      }

    } else {

      const { year, month, day } = getISTParts();

      rangeStart = istToUTC(year, month, day);

      rangeEnd = istToUTC(
        year, month, day, 23, 59, 59, 999
      );
    }

    console.log("\n========== LATE ATTENDANCE ==========");
    console.log("Server Time:", new Date().toISOString());
    console.log("IST Time:", new Date().toLocaleString("en-IN", {
      timeZone: TIME_ZONE
    }));
    console.log("Range Start:", rangeStart.toISOString());
    console.log("Range End:", rangeEnd.toISOString());

    // ─── 2. Fetch Attendance ───
    const attendanceRecords = await Attendance.find({
      checkInTime: {
        $gte: rangeStart,
        $lte: rangeEnd,
      },
    }).lean();

    console.log("Attendance Records Found:", attendanceRecords.length);

    // ─── 3. Fetch Shift Assignments ───
    const allShifts = await Shift.find({
      isMasterShift: false,
      isActive: true,
      "employeeAssignment.employeeId": {
        $exists: true,
      },
    }).lean();

    const shiftMap = {};

    allShifts.forEach((shift) => {
      const empId = shift.employeeAssignment?.employeeId;

      if (empId) {
        shiftMap[empId] = shift;
      }
    });

    console.log("Shift Assignments Found:", allShifts.length);

    // ─── 4. Time Parser ───
    const timeToMinutes = (timeStr) => {
      if (!timeStr) return 0;

      const ampmMatch = timeStr.match(
        /(\d{1,2}):(\d{2})\s?(AM|PM)/i
      );

      if (ampmMatch) {
        let hours = parseInt(ampmMatch[1], 10);
        const minutes = parseInt(ampmMatch[2], 10);
        const ampm = ampmMatch[3].toUpperCase();

        if (ampm === "PM" && hours !== 12) hours += 12;
        if (ampm === "AM" && hours === 12) hours = 0;

        return hours * 60 + minutes;
      }

      const match = timeStr.match(/^(\d{1,2}):(\d{2})/);

      if (match) {
        return (
          parseInt(match[1], 10) * 60 +
          parseInt(match[2], 10)
        );
      }

      return 0;
    };

    // ─── 5. IST Time Formatter ───
    const formatISTTime = (date) => {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: TIME_ZONE,
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).format(date);
    };

    // ─── 6. Filter Late Employees ───
    const lateRecords = [];

    for (const record of attendanceRecords) {
      if (!record.checkInTime) continue;

      const empId =
        typeof record.employeeId === "object"
          ? record.employeeId?.employeeId ||
            record.employeeId?._id
          : record.employeeId;

      if (!empId) continue;

      const shiftAssignment = shiftMap[empId];

      let shiftStart = "09:00";
      let shiftEnd = "18:00";
      let shiftType = "DEFAULT";

      if (
        shiftAssignment?.timeSlots &&
        shiftAssignment.timeSlots.length > 0
      ) {
        shiftStart =
          shiftAssignment.timeSlots[0].startTime || "09:00";

        shiftEnd =
          shiftAssignment.timeSlots[0].endTime || "18:00";

        shiftType = shiftAssignment.shiftType || "DEFAULT";
      }

      const checkInDate = new Date(record.checkInTime);

      // Get actual IST date of attendance
      const { year, month, day } = getISTParts(checkInDate);

      const shiftStartMinutes = timeToMinutes(shiftStart);

      if (shiftStartMinutes === 0) continue;

      // Create shift start using IST, independent of server timezone
      const shiftStartDate = istToUTC(
        year,
        month,
        day,
        Math.floor(shiftStartMinutes / 60),
        shiftStartMinutes % 60
      );

      const graceMinutes = 5;

      const graceDate = new Date(
        shiftStartDate.getTime() + graceMinutes * 60000
      );

      console.log(
        `[LATE CHECK] ${empId}`,
        {
          checkInIST: formatISTTime(checkInDate),
          shiftStart,
          graceMinutes,
          expectedGraceTime: formatISTTime(graceDate),
        }
      );

      if (checkInDate > graceDate) {

        const diffMs =
          checkInDate.getTime() - graceDate.getTime();

        const lateByMinutes = Math.floor(diffMs / 60000);

        if (lateByMinutes > 0 && lateByMinutes < 480) {

          lateRecords.push({
            ...record,
            employeeId: empId,
            name: record.name || "Unknown",
            shiftStart,
            shiftEnd,
            shiftType,
            graceMinutes,
            actualCheckIn: record.checkInTime,
            lateByMinutes,
            expectedTime: formatISTTime(shiftStartDate),
            actualTime: formatISTTime(checkInDate),
          });
        }
      }
    }

    // ─── 7. Sort Newest First ───
    lateRecords.sort(
      (a, b) =>
        new Date(b.checkInTime) - new Date(a.checkInTime)
    );

    // ─── 8. Calculate Stats ───
    const totalLate = lateRecords.length;

    const totalLateMinutes = lateRecords.reduce(
      (sum, rec) => sum + rec.lateByMinutes,
      0
    );

    const avgLateMinutes =
      totalLate > 0
        ? Math.round(totalLateMinutes / totalLate)
        : 0;

    const mostLateEmployee =
      lateRecords.length > 0
        ? lateRecords.reduce((prev, current) =>
            prev.lateByMinutes > current.lateByMinutes
              ? prev
              : current
          )
        : null;

    console.log("Total Late:", totalLate);
    console.log("Total Late Minutes:", totalLateMinutes);
    console.log("=====================================\n");

    // ─── 9. Response ───
    return res.status(200).json({
      stats: {
        totalLate,
        totalLateMinutes,
        avgLateMinutes,
        mostLateEmployee: mostLateEmployee
          ? {
              name: mostLateEmployee.name,
              employeeId: mostLateEmployee.employeeId,
              lateByMinutes: mostLateEmployee.lateByMinutes,
            }
          : null,
      },

      message: "Late attendance fetched successfully",

      records: lateRecords,

      range: {
        from: rangeStart,
        to: rangeEnd,
      },
    });

  } catch (err) {
    console.error("Get Late Attendance Error:", err);

    return res.status(500).json({
      message: "Failed to fetch late attendance",
      error: err.message,
    });
  }
};

// ---------------- Attendance Summary ----------------
exports.getAttendanceSummary = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    // 1️⃣ Count all ACTIVE employees
    const totalEmployees = await Employee.countDocuments({ status: { $ne: 'inactive' } });
    const todayRecords = await Attendance.find({
      checkInTime: { $gte: today, $lte: endOfDay },
    });

    const presentToday = todayRecords.length;
    const tenAM = new Date(today);
    tenAM.setHours(10, 0, 0, 0);

    const lateToday = todayRecords.filter(
      (rec) => new Date(rec.checkInTime) >= tenAM
    ).length;

    const absentToday = Math.max(totalEmployees - presentToday, 0);
    const attendanceRate = totalEmployees
      ? ((presentToday / totalEmployees) * 100).toFixed(1)
      : 0;

    res.status(200).json({
      message: "Attendance summary fetched successfully",
      totals: {
        employees: totalEmployees,
        presentToday,
        absentToday,
        lateToday,
        attendanceRate,
      },
    });
  } catch (err) {
    console.error("❌ Attendance Summary Error:", err);
    res.status(500).json({ message: "Failed to fetch summary", error: err.message });
  }
};

exports.updateAttendance = async (req, res) => {
  try {
    const { attendanceId, employeeId, date, checkInTime, checkOutTime, hours, reason, comment } = req.body;

    // If attendanceId is provided, we update the existing record
    if (attendanceId) {
      // Find the existing record to maintain any fields not being updated, though we'll directly update what's passed
      const updateData = {
        updatedAt: new Date()
      };

      if (hours !== undefined) updateData.totalHours = parseFloat(hours) || 0;
      if (reason !== undefined) updateData.reason = reason;
      if (comment !== undefined) updateData.comment = comment;
      
      // Update checkInTime and checkOutTime if provided
      if (checkInTime) {
        updateData.checkInTime = new Date(checkInTime);
      }
      if (checkOutTime) {
        updateData.checkOutTime = new Date(checkOutTime);
      }

      const updatedAttendance = await Attendance.findByIdAndUpdate(
        attendanceId,
        updateData,
        { new: true }
      );

      if (!updatedAttendance) {
        return res.status(404).json({
          success: false,
          message: 'Attendance record not found'
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Attendance updated successfully',
        data: updatedAttendance
      });
    } 
    
    // If no attendanceId, but we have employeeId, checkInTime, etc. - Create a missing record
    else if (employeeId && checkInTime) {
      // Find employee to get email/name
      const Employee = require("../models/Employee");
      const employee = await Employee.findOne({ employeeId });
      
      const newAttendance = await Attendance.create({
        employeeId: employeeId,
        employeeEmail: employee ? employee.email : "",
        name: employee ? employee.name : "",
        checkInTime: new Date(checkInTime),
        checkOutTime: checkOutTime ? new Date(checkOutTime) : null,
        totalHours: parseFloat(hours) || 0,
        reason: reason || "",
        comment: comment || "",
        status: checkOutTime ? "checked-out" : "checked-in",
        // Default other fields appropriate for manual entry
        onsite: reason === "Onsite",
        distance: 0
      });

      return res.status(201).json({
        success: true,
        message: 'Missing attendance record created successfully',
        data: newAttendance
      });
    } 
    
    // Invalid request
    else {
      return res.status(400).json({
        success: false,
        message: 'Provide either attendanceId for update, or employeeId and checkInTime for creation'
      });
    }

  } catch (error) {
    console.error('Error updating/creating attendance:', error);
    res.status(500).json({
      success: false,
      message: 'Server error: ' + error.message
    });
  }
};

// ✅ Monthly Absence Summary
exports.getMonthlyAbsenceSummary = async (req, res) => {
  try {
    const year = new Date().getFullYear();
    const months = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];

    const monthlyData = [];

    // Get all attendance for the current year to minimize queries
    const startYear = new Date(year, 0, 1);
    const endYear = new Date(year, 11, 31, 23, 59, 59);

    // Aggregate attendance per month
    const attendanceByMonth = await Attendance.aggregate([
      {
        $match: {
          checkInTime: { $gte: startYear, $lte: endYear }
        }
      },
      {
        $group: {
          _id: { $month: "$checkInTime" },
          count: { $sum: 1 }
        }
      }
    ]);

    const attMap = {};
    attendanceByMonth.forEach(a => attMap[a._id] = a.count);

    const totalEmployees = await Employee.countDocuments({ status: { $ne: 'inactive' } });

    for (let i = 0; i < 12; i++) {
      const monthIndex = i + 1; // 1-based for aggregation
      const startOfMonth = new Date(year, i, 1);
      const endOfMonth = new Date(year, i + 1, 0);

      // Skip future months
      if (startOfMonth > new Date()) {
        monthlyData.push({ month: months[i], absent: 0 });
        continue;
      }

      // Calculate working days (excluding Sundays) 
      let workingDays = 0;
      let d = new Date(startOfMonth);
      const now = new Date();
      const effectiveEnd = (endOfMonth > now) ? now : endOfMonth;

      while (d <= effectiveEnd) {
        if (d.getDay() !== 0) workingDays++;
        d.setDate(d.getDate() + 1);
      }

      const expectedAttendance = totalEmployees * workingDays;
      const presentCount = attMap[monthIndex] || 0;
      const absentCount = Math.max(expectedAttendance - presentCount, 0);

      monthlyData.push({ month: months[i], absent: absentCount });
    }

    res.status(200).json({
      message: "Monthly absence summary fetched",
      data: monthlyData
    });
  } catch (err) {
    console.error("Monthly Absence Error:", err);
    res.status(500).json({ message: "Failed to fetch monthly absence", error: err.message });
  }
};



/**
 * Get extra days for an employee
 * Static assigned working days = 26
 * Extra days = presentDays - 26 (if presentDays > 26)
 */
exports.getExtraDays = async (req, res) => {
  try {
    const { employeeId } = req.params;
    const { month } = req.query;

    if (!employeeId) {
      return res.status(400).json({
        error: "employeeId is required"
      });
    }

    // Get employee details
    const employee = await Employee.findOne({ employeeId });
    if (!employee) {
      return res.status(404).json({
        error: `Employee not found with ID: ${employeeId}`
      });
    }

    // Set month range
    let targetMonth = month;
    let startDate, endDate;
    
    if (targetMonth) {
      const [year, monthNum] = targetMonth.split('-').map(Number);
      startDate = new Date(year, monthNum - 1, 1);
      endDate = new Date(year, monthNum, 0, 23, 59, 59);
    } else {
      const now = new Date();
      const year = now.getFullYear();
      const monthNum = now.getMonth() + 1;
      targetMonth = `${year}-${String(monthNum).padStart(2, '0')}`;
      startDate = new Date(year, monthNum - 1, 1);
      endDate = new Date(year, monthNum, 0, 23, 59, 59);
    }

    // Get attendance summary
    let summary = await AttendanceSummary.findOne({
      employeeId: employeeId,
      month: targetMonth
    });

    // Get all attendance records for the month
    const attendanceRecords = await Attendance.find({
      employeeId: employeeId,
      checkInTime: { $gte: startDate, $lte: endDate }
    }).sort({ checkInTime: 1 });

    // Static assigned working days
    const ASSIGNED_WORKING_DAYS = 26;
    const presentDays = summary?.presentDays || 0;

    // ========== EXTRA DAYS (present days - 26) ==========
    const extraDaysCount = presentDays > ASSIGNED_WORKING_DAYS ? presentDays - ASSIGNED_WORKING_DAYS : 0;
    
    let extraDaysList = [];
    if (extraDaysCount > 0) {
      // Sirf un attendance records ko lo jo present hain
      const presentOnlyRecords = attendanceRecords.filter(record => 
        record.checkInTime && 
        record.checkOutTime
      );
      
      // Sort by date descending and take first extraDaysCount records
      const sortedByDate = [...presentOnlyRecords].sort((a, b) => 
        new Date(b.checkInTime) - new Date(a.checkInTime)
      );
      
      const extraDayRecords = sortedByDate.slice(0, extraDaysCount);
      
      extraDaysList = extraDayRecords.map((record, index) => ({
        sr: index + 1,
        date: record.checkInTime,
        day: new Date(record.checkInTime).toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
        checkIn: record.checkInTime,
        checkOut: record.checkOutTime,
        totalHours: record.totalHours || record.workingHours || 0
      }));
    }

    // Response
    const response = {
      employeeId: employee.employeeId,
      employeeName: employee.name,
      month: targetMonth,
      assignedWorkingDays: ASSIGNED_WORKING_DAYS,
      presentDays: presentDays,
      extraDays: {
        count: extraDaysCount,
        list: extraDaysList
      }
    };

    res.status(200).json(response);

  } catch (error) {
    console.error("Error in getExtraDays:", error);
    res.status(500).json({
      error: error.message
    });
  }
};


// ============================================
// GET EXTRA DAYS FOR EMPLOYEE
// ============================================
exports.getMyExtraDays = async (req, res) => {
  try {
    const { employeeId } = req.params;
    const { month } = req.query;

    if (!employeeId) {
      return res.status(400).json({
        success: false,
        error: 'Employee ID is required'
      });
    }

    const employee = await Employee.findOne({ employeeId });
    if (!employee) {
      return res.status(404).json({
        success: false,
        error: 'Employee not found'
      });
    }

    let extraDays = employee.extraDays || [];

    // UPDATE STATUS FOR EACH EXTRA DAY
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    extraDays = extraDays.map(ed => {
      // If comp-off is approved, check expiry
      if (ed.isCompOffRequested && ed.compOffRequestId) {
        // Check if comp-off request is approved
        // You can also fetch from ExtraDayCompOff collection if needed
        
        // If usedBefore date is passed, mark as expired
        if (ed.usedBefore && new Date(ed.usedBefore) < today) {
          ed.status = 'expired';
        } else if (ed.status !== 'used') {
          ed.status = 'active';
        }
      } else {
        // If not requested yet, check if apply window is still open
        const applyBeforeDate = new Date(ed.date);
        applyBeforeDate.setMonth(applyBeforeDate.getMonth() - 1); // 1 month before extra day
        if (applyBeforeDate < today) {
          ed.status = 'expired';
        } else {
          ed.status = 'active';
        }
      }
      return ed;
    });

    // Save updated statuses back to employee
    employee.extraDays = extraDays;
    await employee.save();

    // Filter by month if provided
    if (month) {
      extraDays = extraDays.filter(ed => ed.month === month);
    }

    // Sort by date (newest first)
    extraDays.sort((a, b) => new Date(b.date) - new Date(a.date));

    // Calculate summary
    const totalExtraDays = extraDays.length;
    const totalExtraHours = extraDays.reduce((sum, ed) => sum + (ed.extraHours || 0), 0);
    const activeCount = extraDays.filter(ed => ed.status === 'active').length;
    const expiredCount = extraDays.filter(ed => ed.status === 'expired').length;
    const usedCount = extraDays.filter(ed => ed.status === 'used').length;

    // Format response same as dummy data
    const formattedExtraDays = extraDays.map((ed, index) => ({
      sr: index + 1,
      date: ed.date,
      day: ed.day || new Date(ed.date).toLocaleDateString('en-US', { 
        weekday: 'long', 
        day: 'numeric', 
        month: 'long', 
        year: 'numeric' 
      }),
      totalHours: ed.totalHours || 0,
      extraHours: ed.extraHours || 0,
      usedBefore: ed.usedBefore || (() => {
        const d = new Date(ed.date);
        d.setMonth(d.getMonth() - 1);
        return d;
      })(),
      status: ed.status || 'active',
      isCompOffRequested: ed.isCompOffRequested || false,
      compOffRequestId: ed.compOffRequestId || null
    }));

    // Group by month
    const monthWiseData = {};
    formattedExtraDays.forEach(ed => {
      const monthKey = new Date(ed.date).toISOString().slice(0, 7);
      if (!monthWiseData[monthKey]) {
        monthWiseData[monthKey] = {
          month: monthKey,
          count: 0,
          totalExtraHours: 0,
          days: []
        };
      }
      monthWiseData[monthKey].count++;
      monthWiseData[monthKey].totalExtraHours += (ed.extraHours || 0);
      monthWiseData[monthKey].days.push(ed);
    });

    // Count by status
    const statusCounts = {
      active: activeCount,
      expired: expiredCount,
      used: usedCount
    };

    res.status(200).json({
      success: true,
      employeeId: employee.employeeId,
      employeeName: employee.name,
      assignedWorkingDays: employee.assignedWorkingDays || 26,
      presentDays: employee.presentDays || 0, // Add this field or calculate
      extraDays: {
        count: formattedExtraDays.length,
        list: formattedExtraDays
      },
      monthWiseData: monthWiseData,
      statusCounts: statusCounts
    });

  } catch (error) {
    console.error('Error in getMyExtraDays:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Internal server error'
    });
  }
};




/* ────────── HELPERS ────────── */
const getAssignedShiftHours = (record) => record.assignedShiftHours || 9;

const calculateOTHours = (record) => {
  const totalHours = record.totalHours || record.hours || 0;
  if (totalHours === 0) return 0;
  const assignedShiftHours = getAssignedShiftHours(record);
  if (!assignedShiftHours) return 0;
  const ot = totalHours - assignedShiftHours;
  if (ot > 0.5) return Math.round(ot * 100) / 100;
  return 0;
};

const formatDecimalHours = (decimalHours) => {
  if (!decimalHours && decimalHours !== 0) return "0h 0m";
  const hours = Math.floor(decimalHours);
  const minutes = Math.round((decimalHours - hours) * 60);
  if (minutes === 60) return `${hours + 1}h 0m`;
  return `${hours}h ${minutes}m`;
};

/* ══════════════════════════════════════════════
   GET MY ATTENDANCE FOR APP
   GET /api/attendance/myattendanceforapp/:employeeId
   ══════════════════════════════════════════════ */
exports.getMyAttendanceForApp = async (req, res) => {
  try {
    const { employeeId } = req.params;
    const { status, fromDate, toDate } = req.query;

    if (!employeeId) {
      return res.status(400).json({
        success: false,
        message: "Employee ID required",
      });
    }

    // 1️⃣ Attendance records
    const records = await Attendance.find({ employeeId })
      .sort({ checkInTime: -1 })
      .lean();

    // 2️⃣ Employee
    const employee = await Employee.findOne({ employeeId }).lean();
    const employeeName = employee ? employee.name : null;

    // 3️⃣ Claimed OT records
    let claimFilter = { employeeId };
    if (status) claimFilter.status = status;
    if (fromDate || toDate) {
      claimFilter.date = {};
      if (fromDate) claimFilter.date.$gte = new Date(fromDate);
      if (toDate) claimFilter.date.$lte = new Date(toDate);
    }

    const claims = await ClaimedOT.find(claimFilter)
      .sort({ createdAt: -1 })
      .lean();

    // 4️⃣ Summary
    const summary = {
      totalClaims: claims.length,
      totalOTHours: claims.reduce((s, c) => s + (c.otHours || 0), 0),
      totalOTAmount: claims.reduce((s, c) => s + (c.otAmount || 0), 0),
      pending: claims.filter((c) => c.status === "pending").length,
      approved: claims.filter((c) => c.status === "approved").length,
      rejected: claims.filter((c) => c.status === "rejected").length,
    };

    /* 5️⃣ STATS for cards */
    const totalRecords = records.length;
    const onsiteDays = records.filter((r) => r.onsite === true).length;
    const checkedIn = records.filter((r) => r.status === "checked-in").length;
    const fullDays = records.filter(
      (r) => (r.totalHours || r.hours || 0) >= 8
    ).length;

    const totalOTHours = records.reduce(
      (sum, r) => sum + calculateOTHours(r),
      0
    );

    /* 6️⃣ RESPONSE */
    return res.status(200).json({
      success: true,
      message: "My attendance fetched successfully",
      employeeName,

      // Cards ke liye
      stats: {
        totalRecords,
        onsiteDays,
        checkedIn,
        fullDays,
        otHours: Math.round(totalOTHours * 100) / 100,
        otHoursFormatted: formatDecimalHours(totalOTHours),
        claimedOT: summary.totalClaims,
        // ❌ availableOTCount — HATA DIYA
        // ❌ totalOTAvailable — HATA DIYA
        // ❌ totalOTAvailableFormatted — HATA DIYA
      },

      // Raw records
      records,

      // Claimed OT detail
      claims,

      // Claimed OT summary
      summary,
    });
  } catch (err) {
    console.error("getMyAttendanceForApp Error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch attendance",
      error: err.message,
    });
  }
};
const attendanceListCache = new Map();
const ATT_LIST_CACHE_TTL = 30 * 1000; // 30 seconds

function getAttListCached(key) {
  const item = attendanceListCache.get(key);
  if (!item) return null;
  if (Date.now() - item.ts > ATT_LIST_CACHE_TTL) {
    attendanceListCache.delete(key);
    return null;
  }
  return item.data;
}

function setAttListCached(key, data) {
  // simple size cap — 200 entries max
  if (attendanceListCache.size > 200) {
    const firstKey = attendanceListCache.keys().next().value;
    attendanceListCache.delete(firstKey);
  }
  attendanceListCache.set(key, { ts: Date.now(), data });
}

// ═══════════════════════════════════════════════════════════════
//  Controller
// ═══════════════════════════════════════════════════════════════


exports.getAttendanceListPageData = async (req, res) => {
  const reqStart = process.hrtime.bigint();
  try {
    const {
      month,
      fromDate,
      toDate,
      page = 1,
      limit = 10,
      search,
      department,
      designation,
    } = req.query;

    const clientId = String(req.query.clientId || "").trim().toUpperCase();

    if (!clientId) {
      return res.status(400).json({
        success: false,
        message: "clientId is required",
      });
    }

    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 10));
    const skip = (pageNum - 1) * limitNum;

    // ── CACHE CHECK ──
    const cacheKey = `attList:${clientId}:${month || ''}:${fromDate || ''}:${toDate || ''}:${pageNum}:${limitNum}:${search || ''}:${department || ''}:${designation || ''}`;
    const cached = getAttListCached(cacheKey);
    if (cached) {
      const elapsed = Number(process.hrtime.bigint() - reqStart) / 1e6;
      res.set('X-Cache', 'HIT');
      res.set('X-Response-Time', `${elapsed.toFixed(2)}ms`);
      return res.json(cached);
    }

    // ── 1. Employees — sirf zaroori fields, inactive DB par hi filter ──
    const INACTIVE_IDS = ['EMP002', 'EMP003', 'EMP004', 'EMP008', 'EMP010', 'EMP018', 'EMP019'];

    const employees = await Employee.find({
      clientId,
      status: { $ne: 'inactive' },
      employeeId: { $nin: INACTIVE_IDS },
    })
      .select('employeeId name department departmentName designation role profilePicture status')
      .lean();

    // ── 2. empMap + dropdown sets — ek hi loop ──
    const empMap = Object.create(null);
    const depts = new Set();
    const designationsSet = new Set();

    for (let i = 0; i < employees.length; i++) {
      const emp = employees[i];
      const dept = emp.department || emp.departmentName || 'N/A';
      const desig = emp.designation || emp.role || 'N/A';

      empMap[emp.employeeId] = {
        employeeId: emp.employeeId,
        name: emp.name || 'Unknown',
        department: dept,
        designation: desig,
        profilePicture: emp.profilePicture || null,
        status: emp.status,
      };

      if (emp.department) depts.add(emp.department);
      if (desig !== 'N/A') designationsSet.add(desig);
    }

    const activeEmployees = employees;
    let allowedIds = activeEmployees.map((e) => e.employeeId);

    // ── 3. Filters — in-memory (empMap already hai, fast) ──
    if (search && search.trim()) {
      const term = search.trim().toLowerCase();
      allowedIds = allowedIds.filter((id) => {
        const e = empMap[id];
        return (
          String(id).toLowerCase().includes(term) ||
          (e?.name || '').toLowerCase().includes(term)
        );
      });
    }

    if (department) {
      allowedIds = allowedIds.filter(
        (id) => (empMap[id]?.department || '') === department
      );
    }

    if (designation) {
      allowedIds = allowedIds.filter(
        (id) => (empMap[id]?.designation || '') === designation
      );
    }

    const filter = {
      clientId,
      employeeId: { $in: allowedIds }
    };

    // ── 4. Date filter ──
    if (fromDate && toDate) {
      const from = new Date(fromDate); from.setHours(0, 0, 0, 0);
      const to = new Date(toDate); to.setHours(23, 59, 59, 999);
      filter.checkInTime = { $gte: from, $lte: to };
    } else if (fromDate) {
      const from = new Date(fromDate); from.setHours(0, 0, 0, 0);
      const to = new Date(fromDate); to.setHours(23, 59, 59, 999);
      filter.checkInTime = { $gte: from, $lte: to };
    } else if (month) {
      const [y, m] = month.split('-').map(Number);
      filter.checkInTime = {
        $gte: new Date(y, m - 1, 1),
        $lte: new Date(y, m, 0, 23, 59, 59, 999),
      };
    }

    // ── 5. Ek hi aggregation: page records + 3 counts (facet) ──
    const [agg] = await Attendance.aggregate([
      { $match: filter },
      {
        $facet: {
          pageRecords: [
            { $sort: { checkInTime: -1 } },
            { $skip: skip },
            { $limit: limitNum },
          ],
          totals: [
            {
              $group: {
                _id: null,
                totalRecords: { $sum: 1 },
                onsiteEntries: { $sum: { $cond: ['$onsite', 1, 0] } },
                activeCheckedIn: {
                  $sum: { $cond: [{ $eq: ['$status', 'checked-in'] }, 1, 0] },
                },
              },
            },
          ],
        },
      },
    ]);

    const pageRecords = agg?.pageRecords || [];
    const totals = agg?.totals?.[0] || {
      totalRecords: 0,
      onsiteEntries: 0,
      activeCheckedIn: 0,
    };
    const { totalRecords, onsiteEntries, activeCheckedIn } = totals;

    // ── 6. Enrich ONLY current page ──
    const enrichedRecords = new Array(pageRecords.length);
    for (let i = 0; i < pageRecords.length; i++) {
      const rec = pageRecords[i];
      const emp = empMap[rec.employeeId] || {
        name: 'Unknown',
        department: 'N/A',
        designation: 'N/A',
        profilePicture: null,
      };

      let totalBreakMinutes = rec.totalBreakMinutes || 0;
      if (!totalBreakMinutes && Array.isArray(rec.breaks)) {
        for (let j = 0; j < rec.breaks.length; j++) {
          totalBreakMinutes += rec.breaks[j].breakMinutes || 0;
        }
      }

      enrichedRecords[i] = {
        ...rec,
        employeeName: emp.name,
        employeeDepartment: emp.department,
        employeeDesignation: emp.designation,
        employeeProfilePicture: emp.profilePicture,
        totalBreakMinutes,
      };
    }

    // ── 7. Response build ──
    const response = {
      success: true,
      meta: {
        totalRecords,
        totalPages: Math.ceil(totalRecords / limitNum) || 1,
        currentPage: pageNum,
        limit: limitNum,
        totalEmployees: activeEmployees.length,
        departments: Array.from(depts).sort(),
        designations: Array.from(designationsSet).sort(),
      },
      stats: {
        totalRecords,
        onsiteEntries,
        activeCheckedIn,
      },
      employees: activeEmployees.map((emp) => ({
        employeeId: emp.employeeId,
        name: emp.name,
        department: emp.department || 'N/A',
        designation: emp.designation || emp.role || 'N/A',
        profilePicture: emp.profilePicture || null,
        status: emp.status,
      })),
      records: enrichedRecords,
    };

    // ── 8. Cache set + headers ──
    setAttListCached(cacheKey, response);

    const elapsed = Number(process.hrtime.bigint() - reqStart) / 1e6;
    res.set('X-Cache', 'MISS');
    res.set('X-Response-Time', `${elapsed.toFixed(2)}ms`);
    res.json(response);
  } catch (error) {
    console.error('❌ getAttendanceListPageData error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};




// ==================== GET LATE TODAY ====================
exports.getLateToday = async (req, res) => {
  try {
    console.log("\n========== GET LATE TODAY ==========");

    const { fromDate, toDate, month } = req.query;

    let startDate;
    let endDate;

    // Date filters
    if (month) {
      const [year, monthNum] = month.split("-");

      startDate = new Date(
        Number(year),
        Number(monthNum) - 1,
        1
      );

      endDate = new Date(
        Number(year),
        Number(monthNum),
        0,
        23,
        59,
        59,
        999
      );
    } else if (fromDate && toDate) {
      startDate = new Date(fromDate);
      startDate.setHours(0, 0, 0, 0);

      endDate = new Date(toDate);
      endDate.setHours(23, 59, 59, 999);
    } else if (fromDate) {
      startDate = new Date(fromDate);
      startDate.setHours(0, 0, 0, 0);

      endDate = new Date(fromDate);
      endDate.setHours(23, 59, 59, 999);
    } else {
      startDate = new Date();
      startDate.setHours(0, 0, 0, 0);

      endDate = new Date();
      endDate.setHours(23, 59, 59, 999);
    }

    console.log("[DATE FILTER]", { startDate, endDate });

    // Fetch active employees
    const employees = await Employee.find({
      status: { $ne: "inactive" }
    }).select(
      "employeeId name department departmentName designation role profilePicture status"
    );

    const activeEmployeeIds = new Set(
      employees.map(emp => String(emp.employeeId || emp._id))
    );

    // Fetch attendance
    const attendanceRecords = await Attendance.find({
      checkInTime: {
        $gte: startDate,
        $lte: endDate
      }
    }).select("employeeId checkInTime");

    // Fetch shift assignments and master shifts
    const shiftsData = await ShiftAssignment.find();
    const masterShifts = await MasterShift.find();

    // Convert time into minutes
    const timeToMinutes = (timeStr) => {
      if (!timeStr) return 0;

      const ampmMatch = timeStr.match(
        /(\d{1,2}):(\d{2})\s?(AM|PM)/i
      );

      if (ampmMatch) {
        let hours = parseInt(ampmMatch[1]);
        const minutes = parseInt(ampmMatch[2]);
        const ampm = ampmMatch[3].toUpperCase();

        if (ampm === "PM" && hours !== 12) hours += 12;
        if (ampm === "AM" && hours === 12) hours = 0;

        return hours * 60 + minutes;
      }

      const timeMatch = timeStr.match(/(\d{1,2}):(\d{2})/);

      if (timeMatch) {
        return (
          parseInt(timeMatch[1]) * 60 +
          parseInt(timeMatch[2])
        );
      }

      return 0;
    };

    // Get employee shift
    const getEmployeeShift = (employeeId) => {
      const shiftAssignment = shiftsData.find(s => {
        const assignedId =
          s.employeeAssignment?.employeeId || s.employeeId;

        const assignedValue =
          typeof assignedId === "object"
            ? assignedId?.employeeId || assignedId?._id
            : assignedId;

        return String(assignedValue) === String(employeeId);
      });

      if (!shiftAssignment) {
        return {
          start: "09:00",
          end: "18:00",
          grace: 5,
          isBrakeShift: false,
          shiftType: "DEFAULT"
        };
      }

      const shiftType =
        shiftAssignment.shiftType ||
        shiftAssignment.shift?.shiftType;

      if (!shiftType) {
        return {
          start: "09:00",
          end: "18:00",
          grace: 5,
          isBrakeShift: false
        };
      }

      const masterShift = masterShifts.find(
        shift => shift.shiftType === shiftType
      );

      if (!masterShift) {
        const shiftTimes = {
          A: { start: "10:00", end: "19:00" },
          B: { start: "14:00", end: "22:00" },
          C: { start: "18:00", end: "21:00" },
          D: { start: "09:00", end: "18:00" },
          E: { start: "10:00", end: "21:00" },
          F: { start: "14:00", end: "23:00" },
          G: { start: "09:00", end: "21:00" },
          H: { start: "09:00", end: "21:00" },
          I: { start: "07:00", end: "17:00" },
          BR: { start: "07:00", end: "21:30" }
        };

        return {
          ...(shiftTimes[shiftType] || {
            start: "09:00",
            end: "18:00"
          }),
          grace: 5,
          isBrakeShift: shiftType === "BR",
          shiftType
        };
      }

      if (
        masterShift.isBrakeShift &&
        masterShift.timeSlots &&
        masterShift.timeSlots.length >= 2
      ) {
        const firstSlot = masterShift.timeSlots[0];

        const startTime = firstSlot?.timeRange
          ? firstSlot.timeRange.split("-")[0].trim()
          : "07:00";

        return {
          start: startTime,
          end:
            masterShift.timeSlots[1]?.timeRange
              ?.split("-")[1]
              ?.trim() || "21:30",
          grace: masterShift.graceMinutes || 5,
          isBrakeShift: true,
          shiftType
        };
      }

      if (
        masterShift.timeSlots &&
        masterShift.timeSlots.length > 0
      ) {
        const timeSlot = masterShift.timeSlots[0];

        if (timeSlot.timeRange) {
          const [start, end] = timeSlot.timeRange
            .split("-")
            .map(s => s.trim());

          return {
            start: start || "09:00",
            end: end || "18:00",
            grace: masterShift.graceMinutes || 5,
            isBrakeShift: false,
            shiftType
          };
        }
      }

      return {
        start: "09:00",
        end: "18:00",
        grace: masterShift.graceMinutes || 5,
        isBrakeShift: false,
        shiftType
      };
    };

    // Calculate late minutes
    const calculateLateMinutes = (employeeId, checkInTime, shift) => {
      if (!checkInTime || !shift?.start) return 0;

      const shiftStartMinutes = timeToMinutes(shift.start);

      if (shiftStartMinutes === 0) return 0;

      const checkInDateTime = new Date(checkInTime);

      const shiftStartDateTime = new Date(checkInDateTime);

      const hours = Math.floor(shiftStartMinutes / 60);
      const minutes = shiftStartMinutes % 60;

      shiftStartDateTime.setHours(hours, minutes, 0, 0);

      const graceDateTime = new Date(shiftStartDateTime);

      graceDateTime.setMinutes(
        graceDateTime.getMinutes() + (shift.grace || 5)
      );

      if (checkInDateTime > graceDateTime) {
        return Math.floor(
          (checkInDateTime - graceDateTime) / (1000 * 60)
        );
      }

      return 0;
    };

    // Format shift time
    const formatTimeForDisplay = (timeStr) => {
      if (!timeStr) return "-";

      if (/[AP]M/i.test(timeStr)) {
        return timeStr;
      }

      const minutes = timeToMinutes(timeStr);

      const hours = Math.floor(minutes / 60);
      const mins = minutes % 60;

      const ampm = hours >= 12 ? "PM" : "AM";
      const hour12 = hours % 12 || 12;

      return `${hour12}:${mins.toString().padStart(2, "0")} ${ampm}`;
    };

    // Process late records
    const lateRecords = [];

    attendanceRecords.forEach(record => {
      if (!record.checkInTime) return;

      const employeeId =
        typeof record.employeeId === "object"
          ? record.employeeId?.employeeId || record.employeeId?._id
          : record.employeeId;

      if (!employeeId) return;

      const id = String(employeeId);

      if (!activeEmployeeIds.has(id)) return;

      const employee = employees.find(
        emp =>
          String(emp.employeeId) === id ||
          String(emp._id) === id
      );

      if (!employee) return;

      const shift = getEmployeeShift(id);

      const lateMinutes = calculateLateMinutes(
        id,
        record.checkInTime,
        shift
      );

      if (lateMinutes > 0 && lateMinutes < 480) {
        const checkInDate = new Date(record.checkInTime);

        lateRecords.push({
          _id: record._id,
          employeeId: id,
          employeeName: employee.name || "Unknown",
          department:
            employee.department ||
            employee.departmentName ||
            "N/A",
          designation:
            employee.designation ||
            employee.role ||
            "N/A",
          shiftStart: shift.start || "Not set",
          checkInTime: record.checkInTime,
          lateByMinutes: lateMinutes,
          shiftType: shift.shiftType || "Unknown",
          isBrakeShift: shift.isBrakeShift || false,
          expectedTime: formatTimeForDisplay(shift.start),
          actualTime: checkInDate.toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
          }),
          date: checkInDate.toLocaleDateString("en-IN", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
          }),
          checkInTimeFull: record.checkInTime,
          profilePicture: employee.profilePicture || null
        });
      }
    });

    // Sort latest first
    lateRecords.sort(
      (a, b) =>
        new Date(b.checkInTimeFull) -
        new Date(a.checkInTimeFull)
    );

    // Statistics
    const totalLate = lateRecords.length;

    const uniqueLateEmployees = new Set(
      lateRecords.map(record => record.employeeId)
    ).size;

    const activeEmployees = employees.length;

    const avgLateRate =
      activeEmployees > 0
        ? Number(
            ((uniqueLateEmployees / activeEmployees) * 100).toFixed(2)
          )
        : 0;

    console.log("[LATE RECORDS]", totalLate);
    console.log("[ACTIVE EMPLOYEES]", activeEmployees);

    return res.status(200).json({
      message: "Late attendance fetched successfully",

      stats: {
        totalLate,
        filteredLate: totalLate,
        activeEmployees,
        avgLateRate
      },

      records: lateRecords
    });

  } catch (error) {
    console.error("Get Late Today Error:", error);

    return res.status(500).json({
      message: "Failed to fetch late attendance",
      error: error.message
    });
  }
};