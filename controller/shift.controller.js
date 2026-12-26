// const Shift = require("../models/Shift");
// const Employee = require("../models/Employee");
// const Notification = require("../models/Notification"); // ✅ Import Notification
// const { sendPushToUser } = require("./notification.controller"); // ✅ Import Push Helper

// console.log("✅ Shift Controller Loaded");

// // ✅ 1. CREATE MASTER SHIFT WITH SINGLE TIME SLOT
// exports.createMasterShift = async (req, res) => {
//   try {
//     console.log("📝 CREATE MASTER SHIFT REQUEST:", req.body);
    
//     const { shiftType, shiftName, timeSlots, isBrakeShift } = req.body;

//     if (!shiftType || !shiftName) {
//       return res.status(400).json({ 
//         success: false,
//         message: "Shift Type and Name are required" 
//       });
//     }

//     // Check if shift type already exists
//     const existingShift = await Shift.findOne({ 
//       shiftType: shiftType.toUpperCase(),
//       isMasterShift: true
//     });

//     if (existingShift) {
//       return res.status(400).json({ 
//         success: false,
//         message: `Shift ${shiftType} already exists.` 
//       });
//     }

//     // ✅ MODIFIED: Handle Brake Shift or Single Slot
//     let finalTimeSlots = [];
    
//     if (isBrakeShift) {
//       // ✅ SPECIAL HANDLING FOR BRAKE SHIFT
//       // Create multiple time slots for brake shift
//       finalTimeSlots = [
//         {
//           slotId: `${shiftType.toUpperCase()}1`,
//           timeRange: "07:00 - 13:00",
//           description: "First shift with break"
//         },
//         {
//           slotId: `${shiftType.toUpperCase()}2`,
//           timeRange: "17:00 - 21:30",
//           description: "Second shift after break"
//         }
//       ];
//     } else if (timeSlots && timeSlots.length > 0) {
//       // Take only the first time slot
//       const firstSlot = timeSlots[0];
//       if (firstSlot.timeRange && firstSlot.description) {
//         finalTimeSlots = [{
//           slotId: `${shiftType.toUpperCase()}1`,
//           timeRange: firstSlot.timeRange,
//           description: firstSlot.description
//         }];
//       }
//     } else {
//       // Default single time slot
//       finalTimeSlots = [{
//         slotId: `${shiftType.toUpperCase()}1`,
//         timeRange: "09:00 - 18:00",
//         description: `${shiftName} timing`
//       }];
//     }

//     const newShift = new Shift({
//       shiftType: shiftType.toUpperCase(),
//       shiftName,
//       timeSlots: finalTimeSlots,
//       isBrakeShift: isBrakeShift || false, // ✅ New field
//       isMasterShift: true,
//       isActive: true
//     });

//     await newShift.save();
    
//     console.log("✅ MASTER SHIFT CREATED (Single Slot):", newShift);
    
//     res.status(201).json({ 
//       success: true,
//       message: "Shift created successfully", 
//       data: newShift 
//     });
//   } catch (error) {
//     console.error("❌ CREATE SHIFT ERROR:", error);
//     res.status(500).json({ 
//       success: false,
//       message: "Server error",
//       error: error.message 
//     });
//   }
// };

// // ✅ 2. GET ALL MASTER SHIFTS
// exports.getMasterShifts = async (req, res) => {
//   try {
//     console.log("📝 GET MASTER SHIFTS REQUEST");
    
//     const masterShifts = await Shift.find({ 
//       isMasterShift: true,
//       isActive: true
//     }).sort({ shiftType: 1 });

//     console.log("✅ FOUND MASTER SHIFTS:", masterShifts.length);
    
//     res.status(200).json({ 
//       success: true,
//       data: masterShifts
//     });
//   } catch (error) {
//     console.error("❌ GET MASTER SHIFTS ERROR:", error);
//     res.status(500).json({ 
//       success: false,
//       message: "Server error"
//     });
//   }
// };

// // ✅ 3. GET ALL EMPLOYEE ASSIGNMENTS (Legacy + New data)
// exports.getEmployeeAssignments = async (req, res) => {
//   try {
//     console.log("📝 GET EMPLOYEE ASSIGNMENTS REQUEST");
    
//     // New assignments (with employeeAssignment field)
//     const newAssignments = await Shift.find({ 
//       isMasterShift: false,
//       isActive: true,
//       "employeeAssignment.employeeId": { $exists: true }
//     });
    
//     // Legacy assignments (old format)
//     const legacyAssignments = await Shift.find({ 
//       employeeId: { $exists: true, $ne: null },
//       isMasterShift: { $exists: false }
//     });
    
//     // Convert legacy to new format
//     const convertedLegacy = legacyAssignments.map(legacy => {
//       return {
//         ...legacy.toObject(),
//         isMasterShift: false,
//         employeeAssignment: {
//           employeeId: legacy.employeeId,
//           employeeName: legacy.employeeName,
//           selectedTimeRange: legacy.startTime && legacy.endTime ? `${legacy.startTime} - ${legacy.endTime}` : "Not specified",
//           selectedDescription: `Legacy shift ${legacy.shiftType}`,
//           startTime: legacy.startTime,
//           endTime: legacy.endTime,
//           assignedDate: legacy.createdAt
//         }
//       };
//     });
    
//     const allAssignments = [...newAssignments, ...convertedLegacy];

//     // ✅ Filter out inactive employees
//     const activeAssignments = await Promise.all(allAssignments.map(async (assignment) => {
//         const empId = assignment.employeeAssignment?.employeeId || assignment.employeeId;
//         if (!empId) return null;
//         const emp = await Employee.findOne({ employeeId: empId });
//         return emp && emp.status !== 'inactive' ? assignment : null;
//     }));
    
//     const validAssignments = activeAssignments.filter(a => a !== null);
    
//     console.log("✅ FOUND ASSIGNMENTS:", validAssignments.length);
    
//     res.status(200).json({ 
//       success: true,
//       data: validAssignments
//     });
//   } catch (error) {
//     console.error("❌ GET ASSIGNMENTS ERROR:", error);
//     res.status(500).json({ 
//       success: false,
//       message: "Server error"
//     });
//   }
// };

// // ✅ 4. ASSIGN SHIFT TO EMPLOYEE
// exports.assignShiftToEmployee = async (req, res) => {
//   try {
//     console.log("📝 ASSIGN SHIFT REQUEST:", req.body);
    
//     const { employeeId, employeeName, shiftType, selectedSlotId, selectedTimeRange, selectedDescription } = req.body;

//     if (!employeeId || !employeeName || !shiftType) {
//       return res.status(400).json({ 
//         success: false,
//         message: "Employee ID, Name and Shift Type are required" 
//       });
//     }

//     // Check if employee already has a shift (new format)
//     const existingNewAssignment = await Shift.findOne({ 
//       "employeeAssignment.employeeId": employeeId,
//       isActive: true 
//     });
    
//     // Check if employee already has a shift (legacy format)
//     const existingLegacyAssignment = await Shift.findOne({ 
//       employeeId: employeeId,
//       isMasterShift: { $exists: false }
//     });
    
//     if (existingNewAssignment || existingLegacyAssignment) {
//       return res.status(400).json({ 
//         success: false,
//         message: "This employee already has a shift assigned" 
//       });
//     }

//     // Get master shift for details
//     const masterShift = await Shift.findOne({ 
//       shiftType: shiftType.toUpperCase(),
//       isMasterShift: true
//     });

//     let timeRange = selectedTimeRange || "Not specified";
//     let description = selectedDescription || "No description";
    
//     // If master shift exists, use its time slot
//     if (masterShift && masterShift.timeSlots && masterShift.timeSlots.length > 0) {
//       if (masterShift.isBrakeShift && masterShift.timeSlots.length > 1) {
//         timeRange = `${masterShift.timeSlots[0].timeRange} - ${masterShift.timeSlots[1].timeRange}`;
//         description = "Brake shift with afternoon break";
//       } else {
//         // Regular shift - use the first time slot
//         const timeSlot = masterShift.timeSlots[0];
//         timeRange = timeSlot.timeRange;
//         description = timeSlot.description;
//       }
//     }

//     // Create new assignment document
//     const newAssignment = new Shift({
//       shiftType: shiftType.toUpperCase(),
//       shiftName: masterShift?.shiftName || shiftType,
//       timeSlots: masterShift?.timeSlots || [],
//       isBrakeShift: masterShift?.isBrakeShift || false, // ✅ Added isBrakeShift
//       employeeAssignment: {
//         employeeId: employeeId.trim(),
//         employeeName: employeeName.trim(),
//         selectedSlotId: selectedSlotId || null,
//         selectedTimeRange: timeRange,
//         selectedDescription: description,
//         assignedDate: new Date()
//       },
//       isMasterShift: false,
//       isActive: true
//     });

//     await newAssignment.save();
    
//     console.log("✅ SHIFT ASSIGNED:", newAssignment);

//     // 🔔 NOTIFY EMPLOYEE
//     await Notification.create({
//       userId: employeeId,
//       role: "employee",
//       title: "New Shift Assigned",
//       message: `You have been assigned to Shift ${shiftType} (${timeRange})`,
//       type: "attendance"
//     });
    
//     sendPushToUser(employeeId, {
//       title: "Shift Assigned",
//       body: `Admin assigned you Shift ${shiftType}`,
//       url: "/employee/dashboard"
//     });
    
//     res.status(201).json({ 
//       success: true,
//       message: "Shift assigned successfully", 
//       data: newAssignment 
//     });
//   } catch (error) {
//     console.error("❌ ASSIGN SHIFT ERROR:", error);
    
//     if (error.code === 11000) {
//       return res.status(400).json({ 
//         success: false,
//         message: "This employee already has a shift assigned" 
//       });
//     }
    
//     res.status(500).json({ 
//       success: false,
//       message: "Server error"
//     });
//   }
// };

// // ✅ 5. UPDATE ASSIGNMENT
// exports.updateAssignment = async (req, res) => {
//   try {
//     console.log("📝 UPDATE ASSIGNMENT REQUEST - ID:", req.params.id);
//     console.log("📝 UPDATE DATA:", req.body);
    
//     const { id } = req.params;
//     const { employeeName, shiftType, selectedSlotId, selectedTimeRange, selectedDescription } = req.body;

//     // Find the assignment
//     const assignment = await Shift.findById(id);
//     if (!assignment) {
//       return res.status(404).json({ 
//         success: false,
//         message: "Assignment not found" 
//       });
//     }

//     // Get master shift for details
//     const masterShift = await Shift.findOne({ 
//       shiftType: shiftType.toUpperCase(),
//       isMasterShift: true
//     });

//     // Update assignment
//     if (assignment.employeeAssignment) {
//       // New format
//       assignment.employeeAssignment.employeeName = employeeName || assignment.employeeAssignment.employeeName;
//       assignment.shiftType = shiftType.toUpperCase();
//       assignment.shiftName = masterShift?.shiftName || shiftType;
//       assignment.isBrakeShift = masterShift?.isBrakeShift || false; // ✅ Update isBrakeShift
      
//       // ✅ MODIFIED: For brake shift, combine both time slots
//       if (masterShift && masterShift.timeSlots && masterShift.timeSlots.length > 0) {
//         if (masterShift.isBrakeShift && masterShift.timeSlots.length > 1) {
//           assignment.employeeAssignment.selectedTimeRange = `${masterShift.timeSlots[0].timeRange} - ${masterShift.timeSlots[1].timeRange}`;
//           assignment.employeeAssignment.selectedDescription = "Brake shift with afternoon break";
//         } else {
//           // Regular shift - use first time slot
//           const timeSlot = masterShift.timeSlots[0];
//           assignment.employeeAssignment.selectedTimeRange = timeSlot.timeRange;
//           assignment.employeeAssignment.selectedDescription = timeSlot.description;
//         }
//       }
//     } else {
//       // Legacy format
//       assignment.employeeName = employeeName || assignment.employeeName;
//       assignment.shiftType = shiftType.toUpperCase();
//     }

//     await assignment.save();
    
//     console.log("✅ ASSIGNMENT UPDATED:", assignment);

//     // 🔔 NOTIFY EMPLOYEE
//     const empId = assignment.employeeAssignment?.employeeId || assignment.employeeId;
//     if (empId) {
//        await Notification.create({
//         userId: empId,
//         role: "employee",
//         title: "Shift Updated",
//         message: `Your shift has been changed to Shift ${shiftType}`,
//         type: "attendance"
//       });
      
//       sendPushToUser(empId, {
//         title: "Shift Updated",
//         body: `Admin updated your shift to ${shiftType}`,
//         url: "/employee/dashboard"
//       });
//     }
    
//     res.status(200).json({ 
//       success: true,
//       message: "Assignment updated successfully", 
//       data: assignment 
//     });
//   } catch (error) {
//     console.error("❌ UPDATE ASSIGNMENT ERROR:", error);
//     res.status(500).json({ 
//       success: false,
//       message: "Server error"
//     });
//   }
// };

// // ✅ 6. GET EMPLOYEES BY SHIFT TYPE (Legacy + New)
// exports.getEmployeesByShiftType = async (req, res) => {
//   try {
//     const { shiftType } = req.params;
    
//     console.log("📝 GET EMPLOYEES FOR SHIFT:", shiftType);
    
//     // New assignments
//     const newEmployees = await Shift.find({ 
//       shiftType: shiftType.toUpperCase(),
//       isMasterShift: false,
//       isActive: true
//     });
    
//     // Legacy assignments
//     const legacyEmployees = await Shift.find({ 
//       shiftType: shiftType.toUpperCase(),
//       employeeId: { $exists: true },
//       isMasterShift: { $exists: false }
//     });
    
//     const allEmployees = [...newEmployees, ...legacyEmployees];
    
//     // ✅ Filter out inactive employees
//     const activeEmployees = await Promise.all(allEmployees.map(async (assignment) => {
//         const empId = assignment.employeeAssignment?.employeeId || assignment.employeeId;
//         if (!empId) return null;
//         const emp = await Employee.findOne({ employeeId: empId });
//         return emp && emp.status !== 'inactive' ? assignment : null;
//     }));
    
//     const validEmployees = activeEmployees.filter(a => a !== null);
    
//     const masterShift = await Shift.findOne({ 
//       shiftType: shiftType.toUpperCase(),
//       isMasterShift: true
//     });

//     res.status(200).json({ 
//       success: true,
//       data: {
//         shiftType,
//         shiftName: masterShift?.shiftName || shiftType,
//         isBrakeShift: masterShift?.isBrakeShift || false, // ✅ Include isBrakeShift
//         employees: validEmployees,
//         totalEmployees: validEmployees.length
//       }
//     });
//   } catch (error) {
//     console.error("❌ GET EMPLOYEES ERROR:", error);
//     res.status(500).json({ 
//       success: false,
//       message: "Server error"
//     });
//   }
// };

// // ✅ NEW: GET EMPLOYEE COUNT BY SHIFT TYPE
// exports.getEmployeeCountByShift = async (req, res) => {
//   try {
//     console.log("📝 GET EMPLOYEE COUNT BY SHIFT REQUEST");
    
