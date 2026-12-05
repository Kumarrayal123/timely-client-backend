// const express = require("express");
// const router = express.Router();

// const {
//   saveSummary,
//   getSummary,
//   calculateSummary
// } = require("../controller/attendanceSummary.controller");

// // router.post("/save", saveSummary);
// // router.get("/get", getSummary);
// router.get("/getattendancesummary", calculateSummary);


// // module.exports = router;

// // const express = require("express");
// // const router = express.Router();

// // const {
// //   saveSummary,
// //   getSummary,
// //   calculateSummary
// // } = require("../controller/attendanceSummary.controller");

// router.post("/save", saveSummary);
// router.get("/get", getSummary);

// // Main API (works for admin + employee filtered)
// //router.get("/getattendancesummary", getattendancesummary);

// // Optional: Separate employee-only API
// //router.get("/getattendancesummary/:employeeId", calculateSummary);

// module.exports = router;


const express = require("express");
const router = express.Router();

const {
  saveSummary,
  getSummary,
  calculateSummary,
  getAllAttendance,
  updateAttendance,
  getEmployeeDetails,
  fixSummaryData,
  getSalaries,
  checkMonthData,
  updateWeekOffConfig,
 getBulkPayrollData,
  getWeekOffConfig,
  getEditedAttendanceRecords,
  getSummaryPageData,
  updatePayrollStatus,
  bulkUpdateAttendance,
    getAttendanceBackups,
  restoreAttendanceBackup,
  deleteAttendanceBackup,
  getSingleEmployeePayrollData,
  downloadInvoicePDF,
  getPayrollDashboardStats
} = require("../controller/attendanceSummary.controller");

// 📊 Attendance Summary Routes
router.post("/save", saveSummary);
router.get("/get", getSummary);
router.post("/calculate", calculateSummary);
router.get("/edited-records", getEditedAttendanceRecords);

// 👥 Employee Details Routes
router.get("/employee-details", getEmployeeDetails);

// 📝 Attendance Records Routes
router.get("/allattendance", getAllAttendance);
router.put("/update", updateAttendance);

router.get("/getsalaries", getSalaries);
router.post("/fix-summary-data", fixSummaryData);

// // Optional: Separate employee-only API
router.get("/get/:employeeId", calculateSummary);
router.get("/getsalaries/:employeeId", calculateSummary);

router.get("/check-month-data", checkMonthData);
// ✅ YE LINE ADD KARO:
router.post('/updateWeekOffConfig', updateWeekOffConfig);

// 🚀 NEW: Bulk payroll data (single API for entire payroll page)
router.get("/bulk-payroll", getBulkPayrollData);


// ✅ Add this:
router.get('/page-data', getSummaryPageData);


// ✅ Payroll status update route
router.post("/updatePayroll", updatePayrollStatus);

router.post("/bulk-update-attendance", bulkUpdateAttendance);


router.get("/backups", getAttendanceBackups);
router.post("/restore-backup", restoreAttendanceBackup);
router.delete("/backups/:batchId", deleteAttendanceBackup);

router.get("/single-payroll", getSingleEmployeePayrollData);

router.get("/download-invoice/:employeeId", downloadInvoicePDF);
router.get("/dashboard-stats", getPayrollDashboardStats);


module.exports = router;
