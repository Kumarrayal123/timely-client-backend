// const express = require("express");
// const router = express.Router();
// const {
//   assignShift,
//   getAllShifts,
//   getShiftById,
//   updateShift,
//   deleteShift,
// } = require("../controller/shift.controller");

// // POST -> Assign new shift
// router.post("/assign", assignShift);

// // GET -> Get all shifts (admin)
// router.get("/all", getAllShifts);

// // ✅ GET -> Get shift by employeeId (for employee dashboard)
// router.get("/employee/:employeeId", async (req, res) => {
//   try {
//     const Shift = require("../models/Shift");
//     const shift = await Shift.findOne({ employeeId: req.params.employeeId });
//     if (!shift) {
//       return res.status(404).json({ message: "Shift not assigned yet" });
//     }
//     res.status(200).json(shift);
//   } catch (err) {
//     console.error(err);
//     res.status(500).json({ message: "Server error" });
//   }
// });

// // GET -> Get one shift by ID (admin)
// router.get("/:id", getShiftById);

// // PUT -> Update shift
// router.put("/:id", updateShift);

// // DELETE -> Delete shift
// router.delete("/:id", deleteShift);

// module.exports = router;


// routes/shift.routes.js
// const express = require("express");
// const router = express.Router();
// const shiftController = require("../controller/shift.controller");

// console.log("✅ Shift Routes Loaded");

// // ✅ Master Shifts
// router.post("/create", shiftController.createMasterShift);
// router.get("/master", shiftController.getMasterShifts);
// router.delete("/master/:id", shiftController.deleteMasterShift);

// // ✅ Employee Assignments
// router.get("/assignments", shiftController.getEmployeeAssignments);
// router.post("/assign", shiftController.assignShiftToEmployee);
// router.put("/assignments/:id", shiftController.updateAssignment);
// router.delete("/assignments/:id", shiftController.deleteAssignment);

// // ✅ Employee Dashboard
// router.get("/employee/:employeeId", shiftController.getShiftForEmployee);

// // ✅ Shift Type based
// router.get("/type/:shiftType/employees", shiftController.getEmployeesByShiftType);



// // GET - Get shift for specific employee (Employee Dashboard)
// router.get("/employee/:employeeId", async (req, res) => {
//   console.log("🟢 GET /employee/:employeeId called - ID:", req.params.employeeId);
//   try {
//     const controller = require("../controller/shift.controller");
//     return await controller.getShiftForEmployee(req, res);
//   } catch (error) {
//     console.error("GET /employee/:employeeId error:", error);
//     return res.status(500).json({ 
//       success: false, 
//       message: "Route error", 
//       error: error.message 
//     });
//   }
// });

// module.exports = router;

// routes/shift.routes.js
// const express = require('express');
// const router = express.Router();
// const shiftController = require('../controller/shift.controller');

// // Master Shifts
// router.post('/create', shiftController.createMasterShift);
// router.get('/master', shiftController.getMasterShifts);
// router.delete('/master/:id', shiftController.deleteMasterShift);

// // Employee Assignments
// router.post('/assign', shiftController.assignShiftToEmployee);
// router.get('/assignments', shiftController.getEmployeeAssignments);
// router.put('/assignments/:id', shiftController.updateAssignment);
// router.delete('/assignments/:id', shiftController.deleteAssignment);

// // Get by Shift Type
// router.get('/type/:shiftType/employees', shiftController.getEmployeesByShiftType);

// // New endpoint for employee count by shift
// router.get('/employee-count', shiftController.getEmployeeCountByShift);

// // Employee Dashboard
// router.get('/employee/:employeeId', shiftController.getShiftForEmployee);

// // Migration
// router.post('/migrate-legacy', shiftController.migrateLegacyData);

// // Default Shifts Creation
// router.post('/create-defaults', shiftController.createDefaultShifts);

// module.exports = router;


// const express = require('express');
// const router = express.Router();
// const shiftController = require('../controller/shift.controller');

// // Master Shifts
// router.post('/create', shiftController.createMasterShift);
// router.get('/master', shiftController.getMasterShifts);
// router.get('/details/:shiftType', shiftController.getShiftDetails); // ✅ NEW
// router.delete('/master/:id', shiftController.deleteMasterShift);

// // Employee Assignments
// router.post('/assign', shiftController.assignShiftToEmployee);
// router.get('/assignments', shiftController.getEmployeeAssignments);
// router.put('/assignments/:id', shiftController.updateAssignment);
// router.delete('/assignments/:id', shiftController.deleteAssignment);

// // Get by Shift Type
// router.get('/type/:shiftType/employees', shiftController.getEmployeesByShiftType);

// // New endpoint for employee count by shift
// router.get('/employee-count', shiftController.getEmployeeCountByShift);

// // Employee Dashboard
// router.get('/employee/:employeeId', shiftController.getShiftForEmployee);

// // Migration
// router.post('/migrate-legacy', shiftController.migrateLegacyData);

// // Default Shifts Creation
// router.post('/create-defaults', shiftController.createDefaultShifts);

// module.exports = router;


const express = require('express');
const router = express.Router();
const shiftController = require('../controller/shift.controller');
const workTypeController = require('../controller/workTypeController');

// Unified Workspace Data (fast cached payload for WeekOff / Shift / Roster)
router.get('/workspace-data', workTypeController.getUnifiedWorkspaceData);

// Master Shifts
router.post('/create', shiftController.createMasterShift);
router.get('/master', shiftController.getMasterShifts);
router.put('/master/:id', shiftController.updateMasterShift);
router.get('/details/:shiftType', shiftController.getShiftDetails);
router.delete('/master/:id', shiftController.deleteMasterShift);

// Employee Assignments
router.post('/assign', shiftController.assignShiftToEmployee);
router.get('/assignments', shiftController.getEmployeeAssignments);
router.put('/assignments/:id', shiftController.updateAssignment);
router.delete('/assignments/:id', shiftController.deleteAssignment);

// Get by Shift Type
router.get('/type/:shiftType/employees', shiftController.getEmployeesByShiftType);

// Employee count by shift
router.get('/employee-count', shiftController.getEmployeeCountByShift);

// Employee Dashboard
router.get('/employee/:employeeId', shiftController.getShiftForEmployee);

// Migration
router.post('/migrate-legacy', shiftController.migrateLegacyData);

// Default Shifts Creation
router.post('/create-defaults', shiftController.createDefaultShifts);

// Week Off
router.post('/week-off', shiftController.saveWeekOff);
router.get('/week-off', shiftController.getWeekOffRecords);
router.put('/week-off/:id', shiftController.updateWeekOff);
router.delete('/week-off/:id', shiftController.deleteWeekOff);


// ✅ Employee apna week-off dekhe (SPECIFIC — isko upar rakho)
router.get('/my-week-off', shiftController.getMyWeekOff);


// ✅ Employee week-off dates for a month
router.get('/employee-weekoff-dates', shiftController.getEmployeeWeekOffDates);

// ✅ Eligible comp-off days (WeekOff + Attendance based)
router.get('/eligible-comp-off-days', shiftController.getEligibleCompOffDays);

module.exports = router; 