//     // Get all master shifts
//     const masterShifts = await Shift.find({ 
//       isMasterShift: true,
//       isActive: true
//     }).sort({ shiftType: 1 });
    
//     // Get employee counts for each shift type
//     const shiftCounts = await Promise.all(
//       masterShifts.map(async (shift) => {
//         // New format assignments
//         const newAssignmentShifts = await Shift.find({
//           shiftType: shift.shiftType,
//           isMasterShift: false,
//           isActive: true,
//           "employeeAssignment.employeeId": { $exists: true }
//         });
        
//         // Filter out inactive employees
//         const activeNewShifts = await Promise.all(newAssignmentShifts.map(async (s) => {
//            const emp = await Employee.findOne({ employeeId: s.employeeAssignment.employeeId });
//            return emp && emp.status !== 'inactive' ? s : null;
//         }));
//         const newCount = activeNewShifts.filter(s => s !== null).length;
        
//         // Legacy format assignments
//         const legacyAssignmentShifts = await Shift.find({
//           shiftType: shift.shiftType,
//           employeeId: { $exists: true },
//           isMasterShift: { $exists: false }
//         });

//         const activeLegacyShifts = await Promise.all(legacyAssignmentShifts.map(async (s) => {
//            const emp = await Employee.findOne({ employeeId: s.employeeId });
//            return emp && emp.status !== 'inactive' ? s : null;
//         }));
//         const legacyCount = activeLegacyShifts.filter(s => s !== null).length;
        
//         // Format time display for brake shift
//         let timeDisplay = "";
//         if (shift.isBrakeShift && shift.timeSlots.length > 1) {
//           timeDisplay = `${shift.timeSlots[0].timeRange} - ${shift.timeSlots[1].timeRange}`;
//         } else if (shift.timeSlots.length > 0) {
//           timeDisplay = shift.timeSlots[0].timeRange;
//         }
        
//         return {
//           shiftType: shift.shiftType,
//           shiftName: shift.shiftName,
//           isBrakeShift: shift.isBrakeShift || false, // ✅ Include isBrakeShift
//           totalEmployees: newCount + legacyCount,
//           timeSlot: timeDisplay || "Not specified"
//         };
//       })
//     );
    
//     // Also include legacy shifts that don't have master shift
//     const legacyShiftTypes = await Shift.distinct("shiftType", {
//       employeeId: { $exists: true },
//       isMasterShift: { $exists: false }
//     });
    
//     for (const shiftType of legacyShiftTypes) {
//       if (!shiftCounts.find(s => s.shiftType === shiftType)) {
//         const legacyCount = await Shift.countDocuments({
//           shiftType: shiftType,
//           employeeId: { $exists: true },
//           isMasterShift: { $exists: false }
//         });
        
//         shiftCounts.push({
//           shiftType: shiftType,
//           shiftName: `Shift ${shiftType} (Legacy)`,
//           isBrakeShift: false,
//           totalEmployees: legacyCount,
//           timeSlot: "Legacy timing"
//         });
//       }
//     }
    
//     res.status(200).json({ 
//       success: true,
//       data: shiftCounts.sort((a, b) => a.shiftType.localeCompare(b.shiftType))
//     });
//   } catch (error) {
//     console.error("❌ GET EMPLOYEE COUNT ERROR:", error);
//     res.status(500).json({ 
//       success: false,
//       message: "Server error"
//     });
//   }
// };

// // ✅ 7. MIGRATE LEGACY DATA (Optional)
// exports.migrateLegacyData = async (req, res) => {
//   try {
//     console.log("📝 MIGRATING LEGACY DATA");
    
//     const legacyData = await Shift.find({ 
//       employeeId: { $exists: true },
//       isMasterShift: { $exists: false }
//     });
    
//     let migratedCount = 0;
    
//     for (const legacy of legacyData) {
//       // Check if already migrated
//       const existing = await Shift.findOne({
//         "employeeAssignment.employeeId": legacy.employeeId
//       });
      
//       if (!existing) {
//         const masterShift = await Shift.findOne({
//           shiftType: legacy.shiftType,
//           isMasterShift: true
//         });
        
//         const migratedDoc = new Shift({
//           shiftType: legacy.shiftType,
//           shiftName: masterShift?.shiftName || legacy.shiftType,
//           timeSlots: masterShift?.timeSlots || [],
//           isBrakeShift: masterShift?.isBrakeShift || false, // ✅ Include isBrakeShift
//           employeeAssignment: {
//             employeeId: legacy.employeeId,
//             employeeName: legacy.employeeName,
//             selectedTimeRange: legacy.startTime && legacy.endTime ? `${legacy.startTime} - ${legacy.endTime}` : "Not specified",
//             selectedDescription: `Migrated from legacy system`,
//             startTime: legacy.startTime,
//             endTime: legacy.endTime,
//             assignedDate: legacy.createdAt
//           },
//           isMasterShift: false,
//           isActive: true,
//           createdAt: legacy.createdAt,
//           updatedAt: new Date()
//         });
        
//         await migratedDoc.save();
//         migratedCount++;
//       }
//     }
    
//     console.log(`✅ MIGRATED ${migratedCount} LEGACY RECORDS`);
    
//     res.status(200).json({ 
//       success: true,
//       message: `Migrated ${migratedCount} legacy records`,
//       migratedCount
//     });
//   } catch (error) {
//     console.error("❌ MIGRATION ERROR:", error);
//     res.status(500).json({ 
//       success: false,
//       message: "Migration failed"
//     });
//   }
// };

// // ✅ 8. DELETE MASTER SHIFT
// exports.deleteMasterShift = async (req, res) => {
//   try {
//     const { id } = req.params;

//     console.log("🗑️ DELETE MASTER SHIFT ID:", id);

//     const deletedShift = await Shift.findOneAndDelete({
//       _id: id,
//       isMasterShift: true
//     });

//     if (!deletedShift) {
//       return res.status(404).json({
//         success: false,
//         message: "Master shift not found"
//       });
//     }

//     res.status(200).json({
//       success: true,
//       message: "Master shift deleted successfully"
//     });
//   } catch (error) {
//     console.error("❌ DELETE MASTER SHIFT ERROR:", error);
//     res.status(500).json({
//       success: false,
//       message: "Server error"
//     });
//   }
// };

// // ✅ 9. DELETE ASSIGNMENT
// exports.deleteAssignment = async (req, res) => {
//   try {
//     const { id } = req.params;

//     console.log("🗑️ DELETE ASSIGNMENT ID:", id);

//     const deletedAssignment = await Shift.findOneAndDelete({
//       _id: id,
//       isMasterShift: false
//     });

//     if (!deletedAssignment) {
//       return res.status(404).json({
//         success: false,
//         message: "Assignment not found"
//       });
//     }

//     res.status(200).json({
//       success: true,
//       message: "Assignment deleted successfully"
//     });
//   } catch (error) {
//     console.error("❌ DELETE ASSIGNMENT ERROR:", error);
//     res.status(500).json({
//       success: false,
//       message: "Server error"
//     });
//   }
// };

// // ✅ 10. GET SHIFT FOR SPECIFIC EMPLOYEE (Employee Dashboard)
// exports.getShiftForEmployee = async (req, res) => {
//   try {
//     const { employeeId } = req.params;
    
//     console.log("📝 GET SHIFT FOR EMPLOYEE:", employeeId);
    
//     if (!employeeId) {
//       return res.status(400).json({ 
//         success: false,
//         message: "Employee ID is required" 
//       });
//     }

//     // Find employee shift in new format
//     let employeeShift = await Shift.findOne({ 
//       "employeeAssignment.employeeId": employeeId,
//       isActive: true,
//       isMasterShift: false
//     });

//     console.log("🔍 Found shift in new format:", employeeShift ? "Yes" : "No");

//     // If not found, check legacy format
//     if (!employeeShift) {
//       employeeShift = await Shift.findOne({ 
//         employeeId: employeeId,
//         isMasterShift: { $exists: false }
//       });
//       console.log("🔍 Found shift in legacy format:", employeeShift ? "Yes" : "No");
//     }

//     if (!employeeShift) {
//       return res.status(404).json({ 
//         success: false,
//         message: "No shift assigned to this employee",
//         data: null
//       });
//     }

//     // Prepare response based on format
//     let responseData = {
//       _id: employeeShift._id,
//       shiftType: employeeShift.shiftType,
//       shiftName: employeeShift.shiftName || `Shift ${employeeShift.shiftType}`,
//       isBrakeShift: employeeShift.isBrakeShift || false, // ✅ Include isBrakeShift
//       isAssigned: true
//     };

//     // New format (with employeeAssignment)
//     if (employeeShift.employeeAssignment) {
//       const timeRange = employeeShift.employeeAssignment.selectedTimeRange || "10:00 - 19:00";
//       const [startTime, endTime] = timeRange.split(" - ");
      
//       responseData.startTime = startTime ? startTime.trim() : "10:00";
//       responseData.endTime = endTime ? endTime.trim() : "19:00";
//       responseData.timeRange = timeRange;
//       responseData.description = employeeShift.employeeAssignment.selectedDescription || "Shift timing";
//       responseData.assignedDate = employeeShift.employeeAssignment.assignedDate;
//     } 
//     // Legacy format
//     else if (employeeShift.startTime && employeeShift.endTime) {
//       responseData.startTime = employeeShift.startTime;
//       responseData.endTime = employeeShift.endTime;
//       responseData.timeRange = `${employeeShift.startTime} - ${employeeShift.endTime}`;
//       responseData.description = "Legacy shift assignment";
//       responseData.assignedDate = employeeShift.createdAt;
//     }
//     // Default
//     else {
//       responseData.startTime = "10:00";
//       responseData.endTime = "19:00";
//       responseData.timeRange = "10:00 - 19:00";
//       responseData.description = "Shift timing";
//       responseData.assignedDate = employeeShift.createdAt;
//     }

//     console.log("✅ Sending response for employee:", employeeId);

//     res.status(200).json({ 
//       success: true,
//       data: responseData
//     });
    
//   } catch (error) {
//     console.error("❌ GET SHIFT FOR EMPLOYEE ERROR:", error);
//     res.status(500).json({ 
//       success: false,
//       message: "Server error",
//       error: error.message 
//     });
//   }
// };

// // ✅ 11. CREATE DEFAULT SHIFTS (A-D) + BRAKE SHIFT
// exports.createDefaultShifts = async (req, res) => {
//   try {
//     console.log("📝 CREATING DEFAULT SHIFTS A-D + BRAKE SHIFT");
    
//     const defaultShifts = [
//       {
//         shiftType: "A",
//         shiftName: "Morning Shift",
//         timeSlots: [{ slotId: "A1", timeRange: "06:00 - 14:00", description: "Morning 6 to 2" }],
//         isBrakeShift: false
//       },
//       {
//         shiftType: "B",
//         shiftName: "Evening Shift",
//         timeSlots: [{ slotId: "B1", timeRange: "14:00 - 22:00", description: "Evening 2 to 10" }],
//         isBrakeShift: false
//       },
//       {
//         shiftType: "C",
//         shiftName: "Night Shift",
//         timeSlots: [{ slotId: "C1", timeRange: "22:00 - 06:00", description: "Night 10 to 6" }],
//         isBrakeShift: false
//       },
//       {
//         shiftType: "D",
//         shiftName: "General Shift",
//         timeSlots: [{ slotId: "D1", timeRange: "09:00 - 18:00", description: "General 9 to 6" }],
//         isBrakeShift: false
//       },
//       {
//         shiftType: "BR", // ✅ BRAKE SHIFT
//         shiftName: "Brake Shift",
//         timeSlots: [
//           { slotId: "BR1", timeRange: "07:00 - 13:00", description: "First shift before break" },
//           { slotId: "BR2", timeRange: "17:00 - 21:30", description: "Second shift after break" }
//         ],
//         isBrakeShift: true
//       }
//     ];
    
//     let createdCount = 0;
    
//     for (const shiftData of defaultShifts) {
//       // Check if shift already exists
//       const existingShift = await Shift.findOne({ 
//         shiftType: shiftData.shiftType,
//         isMasterShift: true,
//         isBrakeShift: shiftData.isBrakeShift || false
//       });
      
//       if (!existingShift) {
//         const newShift = new Shift({
//           shiftType: shiftData.shiftType,
//           shiftName: shiftData.shiftName,
//           timeSlots: shiftData.timeSlots,
//           isBrakeShift: shiftData.isBrakeShift || false,
//           isMasterShift: true,
//           isActive: true
//         });
        
//         await newShift.save();
//         createdCount++;
//         console.log(`✅ Created ${shiftData.isBrakeShift ? 'brake ' : ''}shift: ${shiftData.shiftType}`);
//       }
//     }
    
//     res.status(200).json({ 
//       success: true,
//       message: `Created ${createdCount} default shifts`,
//       createdCount
//     });
//   } catch (error) {
//     console.error("❌ CREATE DEFAULT SHIFTS ERROR:", error);
//     res.status(500).json({ 
//       success: false,
//       message: "Server error"
//     });
//   }
// };

// // ✅ 12. GET SHIFT DETAILS WITH PROPER TIME DISPLAY
// exports.getShiftDetails = async (req, res) => {
//   try {
//     const { shiftType } = req.params;
    
//     const shift = await Shift.findOne({ 
//       shiftType: shiftType.toUpperCase(),
//       isMasterShift: true
//     });
    
//     if (!shift) {
//       return res.status(404).json({
//         success: false,
//         message: "Shift not found"
//       });
//     }
    
//     // Format time display for brake shift
//     let timeDisplay = "";
//     if (shift.isBrakeShift && shift.timeSlots.length > 1) {
//       timeDisplay = `${shift.timeSlots[0].timeRange} - ${shift.timeSlots[1].timeRange}`;
//     } else if (shift.timeSlots.length > 0) {
//       timeDisplay = shift.timeSlots[0].timeRange;
//     }
    
//     res.status(200).json({
//       success: true,
//       data: {
//         ...shift.toObject(),
//         timeDisplay: timeDisplay
//       }
//     });
//   } catch (error) {
//     console.error("❌ GET SHIFT DETAILS ERROR:", error);
//     res.status(500).json({ 
//       success: false,
//       message: "Server error"
//     });
//   }
// };


const Shift = require("../models/Shift");
const Employee = require("../models/Employee");
const Notification = require("../models/Notification");
const WeekOffDate = require("../models/WeekOffDate");
const WeekOff = require("../models/WeekOff");
const Attendance = require("../models/Attendance");
const Leave = require("../models/Leave");
const { sendPushToUser } = require("./notification.controller");
const { clearWorkspaceCache: rawClearWorkspaceCache } = require("./workTypeController");

const clearWorkspaceCache = () => {
  try { rawClearWorkspaceCache(); } catch (e) {}
  try {
    const summaryCtrl = require("./attendanceSummary.controller");
    if (typeof summaryCtrl.clearSummaryCache === "function") {
      summaryCtrl.clearSummaryCache();
    }
  } catch (e) {}
};

