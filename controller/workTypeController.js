
const mongoose = require("mongoose");
const WorkType = require("../models/WorkType");
const WeekOff = require("../models/WeekOff");
const Shift = require("../models/Shift");
const Employee = require("../models/Employee");

// ─────────────────────────────────────────────
// ⚡ In-memory cache (no npm install, no extra file)
// ─────────────────────────────────────────────
const workspaceCache = new Map();
const CACHE_TTL = 30 * 1000; // 30 seconds

const cacheGet = (key) => {
  const item = workspaceCache.get(key);
  if (!item) return null;
  if (Date.now() > item.expiresAt) {
    workspaceCache.delete(key);
    return null;
  }
  return item.value;
};

const cacheSet = (key, value, ttl = CACHE_TTL) => {
  if (workspaceCache.size > 200) {
    workspaceCache.delete(workspaceCache.keys().next().value);
  }
  workspaceCache.set(key, { value, expiresAt: Date.now() + ttl });
};

// ✅ Call this AFTER any create/update/delete in this file
const clearWorkspaceCache = () => workspaceCache.clear();
exports.clearWorkspaceCache = clearWorkspaceCache;

// ==========================================
// 1. CREATE WORK TYPE
// POST /api/work-types
// ==========================================

exports.createWorkType = async (req, res) => {
  try {
    const { workName, workCode, description } = req.body;

    if (!workName || !workCode) {
      return res.status(400).json({
        success: false,
        message: "Work name and work code are required"
      });
    }

    const existing = await WorkType.findOne({
      $or: [
        { workName: { $regex: `^${workName.trim()}$`, $options: "i" } },
        { workCode: workCode.trim().toUpperCase() }
      ]
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Work type already exists"
      });
    }

    const workType = await WorkType.create({
      workName: workName.trim(),
      workCode: workCode.trim().toUpperCase(),
      
      description
    });
   clearWorkspaceCache();  // ✅ ADD THIS
    res.status(201).json({
      success: true,
      message: "Work type created successfully",
      data: workType
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// ==========================================
// 2. GET ALL WORK TYPES
// GET /api/work-types
// ==========================================

exports.getAllWorkTypes = async (req, res) => {
  try {
    const filter = {};

    if (req.query.status) {
      const cleanStatus = String(req.query.status).trim();
      if (cleanStatus.toLowerCase() === "active") {
        filter.$or = [
          { status: { $regex: /^active$/i } },
          { status: { $exists: false } },
          { status: null }
        ];
      } else {
        filter.status = { $regex: new RegExp(`^${cleanStatus}$`, "i") };
      }
    }

    const workTypes = await WorkType.find(filter)
      .select("-assignments")
      .sort({ workName: 1 });

    res.status(200).json({
      success: true,
      count: workTypes.length,
      data: workTypes
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// ==========================================
// 3. GET SINGLE WORK TYPE
// GET /api/work-types/:id
// ==========================================

exports.getWorkTypeById = async (req, res) => {
  try {
    const workType = await WorkType.findById(req.params.id);

    if (!workType) {
      return res.status(404).json({
        success: false,
        message: "Work type not found"
      });
    }

    res.json({
      success: true,
      data: workType
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// ==========================================
// 4. UPDATE WORK TYPE
// PUT /api/work-types/:id
// ==========================================

exports.updateWorkType = async (req, res) => {
  try {
    const allowedFields = [
      "workName",
      "workCode",
      "description",
      "status"
    ];

    const updates = {};

    for (const key of allowedFields) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    if (updates.workCode) {
      updates.workCode = updates.workCode.trim().toUpperCase();
    }

    if (updates.workName) {
      updates.workName = updates.workName.trim();
    }

    const workType = await WorkType.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      {
        new: true,
        runValidators: true
      }
    );

    if (!workType) {
      return res.status(404).json({
        success: false,
        message: "Work type not found"
      });
    }

    clearWorkspaceCache();  // ✅ ADD THIS
    res.json({
      success: true,
      message: "Work type updated successfully",
      data: workType
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// ==========================================
// 5. DEACTIVATE WORK TYPE
// DELETE /api/work-types/:id
// ==========================================

exports.deleteWorkType = async (req, res) => {
  try {
    const workType = await WorkType.findByIdAndUpdate(
      req.params.id,
      { $set: { status: "Inactive" } },
      { new: true }
    );

    if (!workType) {
      return res.status(404).json({
        success: false,
        message: "Work type not found"
      });
    }

    clearWorkspaceCache();  // ✅ ADD THIS

    res.json({
      success: true,
      message: "Work type deactivated successfully",
      data: workType
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// ==========================================
// 6. ASSIGN WORK TO EMPLOYEE
// POST /api/work-types/:id/assign
// ==========================================

exports.assignWorkToEmployee = async (req, res) => {
  try {
    const {
      employeeId,
      shiftId,
      assignmentType,
      startDate,
      endDate,
      daysOfWeek,
      weeksOfMonth,
      remarks
    } = req.body;

    if (
      !employeeId ||
      !mongoose.isValidObjectId(employeeId) ||
      (shiftId && !mongoose.isValidObjectId(shiftId)) ||
      !startDate ||
      !endDate ||
      !assignmentType
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid employee, shift and assignment details"
      });
    }

    if (!["weekly", "monthly", "custom"].includes(assignmentType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid assignment type"
      });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (
      isNaN(start.getTime()) ||
      isNaN(end.getTime()) ||
      start > end
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid start date or end date"
      });
    }

    const selectedDays = daysOfWeek || [];
    const selectedWeeks = weeksOfMonth || [];

    if (
      !Array.isArray(selectedDays) ||
      !selectedDays.every(
        day => Number.isInteger(day) && day >= 0 && day <= 6
      ) ||
      new Set(selectedDays).size !== selectedDays.length
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid days of week"
      });
    }

    if (
      !Array.isArray(selectedWeeks) ||
      !selectedWeeks.every(
        week => Number.isInteger(week) && week >= 1 && week <= 5
      ) ||
      new Set(selectedWeeks).size !== selectedWeeks.length
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid weeks of month"
      });
    }

    if (
      assignmentType === "weekly" &&
      selectedDays.length === 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Please select weekly working days"
      });
    }

    const workType = await WorkType.findOne({
      _id: req.params.id,
      status: "Active"
    });

    if (!workType) {
      return res.status(404).json({
        success: false,
        message: "Active work type not found"
      });
    }

    // Prevent duplicate active assignments for the same
    // employee and work type over an overlapping period.
    const overlapping = workType.assignments.some(item =>
      item.employeeId.toString() === employeeId &&
      item.status === "Active" &&
      start <= item.endDate &&
      end >= item.startDate
    );

    if (overlapping) {
      return res.status(409).json({
        success: false,
        message: "This employee already has an overlapping assignment in this work type"
      });
    }

    workType.assignments.push({
      employeeId,
      shiftId: shiftId || null,
      assignmentType,
      startDate: start,
      endDate: end,
      daysOfWeek: selectedDays,
      weeksOfMonth: selectedWeeks,
      remarks
    });

    await workType.save();
    clearWorkspaceCache();  // ✅ ADD THIS

    const newAssignment =
      workType.assignments[workType.assignments.length - 1];

    res.status(201).json({
      success: true,
      message: "Work assigned successfully",
      data: newAssignment
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// ==========================================
// 7. GET WORK ASSIGNMENTS
// GET /api/work-types/assignments
// ==========================================

exports.getWorkAssignments = async (req, res) => {
  try {
    const { employeeId, month, status } = req.query;

    const filter = {};

    if (employeeId) {
      if (!mongoose.isValidObjectId(employeeId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid employee ID"
        });
      }

      filter["assignments.employeeId"] =
        new mongoose.Types.ObjectId(employeeId);
    }

    if (status) {
      const cleanStatus = String(status).trim();
      filter["assignments.status"] = cleanStatus.toLowerCase() === "active"
        ? { $ne: "Inactive" }
        : { $regex: new RegExp(`^${cleanStatus}$`, "i") };
    }

    if (month) {
      if (!/^\d{4}-\d{2}$/.test(month)) {
        return res.status(400).json({
          success: false,
          message: "Month format should be YYYY-MM"
        });
      }

      const [year, monthNumber] = month.split("-").map(Number);

      if (monthNumber < 1 || monthNumber > 12) {
        return res.status(400).json({
          success: false,
          message: "Invalid month"
        });
      }

      const monthStart = new Date(
        Date.UTC(year, monthNumber - 1, 1)
      );

      const nextMonth = new Date(
        Date.UTC(year, monthNumber, 1)
      );

      filter.assignments = {
        $elemMatch: {
          startDate: { $lt: nextMonth },
          endDate: { $gte: monthStart },
          ...(employeeId && {
            employeeId: new mongoose.Types.ObjectId(employeeId)
          }),
          ...(status && { status })
        }
      };
    }

    const workTypes = await WorkType.find(filter)
      .populate("assignments.employeeId")
      .populate("assignments.shiftId");

    let result = [];

    workTypes.forEach(work => {
      const matchingAssignments = work.assignments.filter(item => {
        if (employeeId &&
          item.employeeId?._id.toString() !== employeeId) {
          return false;
        }

        if (status) {
          const cleanStatus = String(status).trim().toLowerCase();
          const itemStatus = String(item.status || "Active").trim().toLowerCase();
          if (cleanStatus === "active") {
            if (itemStatus === "inactive") return false;
          } else if (itemStatus !== cleanStatus) {
            return false;
          }
        }

        if (month) {
          const [year, monthNumber] = month.split("-").map(Number);

          const monthStart = new Date(
            Date.UTC(year, monthNumber - 1, 1)
          );

          const nextMonth = new Date(
            Date.UTC(year, monthNumber, 1)
          );

          if (
            item.startDate >= nextMonth ||
            item.endDate < monthStart
          ) {
            return false;
          }
        }

        return true;
      });

      matchingAssignments.forEach(item => {
        result.push({
          workType: {
            _id: work._id,
            workName: work.workName,
            workCode: work.workCode
          },
          assignment: item
        });
      });
    });

    res.json({
      success: true,
      count: result.length,
      data: result
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// ==========================================
// 8. UPDATE WORK ASSIGNMENT / SHIFT
// PUT /api/work-types/:id/assignments/:assignmentId
// ==========================================

exports.updateWorkAssignment = async (req, res) => {
  try {
    const {
      employeeId,
      shiftId,
      assignmentType,
      startDate,
      endDate,
      daysOfWeek,
      weeksOfMonth,
      remarks,
      status
    } = req.body;

    const workType = await WorkType.findById(req.params.id);

    if (!workType) {
      return res.status(404).json({
        success: false,
        message: "Work type not found"
      });
    }

    const assignment = workType.assignments.id(
      req.params.assignmentId
    );

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Work assignment not found"
      });
    }

    if (employeeId !== undefined) {
      if (!mongoose.isValidObjectId(employeeId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid employee ID"
        });
      }
      assignment.employeeId = employeeId;
    }

    if (shiftId !== undefined) {
      if (shiftId && !mongoose.isValidObjectId(shiftId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid shift ID"
        });
      }
      assignment.shiftId = shiftId || null;
    }

    if (assignmentType !== undefined) {
      if (!["weekly", "monthly", "custom"].includes(assignmentType)) {
        return res.status(400).json({
          success: false,
          message: "Invalid assignment type"
        });
      }
      assignment.assignmentType = assignmentType;
    }

    if (startDate !== undefined) {
      assignment.startDate = new Date(startDate);
    }

    if (endDate !== undefined) {
      assignment.endDate = new Date(endDate);
    }

    if (daysOfWeek !== undefined) {
      assignment.daysOfWeek = daysOfWeek;
    }

    if (weeksOfMonth !== undefined) {
      assignment.weeksOfMonth = weeksOfMonth;
    }

    if (remarks !== undefined) {
      assignment.remarks = remarks;
    }

    if (status !== undefined) {
      assignment.status = status;
    }

    if (
      isNaN(assignment.startDate.getTime()) ||
      isNaN(assignment.endDate.getTime()) ||
      assignment.startDate > assignment.endDate
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid assignment date range"
      });
    }

    clearWorkspaceCache();  // ✅ ADD THIS

    await workType.save();

    res.json({
      success: true,
      message: "Work assignment updated successfully",
      data: assignment
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// ==========================================
// 9. DEACTIVATE WORK ASSIGNMENT
// DELETE /api/work-types/:id/assignments/:assignmentId
// ==========================================

exports.deleteWorkAssignment = async (req, res) => {
  try {
    const workType = await WorkType.findById(req.params.id);

    if (!workType) {
      return res.status(404).json({
        success: false,
        message: "Work type not found"
      });
    }

    const assignment = workType.assignments.id(
      req.params.assignmentId
    );

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found"
      });
    }

    assignment.status = "Inactive";

   clearWorkspaceCache();  // ✅ ADD THIS

    await workType.save();

    res.json({
      success: true,
      message: "Assignment deactivated successfully"
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// ==========================================
// 10. 🔥 UNIFIED WORKSPACE DATA
// GET /api/work-types/workspace-data
// Returns: workTypes + weekOff + employeeAssignments + masterShifts + stats
// ==========================================


exports.getUnifiedWorkspaceData = async (req, res) => {
  const start = process.hrtime.bigint();
  const noCache = req.query.noCache === "true";

  try {
    // 1. Get Client ID from Query
    const clientId = String(req.query.clientId || "")
      .trim()
      .toUpperCase();

    if (!clientId) {
      return res.status(400).json({
        success: false,
        message: "clientId is required",
      });
    }

    console.log("📥 UNIFIED WORKSPACE REQUEST:", clientId);

    // 2. Client-wise Cache Key
    const cacheKey = `workspace:v2:${clientId}`;

    // CACHE HIT
    if (!noCache) {
      const cached = cacheGet(cacheKey);

      if (cached) {
        const elapsed =
          Number(process.hrtime.bigint() - start) / 1e6;

        res.set("X-Cache", "HIT");
        res.set("X-Response-Time", `${elapsed.toFixed(2)}ms`);

        return res.json(cached);
      }
    }

    // 3. Date Calculation
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // 4. Parallel Fetch - Client Wise
    const [
      workTypesRaw,
      weekOffRaw,
      newShiftAssignments,
      legacyShiftAssignments,
      masterShifts,
      allEmployeesList,
      totalActiveShifts,
      onShiftToday,
    ] = await Promise.all([

      // 1. WorkTypes
      WorkType.find({ clientId })
        .select("-__v")
        .lean(),

      // 2. WeekOff Records
      WeekOff.find({ clientId })
        .sort({ createdAt: -1 })
        .lean(),

      // 3. Modern Shift Assignments
      Shift.find({
        clientId,
        isMasterShift: false,
        isActive: true,
        "employeeAssignment.employeeId": {
          $exists: true,
        },
      })
        .select("-__v")
        .lean(),

      // 4. Legacy Shift Assignments
      Shift.find({
        clientId,
        employeeId: {
          $exists: true,
          $ne: null,
        },
        isMasterShift: {
          $exists: false,
        },
      })
        .select("-__v")
        .lean(),

      // 5. Master Shifts
      Shift.find({
        clientId,
        isMasterShift: true,
        isActive: true,
      })
        .sort({ shiftType: 1 })
        .select("-__v")
        .lean(),

      // 6. Employees
      Employee.find({ clientId })
        .select(
          "employeeId _id name employeeName department designation role status weekOffDay profilePicture"
        )
        .lean(),

      // 7. Active Master Shifts Count
      Shift.countDocuments({
        clientId,
        isMasterShift: true,
      }),

      // 8. On Shift Today
      Shift.countDocuments({
        clientId,
        isActive: true,
        isMasterShift: false,
        "employeeAssignment.effectiveFrom": {
          $lt: tomorrow,
        },
      }),
    ]);

    // 5. Total Active Employees
    const totalEmployees = allEmployeesList.filter(
      (e) => e.status !== "inactive"
    ).length;

    // 6. Apply Scheduled Changes
    try {
      if (typeof applyScheduledChangeIfDue === "function") {

        const pending = newShiftAssignments.filter(
          (a) =>
            a.employeeAssignment?.scheduledChange &&
            new Date(
              a.employeeAssignment.scheduledChange.effectiveFrom
            ) <= today
        );

        if (pending.length > 0) {
          await Promise.all(
            pending.map((a) =>
              applyScheduledChangeIfDue(a).catch((err) => {
                console.error(
                  "Scheduled Change Error:",
                  err.message
                );
                return null;
              })
            )
          );

          // Refresh only same client's shifts
          const refreshed = await Shift.find({
            _id: {
              $in: pending.map((p) => p._id),
            },
            clientId,
          })
            .select("-__v")
            .lean();

          const rMap = new Map(
            refreshed.map((r) => [
              String(r._id),
              r,
            ])
          );

          newShiftAssignments.forEach((a, i) => {
            if (rMap.has(String(a._id))) {
              newShiftAssignments[i] = rMap.get(
                String(a._id)
              );
            }
          });
        }
      }
    } catch (e) {
      console.warn(
        "applyScheduledChangeIfDue skipped:",
        e.message
      );
    }

    // 7. Collect All Employee IDs
    const empIdSet = new Set();

    weekOffRaw.forEach((r) => {
      if (!r.selectAllEmployees) {
        (r.selectedEmployees || []).forEach((e) => {
          if (e.employeeId) {
            empIdSet.add(String(e.employeeId));
          }
        });
      }
    });

    newShiftAssignments.forEach((a) => {
      const id = a.employeeAssignment?.employeeId;

      if (id) {
        empIdSet.add(String(id));
      }
    });

    legacyShiftAssignments.forEach((a) => {
      if (a.employeeId) {
        empIdSet.add(String(a.employeeId));
      }
    });

    // 8. Work Assignment Object IDs
    const workAssignObjectIds = new Set();

    workTypesRaw.forEach((wt) => {
      (wt.assignments || []).forEach((asgn) => {
        if (
          asgn.employeeId &&
          mongoose.isValidObjectId(asgn.employeeId)
        ) {
          workAssignObjectIds.add(
            String(asgn.employeeId)
          );
        }
      });
    });

    // 9. Employee Mapping
    const employees = allEmployeesList;

    const empByEmpId = new Map();
    const empByObjectId = new Map();

    employees.forEach((e) => {
      empByEmpId.set(String(e.employeeId), e);
      empByObjectId.set(String(e._id), e);
    });

    // 10. Employee Assignments
    const convertedLegacy = legacyShiftAssignments.map(
      (legacy) => ({
        ...legacy,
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
      })
    );

    const allAssignments = [
      ...newShiftAssignments,
      ...convertedLegacy,
    ];

    const validAssignments = allAssignments.filter((a) => {
      const empId =
        a.employeeAssignment?.employeeId ||
        a.employeeId;

      if (!empId) return false;

      const emp = empByEmpId.get(String(empId));

      return emp && emp.status !== "inactive";
    });

    // 11. WeekOff Records - Enriched
    const shiftLookup = new Map();

    [
      ...newShiftAssignments,
      ...legacyShiftAssignments,
    ].forEach((asgn) => {
      const eId = String(
        asgn.employeeAssignment?.employeeId ||
        asgn.employeeId ||
        ""
      );

      if (!eId || shiftLookup.has(eId)) return;

      const emp = empByEmpId.get(eId);

      let timeRange = "Not specified";

      if (asgn.employeeAssignment?.selectedTimeRange) {
        timeRange =
          asgn.employeeAssignment.selectedTimeRange;
      } else if (asgn.startTime && asgn.endTime) {
        timeRange = `${asgn.startTime} - ${asgn.endTime}`;
      } else if (asgn.timeSlots?.length > 0) {
        timeRange =
          asgn.isBrakeShift &&
          asgn.timeSlots.length > 1
            ? `${asgn.timeSlots[0].timeRange} - ${asgn.timeSlots[1].timeRange}`
            : asgn.timeSlots[0].timeRange;
      }

      shiftLookup.set(eId, {
        shiftType: asgn.shiftType,
        shiftName:
          asgn.shiftName || `Shift ${asgn.shiftType}`,
        timeRange,
        department: emp?.department || "-",
        designation: emp?.designation || "-",
      });
    });

    // Employees without assigned shifts
    employees.forEach((emp) => {
      const eId = String(emp.employeeId);

      if (!shiftLookup.has(eId)) {
        shiftLookup.set(eId, {
          shiftType: null,
          shiftName: null,
          timeRange: null,
          department: emp.department || "-",
          designation: emp.designation || "-",
        });
      }
    });

    const enrichedWeekOff = weekOffRaw.map((record) => ({
      ...record,

      selectedEmployees: (
        record.selectedEmployees || []
      ).map((emp) => {
        const info =
          shiftLookup.get(String(emp.employeeId)) || {};

        return {
          ...emp,

          shift: info.shiftName
            ? {
                shiftType: info.shiftType,
                shiftName: info.shiftName,
                timeRange: info.timeRange,
              }
            : null,

          department: info.department || "-",
          designation: info.designation || "-",
        };
      }),
    }));

    // 12. WorkTypes with Populated Assignments
    const shiftById = new Map();

    [
      ...newShiftAssignments,
      ...legacyShiftAssignments,
      ...masterShifts,
    ].forEach((s) => {
      shiftById.set(String(s._id), s);
    });

    const workTypes = workTypesRaw.map((wt) => ({
      _id: wt._id,
      workName: wt.workName,
      workCode: wt.workCode,
      description: wt.description,
      status: wt.status,
      createdAt: wt.createdAt,
      updatedAt: wt.updatedAt,

      assignments: (wt.assignments || []).map((asgn) => {
        const emp =
          empByObjectId.get(String(asgn.employeeId)) ||
          empByEmpId.get(String(asgn.employeeId)) ||
          null;

        const shift = asgn.shiftId
          ? shiftById.get(String(asgn.shiftId)) || null
          : null;

        return {
          ...asgn,

          employeeId: emp
            ? {
                _id: emp._id,
                employeeId: emp.employeeId,
                name: emp.name,
                department: emp.department,
                designation: emp.designation,
              }
            : asgn.employeeId,

          shiftId: shift
            ? {
                _id: shift._id,
                shiftType: shift.shiftType,
                shiftName: shift.shiftName,
                startTime: shift.startTime,
                endTime: shift.endTime,
              }
            : asgn.shiftId,
        };
      }),
    }));

    // 13. KPI Stats
    const stats = {
      totalEmployees,
      activeShifts: totalActiveShifts,
      assignedShifts: validAssignments.length,
      onShiftToday,
    };

    // 14. Final Response
    const elapsed =
      Number(process.hrtime.bigint() - start) / 1e6;

    const response = {
      success: true,
      clientId,

      data: {
        workTypes: {
          count: workTypes.length,
          data: workTypes,
        },

        weekOffRecords: {
          count: enrichedWeekOff.length,
          data: enrichedWeekOff,
        },

        employeeAssignments: {
          data: validAssignments,
          stats,
        },

        masterShifts: {
          data: masterShifts,
        },

        employees: {
          count: allEmployeesList.length,
          data: allEmployeesList,
        },
      },

      meta: {
        responseTimeMs: +elapsed.toFixed(2),
        cached: false,
      },
    };

    // 15. Client-wise Cache Save
    cacheSet(cacheKey, {
      ...response,
      meta: {
        ...response.meta,
        cached: true,
      },
    });

    res.set("X-Cache", "MISS");
    res.set(
      "X-Response-Time",
      `${elapsed.toFixed(2)}ms`
    );

    return res.json(response);

  } catch (error) {
    console.error(
      "❌ getUnifiedWorkspaceData error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};


// ==========================================
// 11. 🧹 MANUAL CACHE CLEAR (optional endpoint)
// POST /api/work-types/clear-cache
// ==========================================
exports.clearWorkspaceCacheEndpoint = (req, res) => {
  clearWorkspaceCache();
  res.json({ success: true, message: "Workspace cache cleared" });
};