console.log("✅ Shift Controller Loaded");

const startOfDay = (date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
};

const parseEffectiveFrom = (input) => {
  if (!input) return null;

  if (typeof input === "string") {
    const trimmed = input.trim();

    if (/^\d{4}-\d{2}(-\d{2})?$/.test(trimmed)) {
      const [year, month, day = "01"] = trimmed.split("-");
      return startOfDay(new Date(Number(year), Number(month) - 1, Number(day)));
    }

    const dmy = trimmed.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
    if (dmy) {
      return startOfDay(new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])));
    }
  }

  const parsed = startOfDay(new Date(input));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const getMasterShiftDetails = async (shiftType) => {
  const masterShift = await Shift.findOne({
    shiftType: shiftType.toUpperCase(),
    isMasterShift: true
  });

  let timeRange = "Not specified";
  let description = "No description";

  if (masterShift?.timeSlots?.length) {
    if (masterShift.isBrakeShift && masterShift.timeSlots.length > 1) {
      timeRange = `${masterShift.timeSlots[0].timeRange} - ${masterShift.timeSlots[1].timeRange}`;
      description = "Brake shift with afternoon break";
    } else {
      timeRange = masterShift.timeSlots[0].timeRange;
      description = masterShift.timeSlots[0].description;
    }
  }

  return { masterShift, timeRange, description };
};

const toISTDateStr = (val) => {
  if (!val) return "";
  if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}/.test(val.trim())) {
    return val.trim().slice(0, 10);
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
};

const addDaysToDateStr = (dateStr, delta) => {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
};

const upsertRangeSchedule = (existingRanges = [], newRange) => {
  const nFrom = newRange.fromDate;
  const nTo = newRange.toDate;
  const result = [];

  for (const r of existingRanges) {
    if (!r?.fromDate || !r?.toDate) continue;
    if (r.toDate < nFrom || r.fromDate > nTo) {
      result.push(r);
      continue;
    }
    if (r.fromDate < nFrom) {
      result.push({
        ...(typeof r.toObject === "function" ? r.toObject() : r),
        toDate: addDaysToDateStr(nFrom, -1),
      });
    }
    if (r.toDate > nTo) {
      result.push({
        ...(typeof r.toObject === "function" ? r.toObject() : r),
        fromDate: addDaysToDateStr(nTo, 1),
      });
    }
  }

  result.push(newRange);
  return result.sort((a, b) => String(a.fromDate).localeCompare(String(b.fromDate)));
};

const seedExistingSchedulesIfNeeded = (assignment) => {
  const ea = assignment?.employeeAssignment;
  if (!ea) return;

  const prevMode = ea.assignmentMode || "standard";
  const prevMonthly = Array.isArray(ea.monthlySchedules) ? ea.monthlySchedules : [];
  const prevRanges = Array.isArray(ea.rangeSchedules) ? ea.rangeSchedules : [];

  if (prevMonthly.length === 0 && (prevMode === "weekly" || prevMode === "monthly")) {
    const fallbackMonth =
      toISTDateStr(ea.effectiveFrom || ea.assignedDate || assignment.createdAt || new Date()).slice(0, 7);
    const prevMonths = Array.isArray(ea.selectedMonths) && ea.selectedMonths.length > 0
      ? ea.selectedMonths
      : (fallbackMonth ? [fallbackMonth] : []);

    ea.monthlySchedules = prevMonths.map((m) => ({
      month: m,
      assignmentMode: prevMode,
      shiftType: assignment.shiftType,
      shiftName: assignment.shiftName,
      shiftCategory: assignment.shiftCategory || "Regular",
      selectedTimeRange: ea.selectedTimeRange || "Not specified",
      selectedDescription: ea.selectedDescription || "No description",
      isBrakeShift: Boolean(assignment.isBrakeShift),
      weekwiseShifts: prevMode === "weekly" && Array.isArray(ea.weekwiseShifts)
        ? ea.weekwiseShifts.map((w) => ({
            week: w.week,
            shiftType: w.shiftType,
            shiftName: w.shiftName,
            timeRange: w.timeRange,
          }))
        : [],
      updatedAt: new Date(),
    }));
  }

  if (prevRanges.length === 0 && prevMode === "standard" && ea.fromDate && ea.toDate) {
    const fStr = toISTDateStr(ea.fromDate);
    const tStr = toISTDateStr(ea.toDate);
    if (fStr && tStr && fStr <= tStr) {
      ea.rangeSchedules = [{
        fromDate: fStr,
        toDate: tStr,
        shiftType: assignment.shiftType,
        shiftName: assignment.shiftName,
        shiftCategory: assignment.shiftCategory || "Regular",
        selectedTimeRange: ea.selectedTimeRange || "Not specified",
        selectedDescription: ea.selectedDescription || "No description",
        isBrakeShift: Boolean(assignment.isBrakeShift),
        updatedAt: new Date(),
      }];
    }
  }
};

const applyShiftTypeToAssignment = (assignment, shiftType, masterShift, timeRange, description) => {
  assignment.shiftType = shiftType.toUpperCase();
  assignment.shiftName = masterShift?.shiftName || shiftType;
  assignment.shiftCategory = masterShift?.shiftCategory || "Regular";
  assignment.isBrakeShift = masterShift?.isBrakeShift || false;
  assignment.timeSlots = masterShift?.timeSlots || [];

  if (assignment.employeeAssignment) {
    assignment.employeeAssignment.selectedTimeRange = timeRange;
    assignment.employeeAssignment.selectedDescription = description;
  }
};

const applyScheduledChangeIfDue = async (assignment) => {
  const scheduled = assignment.employeeAssignment?.scheduledChange;
  if (!scheduled?.shiftType || !scheduled?.effectiveFrom) return false;

  const effectiveDate = startOfDay(scheduled.effectiveFrom);
  if (effectiveDate > startOfDay(new Date())) return false;

  const { masterShift, timeRange, description } = await getMasterShiftDetails(scheduled.shiftType);
  applyShiftTypeToAssignment(assignment, scheduled.shiftType, masterShift, timeRange, description);

  if (assignment.employeeAssignment) {
    assignment.employeeAssignment.effectiveFrom = effectiveDate;
    delete assignment.employeeAssignment.scheduledChange;
    assignment.markModified("employeeAssignment");
  }

  await assignment.save();
  return true;
};

// ✅ Helper to sync Employee Shift assignment in Shift collection
const syncEmployeeShift = async (employeeId, employeeName, shiftType) => {
  if (!employeeId || !shiftType) return null;
  const cleanEmpId = String(employeeId).trim();
  const cleanShiftType = String(shiftType).toUpperCase().trim();

  const { masterShift, timeRange, description } = await getMasterShiftDetails(cleanShiftType);

  let assignment = await Shift.findOne({ 
    "employeeAssignment.employeeId": { $regex: new RegExp(`^${cleanEmpId}$`, "i") },
    isActive: true,
    isMasterShift: false
  });

  if (!assignment) {
    assignment = await Shift.findOne({ 
      employeeId: { $regex: new RegExp(`^${cleanEmpId}$`, "i") },
      isMasterShift: { $exists: false }
    });
  }

  if (assignment) {
    applyShiftTypeToAssignment(assignment, cleanShiftType, masterShift, timeRange, description);
    assignment.isMasterShift = false;
    assignment.isActive = true;
    if (!assignment.employeeAssignment) {
      assignment.employeeAssignment = {};
    }
    assignment.employeeAssignment.employeeId = cleanEmpId;
    if (employeeName) assignment.employeeAssignment.employeeName = employeeName.trim();
    assignment.employeeAssignment.selectedTimeRange = timeRange;
    assignment.employeeAssignment.selectedDescription = description;
    assignment.employeeAssignment.assignedDate = assignment.employeeAssignment.assignedDate || new Date();
    assignment.employeeAssignment.effectiveFrom = new Date();
    delete assignment.employeeAssignment.scheduledChange;
    assignment.markModified("employeeAssignment");
    await assignment.save();
    return assignment;
  } else {
    const newAssignment = new Shift({
      shiftType: cleanShiftType,
      shiftName: masterShift?.shiftName || `Shift ${cleanShiftType}`,
      shiftCategory: masterShift?.shiftCategory || 'Regular',
      timeSlots: masterShift?.timeSlots || [],
      isBrakeShift: masterShift?.isBrakeShift || false,
      employeeAssignment: {
        employeeId: cleanEmpId,
        employeeName: (employeeName || cleanEmpId).trim(),
        selectedSlotId: null,
        selectedTimeRange: timeRange,
        selectedDescription: description,
        assignedDate: new Date(),
        effectiveFrom: new Date()
      },
      isMasterShift: false,
      isActive: true
    });
    await newAssignment.save();
    return newAssignment;
  }
};
exports.syncEmployeeShift = syncEmployeeShift;

// ============================================================================
// ✅ COMP-OFF HELPERS — inline
// ============================================================================
const WEEK_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_MAP = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };

const toDateKey = (value) => {
  if (!value) return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const formatDayLabel = (dateStr) => {
  const date = new Date(`${dateStr}T00:00:00`);
  return date.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
};

const resolveDayName = (dayName) => {
  if (!dayName) return "";
  if (dayName.length === 3) {
    return WEEK_DAYS.find((d) => d.startsWith(dayName)) || dayName;
  }
  return dayName;
};

const calculateDatesFromPattern = (record, targetMonth = null) => {
  if (!record) return [];

  const hasSpecificMonths = Array.isArray(record.selectedMonths) && record.selectedMonths.length > 0;

  if (targetMonth && hasSpecificMonths && !record.selectedMonths.includes(targetMonth)) {
    if (Array.isArray(record.specificDates)) {
      return record.specificDates.filter((d) => d.startsWith(targetMonth));
    }
    return [];
  }

  const calculatedDates = [];
  let monthsToProcess = [];

  if (targetMonth) {
    monthsToProcess = [targetMonth];
  } else if (hasSpecificMonths) {
    monthsToProcess = record.selectedMonths;
  } else {
    const now = new Date();
    monthsToProcess = [`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`];
  }

  if ((record.selectionMode === "weekly" || !record.selectionMode) && record.weekOffDays && record.weekOffDays.length > 0) {
    monthsToProcess.forEach((monthVal) => {
      if (hasSpecificMonths && !record.selectedMonths.includes(monthVal)) return;
      const [year, month] = monthVal.split("-").map(Number);
      const daysInMonth = new Date(year, month, 0).getDate();

      record.weekOffDays.forEach((dayName) => {
        const targetDay = DAY_MAP[resolveDayName(dayName)];
        if (targetDay === undefined) return;
        for (let day = 1; day <= daysInMonth; day++) {
          const date = new Date(year, month - 1, day);
          if (date.getDay() === targetDay) {
            calculatedDates.push(`${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
          }
        }
      });
    });
  }

  if (record.selectionMode === "weekwise" && record.weekwiseSelection && record.weekwiseSelection.length > 0) {
    monthsToProcess.forEach((monthVal) => {
      if (hasSpecificMonths && !record.selectedMonths.includes(monthVal)) return;
      const [year, month] = monthVal.split("-").map(Number);
      const daysInMonth = new Date(year, month, 0).getDate();

      record.weekwiseSelection.forEach(({ week, day }) => {
        const targetDay = DAY_MAP[resolveDayName(day)];
        if (targetDay === undefined) return;
        const firstDayOfMonth = new Date(year, month - 1, 1);
        const firstDayOffset = (targetDay - firstDayOfMonth.getDay() + 7) % 7;
        const targetDate = 1 + firstDayOffset + (week - 1) * 7;
        if (targetDate <= daysInMonth && targetDate > 0) {
          calculatedDates.push(`${year}-${String(month).padStart(2, "0")}-${String(targetDate).padStart(2, "0")}`);
        }
      });
    });
  }

  if (Array.isArray(record.specificDates) && record.specificDates.length > 0) {
    record.specificDates.forEach((dateStr) => {
      const dateMonth = dateStr.slice(0, 7);
      if (monthsToProcess.includes(dateMonth)) {
        calculatedDates.push(dateStr);
      }
    });
  }

  return Array.from(new Set(calculatedDates)).sort();
};

const getEmployeeWeekOffRecordFromCollection = (records, employeeId) => {
  if (!employeeId || !Array.isArray(records)) return null;
  const empId = String(employeeId);

  const specificRecord = records.find((rec) =>
    !rec.selectAllEmployees &&
    rec.selectedEmployees?.some((e) => String(e.employeeId) === empId || String(e._id) === empId)
  );
  if (specificRecord) return specificRecord;

  return records.find((rec) => rec.selectAllEmployees === true) || null;
};

const getWorkedWeekOffCombOffOptions = async (employeeId, month) => {
  const now = new Date();
  const targetMonth = month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [year, monthNum] = targetMonth.split("-").map(Number);
  const startDate = new Date(year, monthNum - 1, 1);
  const endDate = new Date(year, monthNum, 0, 23, 59, 59);

  const [weekOffRecords, attendanceRecords, shiftAssignment, usedLeaves] = await Promise.all([
    WeekOff.find().sort({ createdAt: -1 }),
    Attendance.find({
      employeeId,
      checkInTime: { $gte: startDate, $lte: endDate }
    }),
    Shift.findOne({
      $or: [
        { "employeeAssignment.employeeId": employeeId },
        { employeeId }
      ]
    }),
    Leave.find({
      employeeId,
      $or: [
        { isCombOff: true },
        { leaveType: { $regex: /comb|comp.?off/i } }
      ],
      status: { $nin: ["rejected"] }
    })
  ]);

  const weekOffRecord = getEmployeeWeekOffRecordFromCollection(weekOffRecords, employeeId);

  let weekOffDates = calculateDatesFromPattern(weekOffRecord, targetMonth);

  // ✅ FALLBACK: agar WeekOff record nahi hai, to Sundays poore month ke
  if (!weekOffDates || weekOffDates.length === 0) {
    const daysInMonth = new Date(year, monthNum, 0).getDate();
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, monthNum - 1, day);
      if (d.getDay() === 0) {
        weekOffDates.push(`${year}-${String(monthNum).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
      }
    }
  }

  const hasWorkAssignment = !!shiftAssignment;

  // ✅ Attendance group by date (multiple records per day possible)
  const workedMap = new Map();
  attendanceRecords.forEach((rec) => {
    const key = toDateKey(rec.checkInTime);
    if (!key) return;
    const existing = workedMap.get(key);
    const hours = rec.totalHours || rec.workingHours || 0;
    if (existing) {
      existing.totalHours = (existing.totalHours || 0) + hours;
      existing.records.push(rec);
    } else {
      workedMap.set(key, {
        date: key,
        totalHours: hours,
        records: [rec]
      });
    }
  });

  const usedWorkDates = new Set(
    usedLeaves
      .map((leave) => toDateKey(leave.combOffWorkDate || leave.startDate))
      .filter(Boolean)
  );

  const allWeekOffs = weekOffDates.map((dateStr) => {
    const att = workedMap.get(dateStr);
    const worked = Boolean(att && att.totalHours > 0);
    return {
      date: dateStr,
      day: formatDayLabel(dateStr),
      isWeekOff: true,
      hasWorkAssignment,
      worked,
      eligible: worked,
      used: usedWorkDates.has(dateStr),
      totalHours: att?.totalHours || 0,
      extraHours: 0,
      status: usedWorkDates.has(dateStr) ? "used" : worked ? "active" : "not-worked",
      source: "weekOffWork"
    };
  });

  const options = allWeekOffs.filter((item) => item.eligible && !item.used);

  return {
    employeeId,
    month: targetMonth,
    weekOffDates,
    hasWorkAssignment,
    hasWeekOffPolicy: Boolean(weekOffRecord),
    options,
    allWeekOffs,
    workedCount: allWeekOffs.filter((item) => item.worked).length
  };
};

// CREATE MASTER SHIFT WITH CLIENT ID
exports.createMasterShift = async (req, res) => {
  try {
    console.log("📝 CREATE MASTER SHIFT REQUEST:", req.body);

    const rawClientId =
      req.params.clientId ||
      req.query.clientId ||
      req.body?.clientId ||
      "";

    const clientId = String(rawClientId).trim().toUpperCase();

    const { shiftType, shiftName, shiftCategory, timeSlots, isBrakeShift } = req.body;

    if (!clientId) {
      return res.status(400).json({
        success: false,
        message: "clientId is required",
      });
    }

    if (!shiftType || !shiftName) {
      return res.status(400).json({
        success: false,
        message: "Shift Type and Name are required",
      });
    }

    const existingShift = await Shift.findOne({
      clientId,
      shiftType: shiftType.toUpperCase(),
      isMasterShift: true,
    });

    if (existingShift) {
      return res.status(400).json({
        success: false,
        message: `Shift ${shiftType} already exists.`,
      });
    }

    const formatAmPm = (time24) => {
      if (!time24) return "";

      let [hours, minutes] = time24.split(":").map(Number);

      const ampm = hours >= 12 ? "PM" : "AM";

      hours = hours % 12 || 12;

      return `${hours.toString().padStart(2, "0")}:${minutes
        .toString()
        .padStart(2, "0")} ${ampm}`;
    };

    let finalTimeSlots = [];

    if (isBrakeShift) {
      finalTimeSlots = timeSlots.map((slot, idx) => ({
        slotId: `${shiftType.toUpperCase()}${idx + 1}`,
        startTime: slot.startTime,
        endTime: slot.endTime,
        timeRange: `${formatAmPm(slot.startTime)} - ${formatAmPm(slot.endTime)}`,
        description:
          slot.description ||
          (idx === 0 ? "Morning Slot" : "Evening Slot"),
      }));
    } else if (timeSlots && timeSlots.length > 0) {
      const firstSlot = timeSlots[0];

      finalTimeSlots = [
        {
          slotId: `${shiftType.toUpperCase()}1`,
          startTime: firstSlot.startTime,
          endTime: firstSlot.endTime,
          timeRange: `${formatAmPm(firstSlot.startTime)} - ${formatAmPm(firstSlot.endTime)}`,
          description: firstSlot.description,
        },
      ];
    } else {
      finalTimeSlots = [
        {
          slotId: `${shiftType.toUpperCase()}1`,
          startTime: "09:00",
          endTime: "18:00",
          timeRange: "09:00 AM - 06:00 PM",
          description: `${shiftName} timing`,
        },
      ];
    }

    const newShift = new Shift({
      clientId,
      shiftType: shiftType.toUpperCase(),
      shiftName,
      shiftCategory: shiftCategory || "Regular",
      timeSlots: finalTimeSlots,
      isBrakeShift: isBrakeShift || false,
      isMasterShift: true,
      isActive: true,
    });

    await newShift.save();

    clearWorkspaceCache();

    console.log("✅ MASTER SHIFT CREATED:", newShift);

    return res.status(201).json({
      success: true,
      message: "Shift created successfully",
      data: newShift,
    });
  } catch (error) {
    console.error("❌ CREATE SHIFT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

// GET ALL MASTER SHIFTS
exports.getMasterShifts = async (req, res) => {
  try {
    const rawClientId =
      req.params.clientId ||
      req.query.clientId ||
      req.body?.clientId ||
      "";

    const clientId = String(rawClientId).trim().toUpperCase();

    if (!clientId) {
      return res.status(400).json({
        success: false,
        message: "clientId is required",
      });
    }

    console.log("📥 GET MASTER SHIFTS:", clientId);

    const masterShifts = await Shift.find({
      clientId,
      isMasterShift: true,
      isActive: true,
    }).sort({ shiftType: 1 });

    return res.status(200).json({
      success: true,
      clientId,
      count: masterShifts.length,
      data: masterShifts,
    });

  } catch (error) {
    console.error("❌ GET MASTER SHIFTS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

// ✅ 3. UPDATE MASTER SHIFT (EDIT SHIFT)
exports.updateMasterShift = async (req, res) => {
  try {
    const { id } = req.params;
    const { shiftType, shiftName, shiftCategory, timeSlots, isBrakeShift } = req.body;

    const existingShift = await Shift.findOne({
      _id: id,
      isMasterShift: true
    });

    if (!existingShift) {
      return res.status(404).json({
        success: false,
        message: "Master shift not found"
      });
    }

    const duplicateShift = await Shift.findOne({
      shiftType: shiftType.toUpperCase(),
      isMasterShift: true,
      _id: { $ne: id }
    });

    if (duplicateShift) {
      return res.status(400).json({
        success: false,
        message: `Shift ${shiftType} already exists. Please use a different letter.`
      });
    }

    const formatAmPm = (time24) => {
      if (!time24) return '';
      let [hours, minutes] = time24.split(':').map(Number);
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')} ${ampm}`;
    };

    const formattedTimeSlots = timeSlots.map((slot, idx) => ({
      slotId: slot.slotId || `${shiftType.toUpperCase()}${idx + 1}`,
      startTime: slot.startTime,
      endTime: slot.endTime,
      timeRange: `${formatAmPm(slot.startTime)} - ${formatAmPm(slot.endTime)}`,
      description: slot.description
    }));

    const updatedShift = await Shift.findByIdAndUpdate(
      id,
      {
        shiftType: shiftType.toUpperCase(),
        shiftName,
        shiftCategory: shiftCategory || 'Regular',
        timeSlots: formattedTimeSlots,
        isBrakeShift: isBrakeShift || false,
        updatedAt: new Date()
      },
      { new: true, runValidators: true }
    );

    const updateResult = await Shift.updateMany(
      {
        shiftType: existingShift.shiftType,
        isMasterShift: false,
        isActive: true
      },
      {
        $set: {
          shiftType: shiftType.toUpperCase(),
          shiftName: shiftName,
          shiftCategory: shiftCategory || 'Regular',
          isBrakeShift: isBrakeShift || false,
          timeSlots: formattedTimeSlots,
          "employeeAssignment.selectedTimeRange": isBrakeShift && formattedTimeSlots.length > 1 
            ? `${formattedTimeSlots[0].timeRange} - ${formattedTimeSlots[1].timeRange}`
            : formattedTimeSlots[0]?.timeRange || "Not specified",
          "employeeAssignment.selectedDescription": isBrakeShift 
            ? "Brake shift with afternoon break"
            : formattedTimeSlots[0]?.description || "Shift timing"
        }
      }
    );

    await Shift.updateMany(
      {
        shiftType: existingShift.shiftType,
        employeeId: { $exists: true },
        isMasterShift: { $exists: false }
      },
      {
        $set: {
          shiftType: shiftType.toUpperCase(),
          shiftName: shiftName
        }
      }
    );

    const affectedEmployees = await Shift.find({
      shiftType: shiftType.toUpperCase(),
      isMasterShift: false,
      "employeeAssignment.employeeId": { $exists: true }
    }).select('employeeAssignment.employeeId employeeAssignment.employeeName');

    for (const emp of affectedEmployees) {
      const empId = emp.employeeAssignment?.employeeId;
      if (empId) {
        await Notification.create({
          userId: empId,
          role: "employee",
          title: "Shift Updated",
          message: `Your shift has been updated to ${shiftName} (${shiftType})`,
          type: "attendance"
        });
        
        sendPushToUser(empId, {
          title: "Shift Schedule Changed",
          body: `Your shift has been updated to ${shiftName}`,
          url: "/employee/dashboard"
        });
      }
    }

    clearWorkspaceCache();

    res.status(200).json({
      success: true,
      message: "Shift updated successfully",
      data: updatedShift,
      updatedAssignments: updateResult.modifiedCount
    });
  } catch (error) {
    console.error("❌ UPDATE MASTER SHIFT ERROR:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message
    });
  }
};

// GET ALL EMPLOYEE ASSIGNMENTS
exports.getEmployeeAssignments = async (req, res) => {
  try {
    const rawClientId =
      req.params.clientId ||
      req.query.clientId ||
      req.body?.clientId ||
      "";

    const clientId = String(rawClientId).trim().toUpperCase();

    if (!clientId) {
      return res.status(400).json({
        success: false,
        message: "clientId is required",
      });
    }

    console.log("📥 GET EMPLOYEE ASSIGNMENTS:", clientId);

    // 1. Fetch New Assignments
    const newAssignments = await Shift.find({
      clientId,
      isMasterShift: false,
      isActive: true,
      "employeeAssignment.employeeId": { $exists: true },
    });

    for (const assignment of newAssignments) {
      await applyScheduledChangeIfDue(assignment);
    }

    // 2. Fetch Refreshed Assignments
    const refreshedAssignments = await Shift.find({
      clientId,
      isMasterShift: false,
      isActive: true,
      "employeeAssignment.employeeId": { $exists: true },
    });

    // 3. Fetch Legacy Assignments
    const legacyAssignments = await Shift.find({
      clientId,
      employeeId: { $exists: true, $ne: null },
      isMasterShift: { $exists: false },
    });

    const convertedLegacy = legacyAssignments.map((legacy) => {
      return {
        ...legacy.toObject(),
        isMasterShift: false,
        employeeAssignment: {
          employeeId: legacy.employeeId,
          employeeName: legacy.employeeName,
          selectedTimeRange:
            legacy.startTime && legacy.endTime
              ? `${legacy.startTime} - ${legacy.endTime}`
              : "Not specified",
          selectedDescription: `Legacy shift ${legacy.shiftType}`,
          startTime: legacy.startTime,
          endTime: legacy.endTime,
          assignedDate: legacy.createdAt,
        },
      };
    });

    const allAssignments = [
      ...refreshedAssignments,
      ...convertedLegacy,
    ];

    // 4. Filter Active Employees (Same Client)
    const activeAssignments = await Promise.all(
      allAssignments.map(async (assignment) => {
        const empId =
          assignment.employeeAssignment?.employeeId ||
          assignment.employeeId;

        if (!empId) return null;

        const emp = await Employee.findOne({
          clientId,
          employeeId: empId,
        });

        return emp && emp.status !== "inactive" ? assignment : null;
      })
    );

    const validAssignments = activeAssignments.filter(
      (a) => a !== null
    );

    // 5. Calculate Stats (Same Client)

    const totalEmployees = await Employee.countDocuments({
      clientId,
      status: { $ne: "inactive" },
    });

    const activeShifts = await Shift.countDocuments({
      clientId,
      isMasterShift: true,
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const onShiftToday = await Shift.countDocuments({
      clientId,
      isActive: true,
      isMasterShift: false,
      "employeeAssignment.effectiveFrom": { $lt: tomorrow },
    });

    const stats = {
      totalEmployees,
      activeShifts,
      assignedShifts: validAssignments.length,
      onShiftToday,
    };

    // 6. Send Response
    return res.status(200).json({
      success: true,
      clientId,
      data: validAssignments,
      stats,
    });
  } catch (error) {
    console.error("❌ GET ASSIGNMENTS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};
// ✅ 5. ASSIGN OR UPDATE SHIFT FOR EMPLOYEE
exports.assignShiftToEmployee = async (req, res) => {
  try {
    const {
      employeeId,
      employeeName,
      shiftType,
      selectedSlotId,
      selectedTimeRange,
      selectedDescription,
      startTime,
      endTime,
      assignmentMode,
      fromDate,
      toDate,
      selectedMonths,
      targetMonth,
      weekwiseShifts
    } = req.body;

    const cleanMode = ['standard', 'weekly', 'monthly'].includes(assignmentMode) ? assignmentMode : 'standard';
    const rawWeekwise = Array.isArray(weekwiseShifts)
      ? weekwiseShifts.filter((w) => w && Number(w.week) >= 1 && Number(w.week) <= 5 && w.shiftType)
      : [];

    const primaryShiftInput = shiftType || (rawWeekwise[0]?.shiftType || '');

    if (!employeeId || !employeeName || !primaryShiftInput) {
      return res.status(400).json({ 
        success: false, 
        message: "Employee ID, Name and Shift Type are required" 
      });
    }

    const cleanEmpId = String(employeeId).trim();
    const cleanShiftType = String(primaryShiftInput).toUpperCase().trim();

    // Enrich weekwiseShifts with shiftName & timeRange
    const enrichedWeekwise = [];
    for (const item of rawWeekwise) {
      const wType = String(item.shiftType).toUpperCase().trim();
      const details = await getMasterShiftDetails(wType);
      enrichedWeekwise.push({
        week: Number(item.week),
        shiftType: wType,
        shiftName: details.masterShift?.shiftName || `Shift ${wType}`,
        timeRange: details.timeRange || 'Not specified'
      });
    }

    const cleanSelectedMonths = Array.isArray(selectedMonths)
      ? selectedMonths.map((m) => String(m).trim()).filter(Boolean)
      : [];
    const parsedFromDate = fromDate ? new Date(fromDate) : null;
    const parsedToDate = toDate ? new Date(toDate) : null;
    const fromDateStr = parsedFromDate && !isNaN(parsedFromDate.getTime()) ? toISTDateStr(fromDate) : "";
    const toDateStr = parsedToDate && !isNaN(parsedToDate.getTime()) ? toISTDateStr(toDate) : "";

    const existingNewAssignment = await Shift.findOne({ 
      "employeeAssignment.employeeId": { $regex: new RegExp(`^${cleanEmpId}$`, "i") },
      isActive: true,
      isMasterShift: false
    });
    
    const existingLegacyAssignment = await Shift.findOne({ 
      employeeId: { $regex: new RegExp(`^${cleanEmpId}$`, "i") },
      isMasterShift: { $exists: false }
    });

    const { masterShift, timeRange: computedTimeRange, description: computedDesc } = await getMasterShiftDetails(cleanShiftType);
    let timeRange = selectedTimeRange;
    if (!timeRange && startTime && endTime) {
      timeRange = `${startTime} - ${endTime}`;
    }
    if (!timeRange) {
      timeRange = computedTimeRange;
    }
    const description = selectedDescription || computedDesc;

    const currentISTDate = toISTDateStr(new Date());
    const currentISTMonth = currentISTDate.slice(0, 7);
    const fallbackTargetMonth = (targetMonth && /^\d{4}-\d{2}$/.test(String(targetMonth).trim()))
      ? String(targetMonth).trim()
      : (fromDateStr ? fromDateStr.slice(0, 7) : currentISTMonth);
    const monthsToUpsert = cleanSelectedMonths.length > 0 ? cleanSelectedMonths : [fallbackTargetMonth];

    let assignment = existingNewAssignment || existingLegacyAssignment;
    let isUpdate = false;
    let syncedShiftTypeForEmployee = cleanShiftType;

    if (assignment) {
      isUpdate = true;
      assignment.isMasterShift = false;
      assignment.isActive = true;

      if (!assignment.employeeAssignment) {
        assignment.employeeAssignment = {};
      }
      seedExistingSchedulesIfNeeded(assignment);

      const ea = assignment.employeeAssignment;
      ea.employeeId = cleanEmpId;
      ea.employeeName = employeeName.trim();
      ea.selectedSlotId = selectedSlotId || null;
      ea.assignedDate = ea.assignedDate || new Date();
      ea.effectiveFrom = new Date();
      delete ea.scheduledChange;

      let monthlySchedules = Array.isArray(ea.monthlySchedules)
        ? ea.monthlySchedules.map((m) => (typeof m.toObject === "function" ? m.toObject() : { ...m }))
        : [];
      let rangeSchedules = Array.isArray(ea.rangeSchedules)
        ? ea.rangeSchedules.map((r) => (typeof r.toObject === "function" ? r.toObject() : { ...r }))
        : [];

      if (cleanMode === "weekly" || cleanMode === "monthly") {
        monthsToUpsert.forEach((mStr) => {
          const idx = monthlySchedules.findIndex((item) => item.month === mStr);
          const nextEntry = {
            month: mStr,
            assignmentMode: cleanMode,
            shiftType: cleanShiftType,
            shiftName: masterShift?.shiftName || `Shift ${cleanShiftType}`,
            shiftCategory: masterShift?.shiftCategory || "Regular",
            selectedTimeRange: timeRange,
            selectedDescription: description,
            isBrakeShift: Boolean(masterShift?.isBrakeShift),
            weekwiseShifts: cleanMode === "weekly" ? enrichedWeekwise : [],
            updatedAt: new Date()
          };
          if (idx >= 0) {
            monthlySchedules[idx] = nextEntry;
          } else {
            monthlySchedules.push(nextEntry);
          }
        });
        monthlySchedules.sort((a, b) => String(a.month).localeCompare(String(b.month)));
        ea.monthlySchedules = monthlySchedules;

        const allMonths = Array.from(new Set(monthlySchedules.map((m) => m.month))).sort();
        const activeSchedule =
          monthlySchedules.find((m) => m.month === currentISTMonth) ||
          monthlySchedules.find((m) => monthsToUpsert.includes(m.month)) ||
          monthlySchedules[monthlySchedules.length - 1];

        const activeMaster = activeSchedule?.shiftType
          ? (await getMasterShiftDetails(activeSchedule.shiftType)).masterShift
          : masterShift;

        applyShiftTypeToAssignment(
          assignment,
          activeSchedule?.shiftType || cleanShiftType,
          activeMaster,
          activeSchedule?.selectedTimeRange || timeRange,
          activeSchedule?.selectedDescription || description
        );
        ea.assignmentMode = activeSchedule?.assignmentMode || cleanMode;
        ea.selectedMonths = allMonths;
        ea.weekwiseShifts = activeSchedule?.weekwiseShifts || [];
        ea.fromDate = null;
        ea.toDate = null;
        syncedShiftTypeForEmployee = activeSchedule?.shiftType || cleanShiftType;
      } else if (fromDateStr && toDateStr && fromDateStr <= toDateStr) {
        rangeSchedules = upsertRangeSchedule(rangeSchedules, {
          fromDate: fromDateStr,
          toDate: toDateStr,
          shiftType: cleanShiftType,
          shiftName: masterShift?.shiftName || `Shift ${cleanShiftType}`,
          shiftCategory: masterShift?.shiftCategory || "Regular",
          selectedTimeRange: timeRange,
          selectedDescription: description,
          isBrakeShift: Boolean(masterShift?.isBrakeShift),
          updatedAt: new Date()
        });
        ea.rangeSchedules = rangeSchedules;

        const todayRange = rangeSchedules.find((r) => r.fromDate <= currentISTDate && r.toDate >= currentISTDate);
        const activeRange = todayRange || rangeSchedules[rangeSchedules.length - 1];
        const activeMaster = activeRange?.shiftType
          ? (await getMasterShiftDetails(activeRange.shiftType)).masterShift
          : masterShift;

        applyShiftTypeToAssignment(
          assignment,
          activeRange?.shiftType || cleanShiftType,
          activeMaster,
          activeRange?.selectedTimeRange || timeRange,
          activeRange?.selectedDescription || description
        );
        ea.assignmentMode = "standard";
        ea.fromDate = activeRange?.fromDate ? new Date(activeRange.fromDate) : parsedFromDate;
        ea.toDate = activeRange?.toDate ? new Date(activeRange.toDate) : parsedToDate;
        ea.selectedMonths = Array.from(new Set(monthlySchedules.map((m) => m.month))).sort();
        syncedShiftTypeForEmployee = activeRange?.shiftType || cleanShiftType;
      } else {
        applyShiftTypeToAssignment(assignment, cleanShiftType, masterShift, timeRange, description);
        ea.assignmentMode = cleanMode;
        ea.fromDate = parsedFromDate && !isNaN(parsedFromDate.getTime()) ? parsedFromDate : null;
        ea.toDate = parsedToDate && !isNaN(parsedToDate.getTime()) ? parsedToDate : null;
        ea.selectedMonths = cleanSelectedMonths;
        ea.weekwiseShifts = enrichedWeekwise;
      }

      assignment.markModified("employeeAssignment");
      await assignment.save();
    } else {
      const initialMonthlySchedules = (cleanMode === "weekly" || cleanMode === "monthly")
        ? monthsToUpsert.map((mStr) => ({
            month: mStr,
            assignmentMode: cleanMode,
            shiftType: cleanShiftType,
            shiftName: masterShift?.shiftName || `Shift ${cleanShiftType}`,
            shiftCategory: masterShift?.shiftCategory || "Regular",
            selectedTimeRange: timeRange,
            selectedDescription: description,
            isBrakeShift: Boolean(masterShift?.isBrakeShift),
            weekwiseShifts: cleanMode === "weekly" ? enrichedWeekwise : [],
            updatedAt: new Date()
          }))
        : [];

      const initialRangeSchedules = (cleanMode === "standard" && fromDateStr && toDateStr && fromDateStr <= toDateStr)
        ? [{
            fromDate: fromDateStr,
            toDate: toDateStr,
            shiftType: cleanShiftType,
            shiftName: masterShift?.shiftName || `Shift ${cleanShiftType}`,
            shiftCategory: masterShift?.shiftCategory || "Regular",
            selectedTimeRange: timeRange,
            selectedDescription: description,
            isBrakeShift: Boolean(masterShift?.isBrakeShift),
            updatedAt: new Date()
          }]
        : [];

      assignment = new Shift({
        shiftType: cleanShiftType,
        shiftName: masterShift?.shiftName || `Shift ${cleanShiftType}`,
        shiftCategory: masterShift?.shiftCategory || 'Regular',
        timeSlots: masterShift?.timeSlots || [],
        isBrakeShift: masterShift?.isBrakeShift || false,
        employeeAssignment: {
          employeeId: cleanEmpId,
          employeeName: employeeName.trim(),
          selectedSlotId: selectedSlotId || null,
          selectedTimeRange: timeRange,
          selectedDescription: description,
          assignedDate: new Date(),
          effectiveFrom: new Date(),
          assignmentMode: cleanMode,
          fromDate: parsedFromDate && !isNaN(parsedFromDate.getTime()) ? parsedFromDate : null,
          toDate: parsedToDate && !isNaN(parsedToDate.getTime()) ? parsedToDate : null,
          selectedMonths: (cleanMode === "weekly" || cleanMode === "monthly") ? monthsToUpsert : cleanSelectedMonths,
          weekwiseShifts: enrichedWeekwise,
          monthlySchedules: initialMonthlySchedules,
          rangeSchedules: initialRangeSchedules
        },
        isMasterShift: false,
        isActive: true
      });

      await assignment.save();
    }

    // Ensure Employee document is synced
    await Employee.findOneAndUpdate(
      { employeeId: { $regex: new RegExp(`^${cleanEmpId}$`, "i") } },
      { shiftType: syncedShiftTypeForEmployee }
    );
    clearWorkspaceCache();

    await Notification.create({
      userId: cleanEmpId,
      role: "employee",
      title: isUpdate ? "Shift Updated" : "New Shift Assigned",
      message: isUpdate 
        ? `Your shift has been updated to Shift ${cleanShiftType} (${timeRange})`
        : `You have been assigned to Shift ${cleanShiftType} (${timeRange})`,
      type: "attendance"
    });
    
    sendPushToUser(cleanEmpId, {
      title: isUpdate ? "Shift Updated" : "Shift Assigned",
      body: `Admin ${isUpdate ? "updated" : "assigned"} your shift to Shift ${cleanShiftType}`,
      url: "/employee/dashboard"
    });
    
    res.status(isUpdate ? 200 : 201).json({ 
      success: true, 
      message: isUpdate ? "Shift updated successfully" : "Shift assigned successfully", 
      data: assignment 
    });
  } catch (error) {
    console.error("❌ ASSIGN/UPDATE SHIFT ERROR:", error);
    res.status(500).json({ 
      success: false, 
      message: "Server error",
      error: error.message
    });
  }
};

// ✅ 6. UPDATE ASSIGNMENT
exports.updateAssignment = async (req, res) => {
  try {
    const { id } = req.params;
    const { employeeName, shiftType, effectiveFrom } = req.body;

    const assignment = await Shift.findById(id);
    if (!assignment) {
      return res.status(404).json({ 
        success: false,
        message: "Assignment not found" 
      });
    }

    await applyScheduledChangeIfDue(assignment);

    const { masterShift, timeRange, description } = await getMasterShiftDetails(shiftType);
    const parsedEffectiveFrom = parseEffectiveFrom(effectiveFrom);
    const today = startOfDay(new Date());
    const scheduleForFuture = parsedEffectiveFrom && parsedEffectiveFrom > today;

    if (assignment.employeeAssignment) {
      assignment.employeeAssignment.employeeName = employeeName || assignment.employeeAssignment.employeeName;

      if (scheduleForFuture) {
        assignment.employeeAssignment.scheduledChange = {
          shiftType: shiftType.toUpperCase(),
          shiftName: masterShift?.shiftName || shiftType,
          shiftCategory: masterShift?.shiftCategory || "Regular",
          selectedTimeRange: timeRange,
          selectedDescription: description,
          isBrakeShift: masterShift?.isBrakeShift || false,
          effectiveFrom: parsedEffectiveFrom,
          effectiveMonth: parsedEffectiveFrom.getMonth() + 1,
          effectiveYear: parsedEffectiveFrom.getFullYear()
        };
      } else {
        applyShiftTypeToAssignment(assignment, shiftType, masterShift, timeRange, description);
        assignment.employeeAssignment.effectiveFrom = parsedEffectiveFrom || today;
        delete assignment.employeeAssignment.scheduledChange;
        assignment.markModified("employeeAssignment");
      }
    } else {
      assignment.employeeName = employeeName || assignment.employeeName;
      assignment.shiftType = shiftType.toUpperCase();
    }

    await assignment.save();

    const empId = assignment.employeeAssignment?.employeeId || assignment.employeeId;
    if (empId) {
      const notifyMessage = scheduleForFuture
        ? `Your shift will change to Shift ${shiftType} from ${parsedEffectiveFrom.toLocaleDateString("en-GB")}`
        : `Your shift has been changed to Shift ${shiftType}`;

       await Notification.create({
        userId: empId,
        role: "employee",
        title: scheduleForFuture ? "Shift Change Scheduled" : "Shift Updated",
        message: notifyMessage,
        type: "attendance"
      });
      
      sendPushToUser(empId, {
        title: scheduleForFuture ? "Shift Change Scheduled" : "Shift Updated",
        body: notifyMessage,
        url: "/employee/dashboard"
      });
    }
    
    clearWorkspaceCache();

    res.status(200).json({ 
      success: true,
      message: scheduleForFuture
        ? `Shift change scheduled from ${parsedEffectiveFrom.toLocaleDateString("en-GB")}`
        : "Assignment updated successfully",
      data: assignment,
      scheduled: scheduleForFuture
    });
  } catch (error) {
    console.error("❌ UPDATE ASSIGNMENT ERROR:", error);
    res.status(500).json({ 
      success: false,
      message: "Server error"
    });
  }
};

// ✅ 7. GET EMPLOYEES BY SHIFT TYPE
exports.getEmployeesByShiftType = async (req, res) => {
  try {
    const { shiftType } = req.params;

    const newEmployees = await Shift.find({ 
      shiftType: shiftType.toUpperCase(),
      isMasterShift: false,
      isActive: true
    });
    
    const legacyEmployees = await Shift.find({ 
      shiftType: shiftType.toUpperCase(),
      employeeId: { $exists: true },
      isMasterShift: { $exists: false }
    });
    
    const allEmployees = [...newEmployees, ...legacyEmployees];
    
    const activeEmployees = await Promise.all(allEmployees.map(async (assignment) => {
        const empId = assignment.employeeAssignment?.employeeId || assignment.employeeId;
        if (!empId) return null;
        const emp = await Employee.findOne({ employeeId: empId });
        return emp && emp.status !== 'inactive' ? assignment : null;
    }));
    
    const validEmployees = activeEmployees.filter(a => a !== null);
    
    const masterShift = await Shift.findOne({ 
      shiftType: shiftType.toUpperCase(),
      isMasterShift: true
    });

    res.status(200).json({ 
      success: true,
      data: {
        shiftType,
        shiftName: masterShift?.shiftName || shiftType,
        shiftCategory: masterShift?.shiftCategory || 'Regular',
        isBrakeShift: masterShift?.isBrakeShift || false,
        employees: validEmployees,
        totalEmployees: validEmployees.length
      }
    });
  } catch (error) {
    console.error("❌ GET EMPLOYEES ERROR:", error);
    res.status(500).json({ 
      success: false,
      message: "Server error"
    });
  }
};

// ✅ 8. GET EMPLOYEE COUNT BY SHIFT TYPE
exports.getEmployeeCountByShift = async (req, res) => {
  try {
    const masterShifts = await Shift.find({ 
      isMasterShift: true,
      isActive: true
    }).sort({ shiftType: 1 });
    
    const shiftCounts = await Promise.all(
      masterShifts.map(async (shift) => {
        const newAssignmentShifts = await Shift.find({
          shiftType: shift.shiftType,
          isMasterShift: false,
          isActive: true,
          "employeeAssignment.employeeId": { $exists: true }
        });
        
        const activeNewShifts = await Promise.all(newAssignmentShifts.map(async (s) => {
           const emp = await Employee.findOne({ employeeId: s.employeeAssignment.employeeId });
           return emp && emp.status !== 'inactive' ? s : null;
        }));
        const newCount = activeNewShifts.filter(s => s !== null).length;
        
        const legacyAssignmentShifts = await Shift.find({
          shiftType: shift.shiftType,
          employeeId: { $exists: true },
          isMasterShift: { $exists: false }
        });

        const activeLegacyShifts = await Promise.all(legacyAssignmentShifts.map(async (s) => {
           const emp = await Employee.findOne({ employeeId: s.employeeId });
           return emp && emp.status !== 'inactive' ? s : null;
        }));
        const legacyCount = activeLegacyShifts.filter(s => s !== null).length;
        
        let timeDisplay = "";
        if (shift.isBrakeShift && shift.timeSlots.length > 1) {
          timeDisplay = `${shift.timeSlots[0].timeRange} - ${shift.timeSlots[1].timeRange}`;
        } else if (shift.timeSlots.length > 0) {
          timeDisplay = shift.timeSlots[0].timeRange;
        }
        
        return {
          shiftType: shift.shiftType,
          shiftName: shift.shiftName,
          shiftCategory: shift.shiftCategory || 'Regular',
          isBrakeShift: shift.isBrakeShift || false,
          totalEmployees: newCount + legacyCount,
          timeSlot: timeDisplay || "Not specified"
        };
      })
    );
    
    res.status(200).json({ 
      success: true,
      data: shiftCounts.sort((a, b) => a.shiftType.localeCompare(b.shiftType))
    });
  } catch (error) {
    console.error("❌ GET EMPLOYEE COUNT ERROR:", error);
    res.status(500).json({ 
      success: false,
      message: "Server error"
    });
  }
};

// ✅ 9. DELETE MASTER SHIFT
exports.deleteMasterShift = async (req, res) => {
  try {
    const { id } = req.params;
    const deletedShift = await Shift.findOneAndDelete({
      _id: id,
      isMasterShift: true
    });

    if (!deletedShift) {
      return res.status(404).json({
        success: false,
        message: "Master shift not found"
      });
    }

    clearWorkspaceCache();

    res.status(200).json({
      success: true,
      message: "Master shift deleted successfully"
    });
  } catch (error) {
    console.error("❌ DELETE MASTER SHIFT ERROR:", error);
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
};

// ✅ 10. DELETE ASSIGNMENT
exports.deleteAssignment = async (req, res) => {
  try {
    const { id } = req.params;
    const deletedAssignment = await Shift.findOneAndDelete({
      _id: id,
      isMasterShift: false
    });

    if (!deletedAssignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found"
      });
    }

    clearWorkspaceCache();

    res.status(200).json({
      success: true,
      message: "Assignment deleted successfully"
    });
  } catch (error) {
    console.error("❌ DELETE ASSIGNMENT ERROR:", error);
    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
};

// ✅ 11. GET SHIFT FOR SPECIFIC EMPLOYEE
exports.getShiftForEmployee = async (req, res) => {
  try {
    const { employeeId } = req.params;

    if (!employeeId) {
      return res.status(400).json({ 
        success: false, 
        message: "Employee ID is required" 
      });
    }

    const trimmedId = employeeId.trim();

    // 1. First, check Employee record
    const mongoose = require("mongoose");
    let employee = await Employee.findOne({ 
      $or: [
        { employeeId: { $regex: new RegExp(`^${trimmedId}$`, "i") } },
        ...(mongoose.Types.ObjectId.isValid(trimmedId) ? [{ _id: trimmedId }] : [])
      ]
    });

    const canonicalEmpId = employee?.employeeId || trimmedId;

    let employeeShift = await Shift.findOne({ 
      "employeeAssignment.employeeId": { $regex: new RegExp(`^${canonicalEmpId}$`, "i") },
      isActive: true,
      isMasterShift: false
    });

    if (employeeShift) {
      await applyScheduledChangeIfDue(employeeShift);
      employeeShift = await Shift.findOne({ 
        "employeeAssignment.employeeId": { $regex: new RegExp(`^${canonicalEmpId}$`, "i") },
        isActive: true,
        isMasterShift: false
      });
    }

    if (!employeeShift) {
      employeeShift = await Shift.findOne({ 
        employeeId: { $regex: new RegExp(`^${canonicalEmpId}$`, "i") },
        isMasterShift: { $exists: false }
      });
    }

    // 2. If Employee has shiftType in Employee document, ensure Shift collection matches (never overwrite weekly/monthly/range schedules)
    const eaMode = employeeShift?.employeeAssignment?.assignmentMode;
    const hasScopedSchedules =
      (Array.isArray(employeeShift?.employeeAssignment?.monthlySchedules) && employeeShift.employeeAssignment.monthlySchedules.length > 0) ||
      (Array.isArray(employeeShift?.employeeAssignment?.rangeSchedules) && employeeShift.employeeAssignment.rangeSchedules.length > 0);
    if (employee && employee.shiftType && !['weekly', 'monthly'].includes(eaMode) && !hasScopedSchedules) {
      const scheduledChange = employeeShift?.employeeAssignment?.scheduledChange;
      // If no assignment exists, OR if shiftType in Employee collection was updated and differs from assignment (without future scheduled change)
      if (!employeeShift || (employeeShift.shiftType !== employee.shiftType && !scheduledChange)) {
        console.log(`🔄 Syncing Shift collection for ${canonicalEmpId} to Employee.shiftType: ${employee.shiftType}`);
        employeeShift = await syncEmployeeShift(canonicalEmpId, employee.name, employee.shiftType);
      }
    }

    if (!employeeShift) {
      return res.status(404).json({ 
        success: false, 
        message: "No shift assigned to this employee", 
        data: null 
      });
    }

    const ea = employeeShift.employeeAssignment || {};
    // Resolve target date (IST) for week-wise / monthly / date-range shift auto-selection
    const reqDateStr = typeof req.query.date === "string" && /^\d{4}-\d{2}-\d{2}/.test(req.query.date.trim())
      ? req.query.date.trim().slice(0, 10)
      : new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const reqMonthStr = reqDateStr.slice(0, 7);
    const targetDayNum = parseInt(reqDateStr.slice(8, 10), 10) || 1;
    const currentWeek = Math.min(5, Math.ceil(targetDayNum / 7));

    const rangeSchedules = Array.isArray(ea.rangeSchedules) ? ea.rangeSchedules : [];
    const monthlySchedules = Array.isArray(ea.monthlySchedules) ? ea.monthlySchedules : [];
    const matchedRange = rangeSchedules.find((r) => r?.fromDate && r?.toDate && r.fromDate <= reqDateStr && r.toDate >= reqDateStr) || null;
    const matchedMonth = !matchedRange ? (monthlySchedules.find((m) => m?.month === reqMonthStr) || null) : null;

    const assignmentMode = matchedRange
      ? "standard"
      : (matchedMonth?.assignmentMode || ea.assignmentMode || "standard");
    const weekwiseShifts = matchedMonth
      ? (Array.isArray(matchedMonth.weekwiseShifts) ? matchedMonth.weekwiseShifts : [])
      : (Array.isArray(ea.weekwiseShifts) ? ea.weekwiseShifts : []);

    let responseData = {
      _id: employeeShift._id,
      shiftType: matchedRange?.shiftType || matchedMonth?.shiftType || employeeShift.shiftType,
      shiftName: matchedRange?.shiftName || matchedMonth?.shiftName || employeeShift.shiftName || `Shift ${employeeShift.shiftType}`,
      shiftCategory: matchedRange?.shiftCategory || matchedMonth?.shiftCategory || employeeShift.shiftCategory || 'Regular',
      isBrakeShift: matchedRange ? Boolean(matchedRange.isBrakeShift) : (matchedMonth ? Boolean(matchedMonth.isBrakeShift) : (employeeShift.isBrakeShift || false)),
      isAssigned: true,
      assignmentMode,
      weekwiseShifts,
      selectedMonths: Array.isArray(ea.selectedMonths) ? ea.selectedMonths : [],
      monthlySchedules,
      rangeSchedules,
      fromDate: matchedRange?.fromDate || ea.fromDate || null,
      toDate: matchedRange?.toDate || ea.toDate || null,
      currentWeek,
    };

    const parseRangeEdges = (rawRange, masterObj = null) => {
      if (masterObj?.isBrakeShift && Array.isArray(masterObj.timeSlots) && masterObj.timeSlots.length >= 2) {
        const p1 = String(masterObj.timeSlots[0]?.timeRange || "").split(/[-]| to /i).map(s => s.trim());
        const p2 = String(masterObj.timeSlots[1]?.timeRange || "").split(/[-]| to /i).map(s => s.trim());
        if (p1[0] && p2[p2.length - 1]) {
          return { start: p1[0], end: p2[p2.length - 1] };
        }
      }
      if (rawRange) {
        const parts = String(rawRange).split(/[-]| to /i).map(s => s.trim()).filter(Boolean);
        if (parts.length >= 2) {
          return { start: parts[0], end: parts[parts.length - 1] };
        }
      }
      return { start: "10:00", end: "19:00" };
    };

    const weekShift = assignmentMode === 'weekly'
      ? weekwiseShifts.find((w) => Number(w.week) === currentWeek && w.shiftType)
      : null;

    if (weekShift) {
      const wType = String(weekShift.shiftType).toUpperCase().trim();
      const { masterShift: wMaster, timeRange: wMasterRange, description: wMasterDesc } = await getMasterShiftDetails(wType);
      const effectiveRange = (wMasterRange && wMasterRange !== "Not specified")
        ? wMasterRange
        : (weekShift.timeRange && weekShift.timeRange !== "Not specified" ? weekShift.timeRange : "10:00 - 19:00");
      const { start, end } = parseRangeEdges(effectiveRange, wMaster);

      responseData.shiftType = wType;
      responseData.shiftName = wMaster?.shiftName || weekShift.shiftName || `Shift ${wType}`;
      responseData.shiftCategory = wMaster?.shiftCategory || responseData.shiftCategory;
      responseData.isBrakeShift = Boolean(wMaster?.isBrakeShift);
      responseData.startTime = start;
      responseData.endTime = end;
      responseData.timeRange = effectiveRange;
      responseData.description = wMasterDesc && wMasterDesc !== "No description"
        ? `${wMasterDesc} (Week ${currentWeek})`
        : `Week ${currentWeek} Shift`;
      responseData.assignedDate = ea.assignedDate;
      responseData.effectiveFrom = ea.effectiveFrom;
      responseData.scheduledChange = ea.scheduledChange || null;
    } else if (matchedRange || matchedMonth) {
      const scoped = matchedRange || matchedMonth;
      const { masterShift: sMaster, timeRange: sMasterRange, description: sMasterDesc } = await getMasterShiftDetails(scoped.shiftType);
      const timeRange = (sMasterRange && sMasterRange !== "Not specified")
        ? sMasterRange
        : (scoped.selectedTimeRange || "10:00 - 19:00");
      const { start, end } = parseRangeEdges(timeRange, sMaster);

      responseData.startTime = start;
      responseData.endTime = end;
      responseData.timeRange = timeRange;
      responseData.description = scoped.selectedDescription || sMasterDesc || "Shift timing";
      responseData.assignedDate = ea.assignedDate;
      responseData.effectiveFrom = ea.effectiveFrom;
      responseData.scheduledChange = ea.scheduledChange || null;
    } else if (employeeShift.employeeAssignment) {
      const timeRange = employeeShift.employeeAssignment.selectedTimeRange || "10:00 - 19:00";
      const { start, end } = parseRangeEdges(timeRange, employeeShift);
      
      responseData.startTime = start;
      responseData.endTime = end;
      responseData.timeRange = timeRange;
      responseData.description = employeeShift.employeeAssignment.selectedDescription || "Shift timing";
      responseData.assignedDate = employeeShift.employeeAssignment.assignedDate;
      responseData.effectiveFrom = employeeShift.employeeAssignment.effectiveFrom;
      responseData.scheduledChange = employeeShift.employeeAssignment.scheduledChange || null;
    } 
    else if (employeeShift.startTime && employeeShift.endTime) {
      responseData.startTime = employeeShift.startTime;
      responseData.endTime = employeeShift.endTime;
      responseData.timeRange = `${employeeShift.startTime} - ${employeeShift.endTime}`;
      responseData.description = "Legacy shift assignment";
      responseData.assignedDate = employeeShift.createdAt;
    }
    else {
      responseData.startTime = "10:00";
      responseData.endTime = "19:00";
      responseData.timeRange = "10:00 - 19:00";
      responseData.description = "Shift timing";
      responseData.assignedDate = employeeShift.createdAt;
    }

    res.status(200).json({ 
      success: true, 
      data: responseData 
    });
    
  } catch (error) {
    console.error("❌ GET SHIFT FOR EMPLOYEE ERROR:", error);
    res.status(500).json({ 
      success: false, 
      message: "Server error", 
      error: error.message 
    });
  }
};

// ✅ 12. CREATE DEFAULT SHIFTS
exports.createDefaultShifts = async (req, res) => {
  try {
    const defaultShifts = [
      {
        shiftType: "A",
        shiftName: "Morning Shift",
        shiftCategory: "Regular",
        timeSlots: [{ 
          slotId: "A1", 
          startTime: "06:00",
          endTime: "14:00",
          timeRange: "06:00 AM - 02:00 PM", 
          description: "Morning 6 to 2"
        }],
        isBrakeShift: false
      },
      {
        shiftType: "B",
        shiftName: "Evening Shift",
        shiftCategory: "Regular",
        timeSlots: [{ 
          slotId: "B1", 
          startTime: "14:00",
          endTime: "22:00",
          timeRange: "02:00 PM - 10:00 PM", 
          description: "Evening 2 to 10"
        }],
        isBrakeShift: false
      },
      {
        shiftType: "C",
        shiftName: "Night Shift",
        shiftCategory: "Regular",
        timeSlots: [{ 
          slotId: "C1", 
          startTime: "22:00",
          endTime: "06:00",
          timeRange: "10:00 PM - 06:00 AM", 
          description: "Night 10 to 6"
        }],
        isBrakeShift: false
      },
      {
        shiftType: "D",
        shiftName: "General Shift",
        shiftCategory: "Regular",
        timeSlots: [{ 
          slotId: "D1", 
          startTime: "09:00",
          endTime: "18:00",
          timeRange: "09:00 AM - 06:00 PM", 
          description: "General 9 to 6"
        }],
        isBrakeShift: false
      },
      {
        shiftType: "E",
        shiftName: "Part Time Morning",
        shiftCategory: "Part Time",
        timeSlots: [{ 
          slotId: "E1", 
          startTime: "09:00",
          endTime: "13:00",
          timeRange: "09:00 AM - 01:00 PM", 
          description: "Part Time Morning"
        }],
        isBrakeShift: false
      },
      {
        shiftType: "F",
        shiftName: "Consultant Shift",
        shiftCategory: "Consultant",
        timeSlots: [{ 
          slotId: "F1", 
          startTime: "10:00",
          endTime: "16:00",
          timeRange: "10:00 AM - 04:00 PM", 
          description: "Flexible Consultant Hours"
        }],
        isBrakeShift: false
      }
    ];
    
    let createdCount = 0;
    
    for (const shiftData of defaultShifts) {
      const existingShift = await Shift.findOne({ 
        shiftType: shiftData.shiftType,
        isMasterShift: true
      });
      
      if (!existingShift) {
        const newShift = new Shift({
          shiftType: shiftData.shiftType,
          shiftName: shiftData.shiftName,
          shiftCategory: shiftData.shiftCategory,
          timeSlots: shiftData.timeSlots,
          isBrakeShift: shiftData.isBrakeShift || false,
          isMasterShift: true,
          isActive: true
        });
        
        await newShift.save();
    clearWorkspaceCache();
        createdCount++;
      }
    }
    
    res.status(200).json({ 
      success: true,
      message: `Created ${createdCount} default shifts`,
      createdCount
    });
  } catch (error) {
    console.error("❌ CREATE DEFAULT SHIFTS ERROR:", error);
    res.status(500).json({ 
      success: false,
      message: "Server error"
    });
  }
};

// ✅ 13. MIGRATE LEGACY DATA
exports.migrateLegacyData = async (req, res) => {
  try {
    const legacyData = await Shift.find({ 
      employeeId: { $exists: true },
      isMasterShift: { $exists: false }
    });
    
    let migratedCount = 0;
    
    for (const legacy of legacyData) {
      const existing = await Shift.findOne({
        "employeeAssignment.employeeId": legacy.employeeId
      });
      
      if (!existing) {
        const masterShift = await Shift.findOne({
          shiftType: legacy.shiftType,
          isMasterShift: true
        });
        
        const migratedDoc = new Shift({
          shiftType: legacy.shiftType,
          shiftName: masterShift?.shiftName || legacy.shiftType,
          shiftCategory: masterShift?.shiftCategory || 'Regular',
          timeSlots: masterShift?.timeSlots || [],
          isBrakeShift: masterShift?.isBrakeShift || false,
          employeeAssignment: {
            employeeId: legacy.employeeId,
            employeeName: legacy.employeeName,
            selectedTimeRange: legacy.startTime && legacy.endTime ? `${legacy.startTime} - ${legacy.endTime}` : "Not specified",
            selectedDescription: `Migrated from legacy system`,
            startTime: legacy.startTime,
            endTime: legacy.endTime,
            assignedDate: legacy.createdAt
          },
          isMasterShift: false,
          isActive: true,
          createdAt: legacy.createdAt,
          updatedAt: new Date()
        });
        
        await migratedDoc.save();
        migratedCount++;
      }
    }
    
    res.status(200).json({ 
      success: true,
      message: `Migrated ${migratedCount} legacy records`,
      migratedCount
    });
  } catch (error) {
    console.error("❌ MIGRATION ERROR:", error);
    res.status(500).json({ 
      success: false,
      message: "Migration failed"
    });
  }
};

// ✅ 14. GET SHIFT DETAILS
exports.getShiftDetails = async (req, res) => {
  try {
    const { shiftType } = req.params;
    
    const shift = await Shift.findOne({ 
      shiftType: shiftType.toUpperCase(),
      isMasterShift: true
    });
    
    if (!shift) {
      return res.status(404).json({
        success: false,
        message: "Shift not found"
      });
    }
    
    let timeDisplay = "";
    if (shift.isBrakeShift && shift.timeSlots.length > 1) {
      timeDisplay = `${shift.timeSlots[0].timeRange} - ${shift.timeSlots[1].timeRange}`;
    } else if (shift.timeSlots.length > 0) {
      timeDisplay = shift.timeSlots[0].timeRange;
    }
    
    res.status(200).json({
      success: true,
      data: {
        ...shift.toObject(),
        timeDisplay: timeDisplay
      }
    });
  } catch (error) {
    console.error("❌ GET SHIFT DETAILS ERROR:", error);
    res.status(500).json({ 
      success: false,
      message: "Server error"
    });
  }
};

// ✅ 15. SAVE WEEK OFF
// ✅ 15. SAVE WEEK OFF (with past-month guard + Sunday default)
exports.saveWeekOff = async (req, res) => {
  try {
    const { selectedEmployees, weekOffDays, specificDates, selectAllEmployees, selectedMonths, selectionMode, weekwiseSelection, monthlyPattern } = req.body;

    if (!selectAllEmployees && (!selectedEmployees || selectedEmployees.length === 0)) {
      return res.status(400).json({ 
        success: false,
        message: "Please select at least one employee or choose 'Select All Employees'" 
      });
    }

    const hasWeeklyPattern = Array.isArray(weekOffDays) && weekOffDays.length > 0;
    const hasWeekwisePattern = Array.isArray(weekwiseSelection) && weekwiseSelection.length > 0;
    const hasMonthlyPattern = Array.isArray(monthlyPattern) && monthlyPattern.length > 0;
    const hasSpecificDates = Array.isArray(specificDates) && specificDates.length > 0;

    if (!hasWeeklyPattern && !hasWeekwisePattern && !hasMonthlyPattern && !hasSpecificDates) {
      return res.status(400).json({ 
        success: false,
        message: "Please select at least one week-off pattern or specific date" 
      });
    }

       // ✅ PAST MONTH GUARD (New)
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthStr = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;

    if (Array.isArray(selectedMonths) && selectedMonths.length > 0) {
      const hasInvalidPast = selectedMonths.some(m => {
        if (m >= currentMonthStr) return false; 
        if (m === prevMonthStr && now.getDate() <= 15) return false; 
        return true; 
      });

      if (hasInvalidPast) {
        return res.status(400).json({
          success: false,
          message: "Cannot assign week-offs to past months. Only previous month is allowed till the 15th."
        });
      }
    }

    // ✅ SUNDAY DEFAULT FALLBACK
    const mode = selectionMode || 'weekly';
    let finalWeekOffDays = weekOffDays || [];
    let finalWeekwiseSelection = weekwiseSelection || [];
    if (mode === 'weekly' && finalWeekOffDays.length === 0) {
      finalWeekOffDays = ['Sunday'];
    }
    if (mode === 'weekwise' && finalWeekwiseSelection.length === 0) {
      finalWeekwiseSelection = [1, 2, 3, 4, 5].map(w => ({ week: w, day: 'Sunday' }));
    }

    const monthsToSave = (Array.isArray(selectedMonths) && selectedMonths.length > 0)
      ? selectedMonths
      : [currentMonthStr];

    const newWeekOff = new WeekOff({
      selectedEmployees: selectedEmployees || [],
      weekOffDays: finalWeekOffDays,
      specificDates: specificDates || [],
      selectAllEmployees: selectAllEmployees || false,
      selectedMonths: monthsToSave,
      selectionMode: mode,
      weekwiseSelection: finalWeekwiseSelection,
      monthlyPattern: monthlyPattern || []
    });

    await newWeekOff.save();
    clearWorkspaceCache();

    let patternSummary = "";
    if (mode === 'weekly' && finalWeekOffDays.length > 0) {
      patternSummary = finalWeekOffDays.join(', ');
    } else if (mode === 'weekwise' && finalWeekwiseSelection.length > 0) {
      patternSummary = finalWeekwiseSelection.map(item => `Week ${item.week} ${item.day}`).join(', ');
    } else if (mode === 'monthly' && hasMonthlyPattern) {
      patternSummary = monthlyPattern.map(item => `${item.occurrence} ${item.day}`).join(', ');
    } else if (hasSpecificDates) {
      patternSummary = specificDates.join(', ');
    }

    if (!selectAllEmployees && selectedEmployees && selectedEmployees.length > 0) {
      for (const emp of selectedEmployees) {
        await Notification.create({
          userId: emp.employeeId,
          role: "employee",
          title: "Week Off Assigned",
          message: `You have been assigned week off: ${patternSummary || 'Scheduled week off'}`,
          type: "attendance"
        }).catch(() => {});
        
        sendPushToUser(emp.employeeId, {
          title: "Week Off Assigned",
          body: `Admin assigned you week off: ${patternSummary || 'Scheduled week off'}`,
          url: "/employee/dashboard"
        });
      }
    }

    res.status(201).json({ 
      success: true,
      message: "Week off saved successfully", 
      data: newWeekOff 
    });
  } catch (error) {
    console.error("❌ SAVE WEEK OFF ERROR:", error);
    res.status(500).json({ 
      success: false,
      message: "Server error",
      error: error.message 
    });
  }
};

// ✅ 16. GET ALL WEEK OFF RECORDS
// ✅ 16. GET ALL WEEK OFF RECORDS (with employee shift populated)

exports.getWeekOffRecords = async (req, res) => {
  const startTime = process.hrtime.bigint();

  try {
    // 1. Fetch week off records
    const weekOffRecords = await WeekOff.find()
      .sort({ createdAt: -1 })
      .lean();

    // 2. Collect unique employee IDs
    const empIds = [
      ...new Set(
        weekOffRecords
          .filter(r => !r.selectAllEmployees)
          .flatMap(r =>
            (r.selectedEmployees || []).map(e =>
              String(e.employeeId)
            )
          )
      )
    ];

    if (!empIds.length) {
      const endTime = process.hrtime.bigint();

      return res.status(200).json({
        success: true,
        data: weekOffRecords,
        responseTime: `${Number(endTime - startTime) / 1e6} ms`
      });
    }

    // 3. Fetch employees and shifts in parallel
    const [employees, newAssignments, legacyAssignments] =
      await Promise.all([
        Employee.find({
          employeeId: { $in: empIds }
        })
          .select("employeeId name department designation")
          .lean(),

        Shift.find({
          isMasterShift: false,
          isActive: true,
          "employeeAssignment.employeeId": { $in: empIds }
        }).lean(),

        Shift.find({
          employeeId: { $in: empIds },
          isMasterShift: { $exists: false }
        }).lean()
      ]);

    // 4. Create employee lookup map
    const employeeMap = new Map(
      employees.map(emp => [
        String(emp.employeeId),
        emp
      ])
    );

    // 5. Create shift lookup map
    const shiftMap = new Map();

    [...newAssignments, ...legacyAssignments].forEach(asgn => {
      const eId = String(
        asgn.employeeAssignment?.employeeId ||
        asgn.employeeId ||
        ""
      );

      if (!eId || shiftMap.has(eId)) return;

      const emp = employeeMap.get(eId);

      let timeRange = "Not specified";

      if (asgn.employeeAssignment?.selectedTimeRange) {
        timeRange = asgn.employeeAssignment.selectedTimeRange;
      } else if (asgn.startTime && asgn.endTime) {
        timeRange = `${asgn.startTime} - ${asgn.endTime}`;
      } else if (asgn.timeSlots?.length > 0) {
        timeRange =
          asgn.isBrakeShift && asgn.timeSlots.length > 1
            ? `${asgn.timeSlots[0].timeRange} - ${asgn.timeSlots[1].timeRange}`
            : asgn.timeSlots[0].timeRange;
      }

      shiftMap.set(eId, {
        shiftType: asgn.shiftType,
        shiftName: asgn.shiftName || `Shift ${asgn.shiftType}`,
        timeRange,
        department: emp?.department || "-",
        designation: emp?.designation || "-"
      });
    });

    // 6. Add employee details even without shift
    employees.forEach(emp => {
      const eId = String(emp.employeeId);

      if (!shiftMap.has(eId)) {
        shiftMap.set(eId, {
          shiftType: null,
          shiftName: null,
          timeRange: null,
          department: emp.department || "-",
          designation: emp.designation || "-"
        });
      }
    });

    // 7. Enrich week off records
    const enriched = weekOffRecords.map(record => ({
      ...record,
      selectedEmployees: (record.selectedEmployees || []).map(emp => {
        const info = shiftMap.get(String(emp.employeeId)) || {};

        return {
          ...emp,
          shift: info.shiftName
            ? {
                shiftType: info.shiftType,
                shiftName: info.shiftName,
                timeRange: info.timeRange
              }
            : null,
          department: info.department || "-",
          designation: info.designation || "-"
        };
      })
    }));

    // 8. Calculate response time
    const endTime = process.hrtime.bigint();

    const responseTime =
      Number(endTime - startTime) / 1e6;

    console.log(
      `WeekOff API Response Time: ${responseTime.toFixed(2)} ms`
    );

    return res.status(200).json({
      success: true,
      data: enriched,
      responseTime: `${responseTime.toFixed(2)} ms`
    });

  } catch (error) {
    console.error("GET WEEK OFF RECORDS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message
    });
  }
};


// ✅ 17. DELETE WEEK OFF RECORD
exports.deleteWeekOff = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await WeekOff.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Week off record not found"
      });
    }
    clearWorkspaceCache();
    res.status(200).json({
      success: true,
      message: "Week off record deleted successfully"
    });
  } catch (error) {
    console.error("❌ DELETE WEEK OFF RECORD ERROR:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message
    });
  }
};


// ✅ 17B. UPDATE WEEK OFF RECORD (with past-month guard + Sunday default)
exports.updateWeekOff = async (req, res) => {
  try {
    const { id } = req.params;
    const { selectedEmployees, weekOffDays, specificDates, selectAllEmployees, selectedMonths, selectionMode, weekwiseSelection, monthlyPattern } = req.body;

    const existingWeekOff = await WeekOff.findById(id);
    if (!existingWeekOff) {
      return res.status(404).json({
        success: false,
        message: "Week off record not found"
      });
    }

    if (!selectAllEmployees && (!selectedEmployees || selectedEmployees.length === 0)) {
      return res.status(400).json({ 
        success: false,
        message: "Please select at least one employee or choose 'Select All Employees'" 
      });
    }

    const hasWeeklyPattern = Array.isArray(weekOffDays) && weekOffDays.length > 0;
    const hasWeekwisePattern = Array.isArray(weekwiseSelection) && weekwiseSelection.length > 0;
    const hasMonthlyPattern = Array.isArray(monthlyPattern) && monthlyPattern.length > 0;
    const hasSpecificDates = Array.isArray(specificDates) && specificDates.length > 0;

    if (!hasWeeklyPattern && !hasWeekwisePattern && !hasMonthlyPattern && !hasSpecificDates) {
      return res.status(400).json({ 
        success: false,
        message: "Please select at least one week-off pattern or specific date" 
      });
    }

          // ✅ PAST MONTH GUARD (With 15th Date Edit Window)
    const now = new Date(); // 👈 YE LINE ZAROORI HAI
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthStr = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;

    if (Array.isArray(selectedMonths) && selectedMonths.length > 0) {
      const hasInvalidPast = selectedMonths.some(m => {
        if (m >= currentMonthStr) return false; 
        if (m === prevMonthStr && now.getDate() <= 15) return false; 
        return true; 
      });

      if (hasInvalidPast) {
        return res.status(400).json({
          success: false,
          message: "Cannot assign week-offs to past months. Only previous month is allowed till the 15th."
        });
      }
    }

    // ✅ SUNDAY DEFAULT FALLBACK
    const mode = selectionMode || 'weekly';
    let finalWeekOffDays = weekOffDays || [];
    let finalWeekwiseSelection = weekwiseSelection || [];
    if (mode === 'weekly' && finalWeekOffDays.length === 0) {
      finalWeekOffDays = ['Sunday'];
    }
    if (mode === 'weekwise' && finalWeekwiseSelection.length === 0) {
      finalWeekwiseSelection = [1, 2, 3, 4, 5].map(w => ({ week: w, day: 'Sunday' }));
    }

    const monthsToSave = (Array.isArray(selectedMonths) && selectedMonths.length > 0)
      ? selectedMonths
      : (existingWeekOff.selectedMonths && existingWeekOff.selectedMonths.length > 0 ? existingWeekOff.selectedMonths : [currentMonthStr]);

    existingWeekOff.selectedEmployees = selectedEmployees || [];
    existingWeekOff.weekOffDays = finalWeekOffDays;
    existingWeekOff.specificDates = specificDates || [];
    existingWeekOff.selectAllEmployees = selectAllEmployees || false;
    existingWeekOff.selectedMonths = monthsToSave;
    existingWeekOff.selectionMode = mode;
    existingWeekOff.weekwiseSelection = finalWeekwiseSelection;
    existingWeekOff.monthlyPattern = monthlyPattern || [];
    existingWeekOff.updatedAt = new Date();

    await existingWeekOff.save();
    clearWorkspaceCache();

    let patternSummary = "";
    if (mode === 'weekly' && finalWeekOffDays.length > 0) {
      patternSummary = finalWeekOffDays.join(', ');
    } else if (mode === 'weekwise' && finalWeekwiseSelection.length > 0) {
      patternSummary = finalWeekwiseSelection.map(item => `Week ${item.week} ${item.day}`).join(', ');
    } else if (mode === 'monthly' && hasMonthlyPattern) {
      patternSummary = monthlyPattern.map(item => `${item.occurrence} ${item.day}`).join(', ');
    } else if (hasSpecificDates) {
      patternSummary = specificDates.join(', ');
    }

    if (!selectAllEmployees && selectedEmployees && selectedEmployees.length > 0) {
      for (const emp of selectedEmployees) {
        await Notification.create({
          userId: emp.employeeId,
          role: "employee",
          title: "Week Off Updated",
          message: `Your week off schedule was updated: ${patternSummary || 'Updated schedule'}`,
          type: "attendance"
        }).catch(() => {});
        
        sendPushToUser(emp.employeeId, {
          title: "Week Off Updated",
          body: `Admin updated your week off schedule: ${patternSummary || 'Updated schedule'}`,
          url: "/employee/dashboard"
        });
      }
    }

    res.status(200).json({ 
      success: true,
      message: "Week off updated successfully", 
      data: existingWeekOff 
    });
  } catch (error) {
    console.error("❌ UPDATE WEEK OFF RECORD ERROR:", error);
    res.status(500).json({ 
      success: false,
      message: "Server error",
      error: error.message 
    });
  }
};

// ✅ 18. GET EMPLOYEE WEEK-OFF DATES FOR A MONTH
exports.getEmployeeWeekOffDates = async (req, res) => {
  try {
    const { employeeId, month } = req.query;

    if (!employeeId || !month) {
      return res.status(400).json({
        success: false,
        message: "employeeId and month (YYYY-MM) are required"
      });
    }

    const generateWeeklyDates = (year, monthNum, weekOffDay) => {
      const daysInMonth = new Date(year, monthNum, 0).getDate();
      const targetDay = DAY_MAP[resolveDayName(weekOffDay)];
      if (targetDay === undefined) return [];
      const dates = [];
      for (let day = 1; day <= daysInMonth; day++) {
        const d = new Date(year, monthNum - 1, day);
        if (d.getDay() === targetDay) {
          dates.push(`${year}-${String(monthNum).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
        }
      }
      return dates;
    };

    const [year, monthNum] = month.split("-").map(Number);
    if (isNaN(year) || isNaN(monthNum)) {
      return res.status(400).json({ success: false, message: "Invalid month format. Use YYYY-MM" });
    }

    const employee = await Employee.findOne({ employeeId: String(employeeId) });
    const fallbackWeekOffDay = employee?.weekOffDay || "Sunday";

    const allRecords = await WeekOff.find().sort({ createdAt: -1 });
    const empId = String(employeeId);

    const specific = allRecords.find((rec) =>
      !rec.selectAllEmployees &&
      rec.selectedEmployees?.some((e) => String(e.employeeId) === empId)
    );
    const record = specific || allRecords.find((rec) => rec.selectAllEmployees === true);

    if (!record) {
      const fallbackDates = generateWeeklyDates(year, monthNum, fallbackWeekOffDay);
      return res.json({
        success: true,
        employeeId,
        month,
        weekOffDates: fallbackDates,
        source: "fallback",
        selectionMode: "weekly",
        weekOffDays: [fallbackWeekOffDay],
        message: `No WeekOff assigned — using default ${fallbackWeekOffDay}`
      });
    }

    const hasSpecificMonths =
      Array.isArray(record.selectedMonths) && record.selectedMonths.length > 0;

    let dates = [];

    if (hasSpecificMonths && !record.selectedMonths.includes(month)) {
      if (Array.isArray(record.specificDates)) {
        dates = record.specificDates.filter((d) => d.startsWith(month));
      }
    } else {
      const daysInMonth = new Date(year, monthNum, 0).getDate();

      const pushDate = (day) => {
        if (day >= 1 && day <= daysInMonth) {
          dates.push(
            `${year}-${String(monthNum).padStart(2, "0")}-${String(day).padStart(2, "0")}`
          );
        }
      };

      if ((record.selectionMode === "weekly" || !record.selectionMode) &&
          Array.isArray(record.weekOffDays)) {
        record.weekOffDays.forEach((dayName) => {
          const targetDay = DAY_MAP[resolveDayName(dayName)];
          if (targetDay === undefined) return;
          for (let day = 1; day <= daysInMonth; day++) {
            const d = new Date(year, monthNum - 1, day);
            if (d.getDay() === targetDay) pushDate(day);
          }
        });
      }

      if (record.selectionMode === "weekwise" && Array.isArray(record.weekwiseSelection)) {
        record.weekwiseSelection.forEach(({ week, day }) => {
          const targetDay = DAY_MAP[resolveDayName(day)];
          if (targetDay === undefined) return;
          const firstDayOfMonth = new Date(year, monthNum - 1, 1);
          const offset = (targetDay - firstDayOfMonth.getDay() + 7) % 7;
          pushDate(1 + offset + (week - 1) * 7);
        });
      }

      if (record.selectionMode === "monthly" && Array.isArray(record.monthlyPattern)) {
        record.monthlyPattern.forEach(({ occurrence, day }) => {
          const targetDay = DAY_MAP[resolveDayName(day)];
          if (targetDay === undefined) return;
          const matching = [];
          for (let d = 1; d <= daysInMonth; d++) {
            if (new Date(year, monthNum - 1, d).getDay() === targetDay) matching.push(d);
          }
          const occMap = { "1st": 1, "2nd": 2, "3rd": 3, "4th": 4, "last": -1 };
          const occ = occMap[occurrence];
          if (occ === -1) pushDate(matching[matching.length - 1]);
          else if (occ && matching[occ - 1]) pushDate(matching[occ - 1]);
        });
      }

      if (Array.isArray(record.specificDates)) {
        record.specificDates.forEach((d) => {
          if (d.startsWith(month)) dates.push(d);
        });
      }
    }

    dates = Array.from(new Set(dates)).sort();

    if (dates.length === 0) {
      const fallbackDates = generateWeeklyDates(year, monthNum, fallbackWeekOffDay);
      return res.json({
        success: true,
        employeeId,
        month,
        weekOffDates: fallbackDates,
        source: "fallback",
        selectionMode: "weekly",
        weekOffDays: [fallbackWeekOffDay],
        message: `No dates from WeekOff record — using default ${fallbackWeekOffDay}`
      });
    }

    res.json({
      success: true,
      employeeId,
      month,
      weekOffDates: dates,
      source: specific ? "employee" : "all",
      selectionMode: record.selectionMode || "weekly",
      weekOffDays: record.weekOffDays || []
    });
  } catch (error) {
    console.error("❌ Error fetching employee week-off dates:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ✅ 19. GET ELIGIBLE COMP-OFF DAYS (from WeekOff + Attendance)
exports.getEligibleCompOffDays = async (req, res) => {
  try {
    const { employeeId, month } = req.query;

    if (!employeeId) {
      return res.status(400).json({
        success: false,
        message: "employeeId is required"
      });
    }

    const now = new Date();
    const targetMonth = month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    console.log(`🔍 getEligibleCompOffDays: employeeId=${employeeId}, month=${targetMonth}`);

    const data = await getWorkedWeekOffCombOffOptions(employeeId, targetMonth);

    console.log(`✅ Found ${data.options.length} eligible days (out of ${data.weekOffDates.length} weekoffs)`);

    res.json({
      success: true,
      employeeId,
      month: targetMonth,
      weekOffDates: data.weekOffDates || [],
      hasWorkAssignment: data.hasWorkAssignment,
      hasWeekOffPolicy: data.hasWeekOffPolicy,
      options: data.options || [],
      allWeekOffs: data.allWeekOffs || [],
      workedCount: data.workedCount || 0
    });
  } catch (error) {
    console.error("❌ Error fetching eligible comp-off days:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// ✅ 20. GET MY WEEK-OFF (Employee view — apna week-off dekhe)
exports.getMyWeekOff = async (req, res) => {
  try {
    const { employeeId, month } = req.query;

    if (!employeeId) {
      return res.status(400).json({
        success: false,
        message: "employeeId is required"
      });
    }

    // Default current month agar month nahi diya
    const now = new Date();
    const targetMonth =
      month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    const [year, monthNum] = targetMonth.split("-").map(Number);
    if (isNaN(year) || isNaN(monthNum)) {
      return res.status(400).json({
        success: false,
        message: "Invalid month format. Use YYYY-MM"
      });
    }

    // Employee ka default weekOffDay fallback ke liye
    const employee = await Employee.findOne({ employeeId: String(employeeId) });
    const fallbackWeekOffDay = employee?.weekOffDay || "Sunday";

    // Saare WeekOff records (latest first)
    const allRecords = await WeekOff.find().sort({ createdAt: -1 });
    const empId = String(employeeId);

    // Pehle specific employee ka record dhundo, warna "select all" wala
    const specific = allRecords.find(
      (rec) =>
        !rec.selectAllEmployees &&
        rec.selectedEmployees?.some((e) => String(e.employeeId) === empId)
    );
    const record = specific || allRecords.find((rec) => rec.selectAllEmployees === true);

    const daysInMonth = new Date(year, monthNum, 0).getDate();

    const pushDate = (day, arr) => {
      if (day >= 1 && day <= daysInMonth) {
        arr.push(
          `${year}-${String(monthNum).padStart(2, "0")}-${String(day).padStart(2, "0")}`
        );
      }
    };

    const generateWeeklyDates = (dayName) => {
      const targetDay = DAY_MAP[resolveDayName(dayName)];
      const arr = [];
      if (targetDay === undefined) return arr;
      for (let day = 1; day <= daysInMonth; day++) {
        if (new Date(year, monthNum - 1, day).getDay() === targetDay) {
          pushDate(day, arr);
        }
      }
      return arr;
    };

    let dates = [];
    let source = "fallback";
    let selectionMode = "weekly";
    let weekOffDays = [fallbackWeekOffDay];

    if (record) {
      const hasSpecificMonths =
        Array.isArray(record.selectedMonths) && record.selectedMonths.length > 0;

      if (hasSpecificMonths && !record.selectedMonths.includes(targetMonth)) {
        // Agar is month ke liye record nahi hai, sirf specificDates check karo
        if (Array.isArray(record.specificDates)) {
          dates = record.specificDates.filter((d) => d.startsWith(targetMonth));
        }
      } else {
        selectionMode = record.selectionMode || "weekly";
        weekOffDays = record.weekOffDays || [];

        // Weekly
        if (
          (selectionMode === "weekly" || !record.selectionMode) &&
          Array.isArray(record.weekOffDays)
        ) {
          record.weekOffDays.forEach((dayName) => {
            dates.push(...generateWeeklyDates(dayName));
          });
        }

        // Weekwise
        if (selectionMode === "weekwise" && Array.isArray(record.weekwiseSelection)) {
          record.weekwiseSelection.forEach(({ week, day }) => {
            const targetDay = DAY_MAP[resolveDayName(day)];
            if (targetDay === undefined) return;
            const firstDayOfMonth = new Date(year, monthNum - 1, 1);
            const offset = (targetDay - firstDayOfMonth.getDay() + 7) % 7;
            pushDate(1 + offset + (week - 1) * 7, dates);
          });
        }

        // Monthly
        if (selectionMode === "monthly" && Array.isArray(record.monthlyPattern)) {
          record.monthlyPattern.forEach(({ occurrence, day }) => {
            const targetDay = DAY_MAP[resolveDayName(day)];
            if (targetDay === undefined) return;
            const matching = [];
            for (let d = 1; d <= daysInMonth; d++) {
              if (new Date(year, monthNum - 1, d).getDay() === targetDay) matching.push(d);
            }
            const occMap = { "1st": 1, "2nd": 2, "3rd": 3, "4th": 4, last: -1 };
            const occ = occMap[occurrence];
            if (occ === -1) pushDate(matching[matching.length - 1], dates);
            else if (occ && matching[occ - 1]) pushDate(matching[occ - 1], dates);
          });
        }

        // Specific dates
        if (Array.isArray(record.specificDates)) {
          record.specificDates.forEach((d) => {
            if (d.startsWith(targetMonth)) dates.push(d);
          });
        }
      }

      source = specific ? "employee" : "all";
    }

    dates = Array.from(new Set(dates)).sort();

    // Agar kuch nahi mila to fallback (default weekOffDay)
    if (dates.length === 0) {
      dates = generateWeeklyDates(fallbackWeekOffDay);
      source = "fallback";
      selectionMode = "weekly";
      weekOffDays = [fallbackWeekOffDay];
    }

    // Formatted response with day labels
    const weekOffList = dates.map((dateStr) => ({
      date: dateStr,
      day: new Date(`${dateStr}T00:00:00`).toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
      })
    }));

    res.status(200).json({
      success: true,
      employeeId,
      month: targetMonth,
      totalWeekOffs: weekOffList.length,
      weekOffDates: dates,     // simple array (YYYY-MM-DD)
      weekOffList,             // formatted [{date, day}]
      source,
      selectionMode,
      weekOffDays
    });
  } catch (error) {
    console.error("❌ GET MY WEEK-OFF ERROR:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};