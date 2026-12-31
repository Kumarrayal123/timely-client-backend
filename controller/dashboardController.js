const mongoose = require("mongoose");
const Employee = require("../models/Employee");
const Attendance = require("../models/Attendance");
const Shift = require("../models/Shift");
const Leave = require("../models/Leave");
const Department = require("../models/Department");
const Client = require("../models/Client");

// ✅ Safe Holiday import
let Holiday = null;
try {
  Holiday = require("../models/Holiday");
} catch (e) {
  console.warn("⚠️ Holiday model not found — holidays: []");
}

// ======================================================
// ✅ TIMEZONE HELPERS — IST-Safe (server jahan bhi ho, same result)
// ======================================================

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000; // +5:30 in ms

const getISTDate = (d) => {
  if (!d) return null;
  const date = new Date(d);
  if (isNaN(date.getTime())) return null;
  return new Date(date.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
};

const toDateKey = (d) => {
  const ist = getISTDate(d);
  if (!ist) return "";
  return `${ist.getFullYear()}-${String(ist.getMonth() + 1).padStart(2, "0")}-${String(ist.getDate()).padStart(2, "0")}`;
};

const toDateKeyStr = (d) => toDateKey(d);

// ======================================================
// GET TOP PERFORMERS
// ======================================================

const getTopPerformers = async (req, res) => {
  try {
    const now = new Date();
    const nowIST = getISTDate(now);
    const month = Number(req.query.month) || nowIST.getMonth() + 1;
    const year = Number(req.query.year) || nowIST.getFullYear();

    // ✅ IST month range → UTC
    const startDate = new Date(Date.UTC(year, month - 1, 1) - IST_OFFSET_MS);
    const endDate = new Date(Date.UTC(year, month, 1) - IST_OFFSET_MS - 1);

    const totalDays = new Date(year, month, 0).getDate();

    const employees = await Employee.find({ status: "active" }).lean();

    if (!employees.length) {
      return res.status(200).json({
        success: true,
        month,
        year,
        totalEmployees: 0,
        performers: [],
      });
    }

    const attendanceRecords = await Attendance.find({
      checkInTime: { $gte: startDate, $lte: endDate },
    }).lean();

    const shifts = await Shift.find({ isActive: true }).lean();

    const performers = employees.map((employee) => {
      const employeeId = String(employee.employeeId);

      const employeeAttendance = attendanceRecords.filter(
        (attendance) => String(attendance.employeeId) === employeeId
      );

      let shiftHours = Number(employee.shiftHours);
      if (!shiftHours || shiftHours <= 0) shiftHours = 8;

      let weekOffCount = Number(employee.weekOffCount) || 0;
      weekOffCount = Math.min(Math.max(weekOffCount, 0), totalDays);

      const expectedWorkingDays = Math.max(totalDays - weekOffCount, 0);

      const presentDates = new Set();

      employeeAttendance.forEach((attendance) => {
        if (
          attendance.checkInTime ||
          attendance.checkOutTime ||
          attendance.status === "checked-in" ||
          attendance.status === "checked-out" ||
          attendance.status === "on-break"
        ) {
          const dk = toDateKey(
            attendance.checkInTime || attendance.checkOutTime || attendance.createdAt
          );
          if (dk) presentDates.add(dk);
        }
      });

      const presentDays = presentDates.size;
      const absentDays = Math.max(expectedWorkingDays - presentDays, 0);

      let workingDaysScore = 0;
      if (expectedWorkingDays > 0) {
        workingDaysScore = (presentDays / expectedWorkingDays) * 100;
      }
      workingDaysScore = Math.min(Math.max(workingDaysScore, 0), 100);

      let actualWorkingHours = 0;
      employeeAttendance.forEach((attendance) => {
        actualWorkingHours += Number(attendance.workingHours) || 0;
      });

      const expectedWorkingHours = expectedWorkingDays * shiftHours;

      let workingHoursScore = 0;
      if (expectedWorkingHours > 0) {
        workingHoursScore = (actualWorkingHours / expectedWorkingHours) * 100;
      }
      workingHoursScore = Math.min(Math.max(workingHoursScore, 0), 100);

      const employeeShifts = shifts.filter(
        (shift) =>
          String(shift.employeeAssignment?.employeeId) === employeeId ||
          String(shift.employeeId) === employeeId
      );

      const getShiftTimes = (shift) => {
        let startTime = null;
        let endTime = null;
        if (!shift) return { startTime, endTime };

        startTime = shift.employeeAssignment?.startTime || null;
        endTime = shift.employeeAssignment?.endTime || null;

        if (!startTime) startTime = shift.timeSlots?.[0]?.startTime || null;
        if (!endTime) endTime = shift.timeSlots?.[0]?.endTime || null;

        if (!startTime) startTime = shift.startTime || null;
        if (!endTime) endTime = shift.endTime || null;

        return { startTime, endTime };
      };

      const defaultShift = employeeShifts[0] || null;
      const defaultShiftTimes = getShiftTimes(defaultShift);

      let lateComingDays = 0;
      const lateComingDetails = [];
      const checkedLateDates = new Set();

      employeeAttendance.forEach((attendance) => {
        if (!attendance.checkInTime) return;

        const checkInIST = getISTDate(attendance.checkInTime);
        if (!checkInIST) return;
        const dk = toDateKey(attendance.checkInTime);
        if (!dk) return;

        if (checkedLateDates.has(dk)) return;
        checkedLateDates.add(dk);

        let selectedShift = defaultShift;

        const matchingShifts = employeeShifts
          .filter((shift) => {
            const effectiveFrom = shift.employeeAssignment?.effectiveFrom;
            if (!effectiveFrom) return false;
            return new Date(effectiveFrom) <= checkInIST;
          })
          .sort((a, b) => {
            const dateA = new Date(a.employeeAssignment?.effectiveFrom || 0);
            const dateB = new Date(b.employeeAssignment?.effectiveFrom || 0);
            return dateB - dateA;
          });

        if (matchingShifts.length) selectedShift = matchingShifts[0];

        const { startTime, endTime } = getShiftTimes(selectedShift);
        if (!startTime) return;

        const timeParts = String(startTime).split(":").map(Number);
        if (
          timeParts.length < 2 ||
          Number.isNaN(timeParts[0]) ||
          Number.isNaN(timeParts[1])
        )
          return;

        // ✅ IST minutes comparison
        const checkInMinutes = checkInIST.getHours() * 60 + checkInIST.getMinutes();
        const shiftStartMinutes = timeParts[0] * 60 + timeParts[1];

        if (checkInMinutes > shiftStartMinutes) {
          lateComingDays++;
          const lateByMinutes = checkInMinutes - shiftStartMinutes;

          lateComingDetails.push({
            date: dk,
            shiftType: selectedShift?.shiftType || employee.shiftType || null,
            shiftName: selectedShift?.shiftName || null,
            shiftStartTime: startTime,
            shiftEndTime: endTime,
            checkInTime: attendance.checkInTime,
            lateByMinutes,
          });
        }
      });

      let lateComingScore = 100;
      if (expectedWorkingDays > 0) {
        lateComingScore =
          ((expectedWorkingDays - lateComingDays) / expectedWorkingDays) * 100;
      }
      lateComingScore = Math.max(0, Math.min(lateComingScore, 100));

      const totalScore = lateComingScore + workingDaysScore + workingHoursScore;
      const performancePercentage = totalScore / 3;

      return {
        employeeId: employee._id,
        employeeCode: employee.employeeId,
        name: employee.name,
        email: employee.email,
        department: employee.department,
        shiftType: employee.shiftType,
        shiftHours,
        shiftStartTime: defaultShiftTimes.startTime,
        shiftEndTime: defaultShiftTimes.endTime,
        month,
        year,
        totalDays,
        weekOffCount,
        expectedWorkingDays,
        presentDays,
        absentDays,
        lateComingDays,
        lateComingDetails,
        expectedWorkingHours: Number(expectedWorkingHours.toFixed(2)),
        actualWorkingHours: Number(actualWorkingHours.toFixed(2)),
        lateComingScore: Number(lateComingScore.toFixed(2)),
        workingDaysScore: Number(workingDaysScore.toFixed(2)),
        workingHoursScore: Number(workingHoursScore.toFixed(2)),
        totalScore: Number(totalScore.toFixed(2)),
        performancePercentage: Number(performancePercentage.toFixed(2)),
      };
    });

    performers.sort((a, b) => {
      if (b.performancePercentage !== a.performancePercentage)
        return b.performancePercentage - a.performancePercentage;
      if (b.presentDays !== a.presentDays) return b.presentDays - a.presentDays;
      if (b.actualWorkingHours !== a.actualWorkingHours)
        return b.actualWorkingHours - a.actualWorkingHours;
      return a.lateComingDays - b.lateComingDays;
    });

    const topPerformers = performers.slice(0, 5);

    return res.status(200).json({
      success: true,
      month,
      year,
      totalEmployees: employees.length,
      performers: topPerformers,
    });
  } catch (error) {
    console.error("Top Performers Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to calculate top performers",
      error: error.message,
    });
  }
};

// ======================================================
// GET ALL PERFORMERS
// ======================================================

const getAllPerformers = async (req, res) => {
  try {
    const now = new Date();
    const nowIST = getISTDate(now);
    const month = Number(req.query.month) || nowIST.getMonth() + 1;
    const year = Number(req.query.year) || nowIST.getFullYear();

    const startDate = new Date(Date.UTC(year, month - 1, 1) - IST_OFFSET_MS);
    const endDate = new Date(Date.UTC(year, month, 1) - IST_OFFSET_MS - 1);

    const totalDays = new Date(year, month, 0).getDate();

    const employees = await Employee.find({ status: "active" }).lean();

    if (!employees.length) {
      return res.status(200).json({
        success: true,
        month,
        year,
        totalEmployees: 0,
        performers: [],
      });
    }

    const attendanceRecords = await Attendance.find({
      checkInTime: { $gte: startDate, $lte: endDate },
    }).lean();

    const shifts = await Shift.find({ isActive: true }).lean();

    const performers = employees.map((employee) => {
      const employeeId = String(employee.employeeId);

      const employeeAttendance = attendanceRecords.filter(
        (attendance) => String(attendance.employeeId) === employeeId
      );

      let shiftHours = Number(employee.shiftHours);
      if (!shiftHours || shiftHours <= 0) shiftHours = 8;

      let weekOffCount = Number(employee.weekOffCount) || 0;
      weekOffCount = Math.min(Math.max(weekOffCount, 0), totalDays);

      const expectedWorkingDays = Math.max(totalDays - weekOffCount, 0);

      const presentDates = new Set();

      employeeAttendance.forEach((attendance) => {
        if (
          attendance.checkInTime ||
          attendance.checkOutTime ||
          attendance.status === "checked-in" ||
          attendance.status === "checked-out" ||
          attendance.status === "on-break"
        ) {
          const dk = toDateKey(
            attendance.checkInTime || attendance.checkOutTime || attendance.createdAt
          );
          if (dk) presentDates.add(dk);
        }
      });

      const presentDays = presentDates.size;
      const absentDays = Math.max(expectedWorkingDays - presentDays, 0);

      let workingDaysScore = 0;
      if (expectedWorkingDays > 0) {
        workingDaysScore = (presentDays / expectedWorkingDays) * 100;
      }
      workingDaysScore = Math.min(Math.max(workingDaysScore, 0), 100);

      let actualWorkingHours = 0;
      employeeAttendance.forEach((attendance) => {
        actualWorkingHours += Number(attendance.workingHours) || 0;
      });

      const expectedWorkingHours = expectedWorkingDays * shiftHours;

      let workingHoursScore = 0;
      if (expectedWorkingHours > 0) {
        workingHoursScore = (actualWorkingHours / expectedWorkingHours) * 100;
      }
      workingHoursScore = Math.min(Math.max(workingHoursScore, 0), 100);

      const employeeShifts = shifts.filter(
        (shift) =>
          String(shift.employeeAssignment?.employeeId) === employeeId ||
          String(shift.employeeId) === employeeId
      );

      const getShiftTimes = (shift) => {
        let startTime = null;
        let endTime = null;
        if (!shift) return { startTime, endTime };

        startTime = shift.employeeAssignment?.startTime || null;
        endTime = shift.employeeAssignment?.endTime || null;

        if (!startTime) startTime = shift.timeSlots?.[0]?.startTime || null;
        if (!endTime) endTime = shift.timeSlots?.[0]?.endTime || null;

        if (!startTime) startTime = shift.startTime || null;
        if (!endTime) endTime = shift.endTime || null;

        return { startTime, endTime };
      };

      const defaultShift = employeeShifts[0] || null;
      const defaultShiftTimes = getShiftTimes(defaultShift);

      let lateComingDays = 0;
      const lateComingDetails = [];
      const checkedLateDates = new Set();

      employeeAttendance.forEach((attendance) => {
        if (!attendance.checkInTime) return;

        const checkInIST = getISTDate(attendance.checkInTime);
        if (!checkInIST) return;
        const dk = toDateKey(attendance.checkInTime);
        if (!dk) return;

        if (checkedLateDates.has(dk)) return;
        checkedLateDates.add(dk);

        let selectedShift = defaultShift;

        const matchingShift = employeeShifts
          .filter((shift) => {
            const effectiveFrom = shift.employeeAssignment?.effectiveFrom;
            if (!effectiveFrom) return false;
            return new Date(effectiveFrom) <= checkInIST;
          })
          .sort((a, b) => {
            const dateA = new Date(a.employeeAssignment?.effectiveFrom || 0);
            const dateB = new Date(b.employeeAssignment?.effectiveFrom || 0);
            return dateB - dateA;
          });

        if (matchingShift.length > 0) selectedShift = matchingShift[0];

        const { startTime, endTime } = getShiftTimes(selectedShift);
        if (!startTime) return;

        const timeParts = String(startTime).split(":").map(Number);
        if (
          timeParts.length < 2 ||
          Number.isNaN(timeParts[0]) ||
          Number.isNaN(timeParts[1])
        )
          return;

        const checkInMinutes = checkInIST.getHours() * 60 + checkInIST.getMinutes();
        const shiftStartMinutes = timeParts[0] * 60 + timeParts[1];

        if (checkInMinutes > shiftStartMinutes) {
          lateComingDays++;
          const lateByMinutes = checkInMinutes - shiftStartMinutes;

          lateComingDetails.push({
            date: dk,
            shiftType: selectedShift?.shiftType || employee.shiftType || null,
            shiftName: selectedShift?.shiftName || null,
            shiftStartTime: startTime,
            shiftEndTime: endTime,
            checkInTime: attendance.checkInTime,
            lateByMinutes,
          });
        }
      });

      let lateComingScore = 100;
      if (expectedWorkingDays > 0) {
        lateComingScore =
          ((expectedWorkingDays - lateComingDays) / expectedWorkingDays) * 100;
      }
      lateComingScore = Math.max(0, Math.min(lateComingScore, 100));

      const totalScore = lateComingScore + workingDaysScore + workingHoursScore;
      const performancePercentage = totalScore / 3;

      return {
        employeeId: employee._id,
        employeeCode: employee.employeeId,
        name: employee.name,
        email: employee.email,
        department: employee.department,
        shiftType: employee.shiftType,
        shiftHours,
        shiftStartTime: defaultShiftTimes.startTime,
        shiftEndTime: defaultShiftTimes.endTime,
        month,
        year,
        totalDays,
        weekOffCount,
        expectedWorkingDays,
        presentDays,
        absentDays,
        lateComingDays,
        lateComingDetails,
        expectedWorkingHours: Number(expectedWorkingHours.toFixed(2)),
        actualWorkingHours: Number(actualWorkingHours.toFixed(2)),
        lateComingScore: Number(lateComingScore.toFixed(2)),
        workingDaysScore: Number(workingDaysScore.toFixed(2)),
        workingHoursScore: Number(workingHoursScore.toFixed(2)),
        totalScore: Number(totalScore.toFixed(2)),
        performancePercentage: Number(performancePercentage.toFixed(2)),
      };
    });

    performers.sort((a, b) => {
      if (b.performancePercentage !== a.performancePercentage)
        return b.performancePercentage - a.performancePercentage;
      if (b.presentDays !== a.presentDays) return b.presentDays - a.presentDays;
      if (b.actualWorkingHours !== a.actualWorkingHours)
        return b.actualWorkingHours - a.actualWorkingHours;
      return a.lateComingDays - b.lateComingDays;
    });

    return res.status(200).json({
      success: true,
      month,
      year,
      totalEmployees: employees.length,
      performers,
    });
  } catch (error) {
    console.error("Get All Performers Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to get all performers",
      error: error.message,
    });
  }
};

// ======================================================
// DEPARTMENT PERFORMANCE (helper)
// ======================================================

const calculateDepartmentPerformance = (
  employees,
  attendanceRecords,
  shifts,
  month,
  year
) => {
  const totalDays = new Date(year, month, 0).getDate();
  const departmentMap = {};

  employees.forEach((employee) => {
    const department = employee.department || "Other";
    if (!departmentMap[department]) departmentMap[department] = [];
    departmentMap[department].push(employee);
  });

  const departmentPerformance = Object.entries(departmentMap).map(
    ([departmentName, departmentEmployees]) => {
      let totalDepartmentScore = 0;
      const totalDepartmentEmployees = departmentEmployees.length;
      let totalPresentDays = 0;
      let totalExpectedDays = 0;
      let totalActualHours = 0;
      let totalExpectedHours = 0;
      let totalLateDays = 0;

      departmentEmployees.forEach((employee) => {
        const employeeId = String(employee.employeeId);

        const employeeAttendance = attendanceRecords.filter(
          (attendance) => String(attendance.employeeId) === employeeId
        );

        const shiftHours =
          Number(employee.shiftHours) > 0 ? Number(employee.shiftHours) : 8;

        let weekOffCount = Number(employee.weekOffCount) || 0;
        weekOffCount = Math.min(Math.max(weekOffCount, 0), totalDays);

        const expectedWorkingDays = Math.max(totalDays - weekOffCount, 0);

        const presentDates = new Set();
        employeeAttendance.forEach((attendance) => {
          if (attendance.checkInTime || attendance.checkOutTime) {
            const dk = toDateKey(attendance.checkInTime || attendance.checkOutTime);
            if (dk) presentDates.add(dk);
          }
        });

        const presentDays = presentDates.size;

        let workingDaysScore = 0;
        if (expectedWorkingDays > 0) {
          workingDaysScore = (presentDays / expectedWorkingDays) * 100;
        }
        workingDaysScore = Math.min(workingDaysScore, 100);

        let actualWorkingHours = 0;
        employeeAttendance.forEach((attendance) => {
          actualWorkingHours += Number(attendance.workingHours) || 0;
        });

        const expectedWorkingHours = expectedWorkingDays * shiftHours;

        let workingHoursScore = 0;
        if (expectedWorkingHours > 0) {
          workingHoursScore = (actualWorkingHours / expectedWorkingHours) * 100;
        }
        workingHoursScore = Math.min(workingHoursScore, 100);

        const employeeShift = shifts.find(
          (shift) =>
            String(shift.employeeAssignment?.employeeId) === employeeId ||
            String(shift.employeeId) === employeeId
        );

        let shiftStartTime = null;
        if (employeeShift) {
          shiftStartTime =
            employeeShift.employeeAssignment?.startTime ||
            employeeShift.startTime ||
            null;
        }

        let lateComingDays = 0;
        if (shiftStartTime) {
          const seen = new Set();
          employeeAttendance.forEach((attendance) => {
            if (!attendance.checkInTime) return;
            const ist = getISTDate(attendance.checkInTime);
            if (!ist) return;
            const dk = toDateKey(attendance.checkInTime);
            if (seen.has(dk)) return;
            seen.add(dk);

            const timeParts = String(shiftStartTime).split(":").map(Number);
            const checkInMinutes = ist.getHours() * 60 + ist.getMinutes();
            const shiftStartMinutes =
              (timeParts[0] || 0) * 60 + (timeParts[1] || 0);

            if (checkInMinutes > shiftStartMinutes) lateComingDays++;
          });
        }

        let lateComingScore = 100;
        if (expectedWorkingDays > 0) {
          lateComingScore =
            ((expectedWorkingDays - lateComingDays) / expectedWorkingDays) * 100;
        }
        lateComingScore = Math.max(0, Math.min(lateComingScore, 100));

        const employeeTotalScore =
          lateComingScore + workingDaysScore + workingHoursScore;
        const employeePercentage = employeeTotalScore / 3;

        totalDepartmentScore += employeePercentage;
        totalPresentDays += presentDays;
        totalExpectedDays += expectedWorkingDays;
        totalActualHours += actualWorkingHours;
        totalExpectedHours += expectedWorkingHours;
        totalLateDays += lateComingDays;
      });

      const departmentRate =
        totalDepartmentEmployees > 0
          ? totalDepartmentScore / totalDepartmentEmployees
          : 0;

      let color = "#10b981";
      if (departmentRate >= 90) color = "#10b981";
      else if (departmentRate >= 75) color = "#34d399";
      else if (departmentRate >= 60) color = "#facc15";
      else color = "#f97316";

      return {
        name: departmentName,
        rate: Number(departmentRate.toFixed(2)),
        color,
        employeeCount: totalDepartmentEmployees,
        presentDays: totalPresentDays,
        expectedWorkingDays: totalExpectedDays,
        actualWorkingHours: Number(totalActualHours.toFixed(2)),
        expectedWorkingHours: Number(totalExpectedHours.toFixed(2)),
        lateComingDays: totalLateDays,
      };
    }
  );

  departmentPerformance.sort((a, b) => b.rate - a.rate);
  return departmentPerformance;
};

// ======================================================
// GET DEPARTMENT PERFORMANCE
// ======================================================

const getDepartmentPerformance = async (req, res) => {
  try {
    const now = new Date();
    const nowIST = getISTDate(now);
    const month = Number(req.query.month) || nowIST.getMonth() + 1;
    const year = Number(req.query.year) || nowIST.getFullYear();

    const startDate = new Date(Date.UTC(year, month - 1, 1) - IST_OFFSET_MS);
    const endDate = new Date(Date.UTC(year, month, 1) - IST_OFFSET_MS - 1);

    const employees = await Employee.find({ status: "active" }).lean();

    const attendanceRecords = await Attendance.find({
      checkInTime: { $gte: startDate, $lte: endDate },
    }).lean();

    const shifts = await Shift.find({ isActive: true }).lean();

    const departmentPerformance = calculateDepartmentPerformance(
      employees,
      attendanceRecords,
      shifts,
      month,
      year
    );

    return res.status(200).json({
      success: true,
      month,
      year,
      departmentPerformance,
    });
  } catch (error) {
    console.error("Department Performance Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to calculate department performance",
      error: error.message,
    });
  }
};

// ======================================================
// GET ALL DEPARTMENTS
// ======================================================

const getAllDepartment = async (req, res) => {
  try {
    const departments = await Employee.distinct("department", {
      status: "active",
      department: { $exists: true, $ne: "", $ne: null },
    });

    const allDepartments = departments
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));

    return res.status(200).json({
      success: true,
      totalDepartments: allDepartments.length,
      departments: allDepartments,
    });
  } catch (error) {
    console.error("Get All Departments Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to get departments",
      error: error.message,
    });
  }
};

// ======================================================
// GET EMPLOYEE PERFORMANCE
// ======================================================

const getEmployeePerformance = async (req, res) => {
  try {
    const { employeeId } = req.params;
    if (!employeeId) {
      return res.status(400).json({ success: false, message: "Employee ID is required" });
    }

    const now = new Date();
    const nowIST = getISTDate(now);
    const month = Number(req.query.month) || nowIST.getMonth() + 1;
    const year = Number(req.query.year) || nowIST.getFullYear();

    const startDate = new Date(Date.UTC(year, month - 1, 1) - IST_OFFSET_MS);
    const endDate = new Date(Date.UTC(year, month, 1) - IST_OFFSET_MS - 1);

    const totalDays = new Date(year, month, 0).getDate();

    let employee = null;
    if (mongoose.Types.ObjectId.isValid(employeeId)) {
      employee = await Employee.findById(employeeId).lean();
    }
    if (!employee) {
      employee = await Employee.findOne({ employeeId }).lean();
    }
    if (!employee) {
      return res.status(404).json({ success: false, message: "Employee not found" });
    }

    const attendanceRecords = await Attendance.find({
      checkInTime: { $gte: startDate, $lte: endDate },
    }).lean();

    const shifts = await Shift.find({ isActive: true }).lean();

    const employeeCode = String(employee.employeeId);
    const employeeMongoId = String(employee._id);

    const employeeAttendance = attendanceRecords.filter((attendance) => {
      const attendanceEmployeeId = String(attendance.employeeId);
      return (
        attendanceEmployeeId === employeeCode ||
        attendanceEmployeeId === employeeMongoId
      );
    });

    let shiftHours = Number(employee.shiftHours);
    if (!shiftHours || shiftHours <= 0) shiftHours = 8;

    let weekOffCount = Number(employee.weekOffCount) || 0;
    weekOffCount = Math.min(Math.max(weekOffCount, 0), totalDays);

    const expectedWorkingDays = Math.max(totalDays - weekOffCount, 0);

    const presentDates = new Set();
    employeeAttendance.forEach((attendance) => {
      if (
        attendance.checkInTime ||
        attendance.checkOutTime ||
        attendance.status === "checked-in" ||
        attendance.status === "checked-out" ||
        attendance.status === "on-break"
      ) {
        const dk = toDateKey(
          attendance.checkInTime || attendance.checkOutTime || attendance.createdAt
        );
        if (dk) presentDates.add(dk);
      }
    });

    const presentDays = presentDates.size;
    const absentDays = Math.max(expectedWorkingDays - presentDays, 0);

    let workingDaysScore = 0;
    if (expectedWorkingDays > 0) {
      workingDaysScore = (presentDays / expectedWorkingDays) * 100;
    }
    workingDaysScore = Math.min(Math.max(workingDaysScore, 0), 100);

    let actualWorkingHours = 0;
    employeeAttendance.forEach((attendance) => {
      actualWorkingHours += Number(attendance.workingHours) || 0;
    });

    const expectedWorkingHours = expectedWorkingDays * shiftHours;

    let workingHoursScore = 0;
    if (expectedWorkingHours > 0) {
      workingHoursScore = (actualWorkingHours / expectedWorkingHours) * 100;
    }
    workingHoursScore = Math.min(Math.max(workingHoursScore, 0), 100);

    const employeeShift = shifts.find((shift) => {
      const assignedEmployee = String(shift.employeeAssignment?.employeeId);
      const shiftEmployee = String(shift.employeeId);
      return (
        assignedEmployee === employeeCode ||
        assignedEmployee === employeeMongoId ||
        shiftEmployee === employeeCode ||
        shiftEmployee === employeeMongoId
      );
    });

    let shiftStartTime = null;
    if (employeeShift) {
      shiftStartTime =
        employeeShift.employeeAssignment?.startTime ||
        employeeShift.startTime ||
        null;
    }

    let lateComingDays = 0;
    const checkedLateDates = new Set();

    if (shiftStartTime) {
      const timeParts = String(shiftStartTime).split(":").map(Number);
      const shiftStartMinutes = (timeParts[0] || 0) * 60 + (timeParts[1] || 0);

      employeeAttendance.forEach((attendance) => {
        if (!attendance.checkInTime) return;
        const ist = getISTDate(attendance.checkInTime);
        if (!ist) return;
        const dk = toDateKey(attendance.checkInTime);
        if (checkedLateDates.has(dk)) return;
        checkedLateDates.add(dk);

        const checkInMinutes = ist.getHours() * 60 + ist.getMinutes();
        if (checkInMinutes > shiftStartMinutes) lateComingDays++;
      });
    }

    let lateComingScore = 100;
    if (expectedWorkingDays > 0) {
      lateComingScore =
        ((expectedWorkingDays - lateComingDays) / expectedWorkingDays) * 100;
    }
    lateComingScore = Math.max(0, Math.min(lateComingScore, 100));

    const totalScore = lateComingScore + workingDaysScore + workingHoursScore;
    const performancePercentage = totalScore / 3;

    return res.status(200).json({
      success: true,
      employee: {
        employeeId: employee._id,
        employeeCode: employee.employeeId,
        name: employee.name,
        email: employee.email,
        department: employee.department,
      },
      month,
      year,
      totalDays,
      weekOffCount,
      expectedWorkingDays,
      presentDays,
      absentDays,
      lateComingDays,
      expectedWorkingHours: Number(expectedWorkingHours.toFixed(2)),
      actualWorkingHours: Number(actualWorkingHours.toFixed(2)),
      lateComingScore: Number(lateComingScore.toFixed(2)),
      workingDaysScore: Number(workingDaysScore.toFixed(2)),
      workingHoursScore: Number(workingHoursScore.toFixed(2)),
      totalScore: Number(totalScore.toFixed(2)),
      performancePercentage: Number(performancePercentage.toFixed(2)),
      shiftType: employee.shiftType,
      shiftHours,
      shiftStartTime,
    });
  } catch (error) {
    console.error("Get Employee Performance Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch employee performance",
      error: error.message,
    });
  }
};

// ======================================================
// ✅ COMBINED DASHBOARD SUMMARY
// ======================================================
const getDashboardSummary = async (req, res) => {
  try {
    const now = new Date();
    const nowIST = getISTDate(now);
    const month = Number(req.query.month) || nowIST.getMonth() + 1;
    const year = Number(req.query.year) || nowIST.getFullYear();

    // ✅ clientId (getEmployees jaisa)
    const clientId = String(req.query.clientId || "").trim().toUpperCase();

    if (!clientId) {
      return res.status(400).json({
        success: false,
        message: "clientId is required",
      });
    }

    const startOfMonth = new Date(Date.UTC(year, month - 1, 1) - IST_OFFSET_MS);
    const endOfMonth = new Date(Date.UTC(year, month, 1) - IST_OFFSET_MS - 1);

    const totalDays = new Date(year, month, 0).getDate();
    const todayKey = toDateKeyStr(now);

    const [
      employees,
      masterShifts,
      assignments,
      attendanceRecords,
      onLeaveTodayList,
      allActiveShifts,
      leaves,
      holidays,
      departments,
    ] = await Promise.all([
      Employee.find({ status: "active", clientId })
        .select("employeeId name email department shiftType shiftHours weekOffCount dateOfBirth")
        .lean(),

      Shift.find({ isMasterShift: true, isActive: true, clientId })
        .select("shiftType timeSlots graceMinutes isBrakeShift")
        .lean(),

      Shift.find({
        isMasterShift: false,
        isActive: true,
        clientId,
        "employeeAssignment.employeeId": { $exists: true },
      })
        .select("shiftType employeeAssignment")
        .lean(),

      Attendance.find({
        clientId,
        checkInTime: { $gte: startOfMonth, $lte: endOfMonth },
      })
        .select("employeeId checkInTime checkOutTime workingHours status createdAt")
        .lean(),

      Leave.find({
        clientId,
        status: { $in: ["approved", "manager_approved"] },
        $or: [
          { startDate: { $lte: now }, endDate: { $gte: now } },
          { date: { $gte: startOfMonth, $lte: endOfMonth } },
        ],
      })
        .select("employeeId startDate endDate date")
        .lean(),

      Shift.find({ isActive: true, clientId })
        .select("employeeAssignment employeeId timeSlots startTime")
        .lean(),

      Leave.find({ clientId }).sort({ createdAt: -1 }).lean(),

      Holiday ? Holiday.find({ clientId }).lean().catch(() => []) : Promise.resolve([]),

      Department.find({ clientId }).sort({ name: 1 }).lean(),
    ]);

    console.log(`✅ [SUMMARY] clientId: ${clientId} | Leaves: ${leaves.length} | Holidays: ${holidays.length}`);

    const empShiftMap = new Map();
    assignments.forEach((a) => {
      const eid = String(a.employeeAssignment?.employeeId);
      if (!eid) return;
      const master = masterShifts.find((m) => m.shiftType === a.shiftType);
      const slot = master?.timeSlots?.[0];
      const [s, e] = (slot?.timeRange || "").split("-").map((x) => x.trim());
      empShiftMap.set(eid, {
        start: s || "09:00",
        end: e || "18:00",
        grace: master?.graceMinutes ?? 5,
      });
    });
    const getEmployeeShift = (id) =>
      empShiftMap.get(String(id)) || { start: "09:00", end: "18:00", grace: 5 };

    const attendanceByDate = new Map();
    const attendanceByEmployee = new Map();

    attendanceRecords.forEach((r) => {
      if (!r.checkInTime) return;
      const dk = toDateKey(r.checkInTime);
      if (!dk) return;
      if (!attendanceByDate.has(dk)) attendanceByDate.set(dk, []);
      attendanceByDate.get(dk).push(r);

      const eid = String(
        typeof r.employeeId === "object"
          ? r.employeeId.employeeId || r.employeeId._id
          : r.employeeId
      );
      if (!attendanceByEmployee.has(eid)) attendanceByEmployee.set(eid, []);
      attendanceByEmployee.get(eid).push(r);
    });

    const uniqueDates = Array.from(attendanceByDate.keys()).sort();
    const latestDate = uniqueDates.length
      ? uniqueDates[uniqueDates.length - 1]
      : todayKey;

    const todayRecords = attendanceByDate.get(latestDate) || [];
    const presentIds = new Set();
    const onTimeIds = new Set();
    const lateIds = new Set();
    const forgotCheckoutIds = new Set();

    todayRecords.forEach((r) => {
      const empId = String(
        typeof r.employeeId === "object"
          ? r.employeeId.employeeId || r.employeeId._id
          : r.employeeId
      );
      presentIds.add(empId);

      const shift = getEmployeeShift(empId);
      const match = shift.start.match(/(\d{1,2}):(\d{2})/);
      const [sh, sm] = match ? match.slice(1).map(Number) : [9, 0];

      const checkInIST = getISTDate(r.checkInTime);
      if (!checkInIST) return;
      const checkInMinutes = checkInIST.getHours() * 60 + checkInIST.getMinutes();
      const shiftStartMinutes = sh * 60 + sm;
      const graceMinutes = shift.grace || 5;

      if (checkInMinutes <= shiftStartMinutes + graceMinutes) {
        onTimeIds.add(empId);
      } else {
        lateIds.add(empId);
      }

      if (!r.checkOutTime) forgotCheckoutIds.add(empId);
    });

    const totalEmployees = employees.length;

    const onLeaveIds = new Set();
    const targetDate = new Date(latestDate);
    targetDate.setHours(0, 0, 0, 0);
    onLeaveTodayList.forEach((l) => {
      const start = new Date(l.startDate || l.date);
      const end = new Date(l.endDate || l.startDate || l.date);
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
      if (targetDate >= start && targetDate <= end) {
        onLeaveIds.add(
          String(
            typeof l.employeeId === "object"
              ? l.employeeId.employeeId || l.employeeId._id
              : l.employeeId
          )
        );
      }
    });

    // Department-wise employee stats
    const deptStatsMap = new Map();

    departments.forEach((dept) => {
      const key = dept.name.trim().toLowerCase();
      deptStatsMap.set(key, {
        _id: dept._id,
        name: dept.name,
        employeeCount: 0,
        presentCount: 0,
        onLeaveCount: 0,
        absentCount: 0,
      });
    });

    const empDeptKeyById = new Map();
    const empDeptKeyByObjectId = new Map();

    employees.forEach((emp) => {
      const name = emp?.department;
      if (!name || typeof name !== "string") return;
      const key = name.trim().toLowerCase();

      empDeptKeyById.set(String(emp.employeeId), key);
      empDeptKeyByObjectId.set(String(emp._id), key);

      if (!deptStatsMap.has(key)) {
        deptStatsMap.set(key, {
          _id: null,
          name: emp.department,
          employeeCount: 0,
          presentCount: 0,
          onLeaveCount: 0,
          absentCount: 0,
        });
      }
      deptStatsMap.get(key).employeeCount += 1;
    });

    presentIds.forEach((empId) => {
      const key = empDeptKeyById.get(empId) || empDeptKeyByObjectId.get(empId);
      if (key && deptStatsMap.has(key)) {
        deptStatsMap.get(key).presentCount += 1;
      }
    });

    onLeaveIds.forEach((empId) => {
      const key = empDeptKeyById.get(empId) || empDeptKeyByObjectId.get(empId);
      if (key && deptStatsMap.has(key)) {
        deptStatsMap.get(key).onLeaveCount += 1;
      }
    });

    deptStatsMap.forEach((d) => {
      d.absentCount = Math.max(0, d.employeeCount - d.presentCount - d.onLeaveCount);
    });

    const departmentStats = Array.from(deptStatsMap.values()).sort(
      (a, b) => b.employeeCount - a.employeeCount || a.name.localeCompare(b.name)
    );

    const todayMD = `${String(nowIST.getMonth() + 1).padStart(2, "0")}-${String(nowIST.getDate()).padStart(2, "0")}`;
    const birthdaysToday = employees
      .filter((e) => {
        if (!e.dateOfBirth) return false;
        const d = getISTDate(e.dateOfBirth);
        if (!d) return false;
        return (
          `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` ===
          todayMD
        );
      })
      .map((e) => ({ employeeId: e.employeeId, name: e.name, email: e.email }));

    const monthNames = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    const yearStart = new Date(Date.UTC(year, 0, 1) - IST_OFFSET_MS);
    const yearEnd = new Date(Date.UTC(year, 11, 31, 23, 59, 59) - IST_OFFSET_MS);

    const [attendanceAgg, leavesAgg] = await Promise.all([
      Attendance.aggregate([
        { $match: { clientId, checkInTime: { $gte: yearStart, $lte: yearEnd } } },
        {
          $group: {
            _id: { m: { $month: { $add: ["$checkInTime", IST_OFFSET_MS] } } },
            present: { $sum: 1 },
          },
        },
      ]),
      Leave.aggregate([
        {
          $match: {
            clientId,
            status: { $in: ["approved", "manager_approved"] },
            startDate: { $gte: yearStart, $lte: yearEnd },
          },
        },
        {
          $group: {
            _id: { m: { $month: { $add: ["$startDate", IST_OFFSET_MS] } } },
            count: { $sum: 1 },
            days: { $sum: { $ifNull: ["$days", 1] } },
            details: {
              $push: {
                name: { $ifNull: ["$employeeName", "Unknown"] },
                days: { $ifNull: ["$days", 1] },
              },
            },
          },
        },
      ]),
    ]);

    const presentByMonth = new Map(attendanceAgg.map((a) => [a._id.m, a.present]));
    const leaveByMonth = new Map(leavesAgg.map((l) => [l._id.m, l]));

    const monthlyTrend = [];
    for (let m = 0; m < 12; m++) {
      const daysInMonth = new Date(year, m + 1, 0).getDate();
      let workingDays = 0;
      for (let d = 1; d <= daysInMonth; d++) {
        if (new Date(year, m, d).getDay() !== 0) workingDays++;
      }

      const totalPossible = totalEmployees * Math.max(workingDays, 1);
      const present = presentByMonth.get(m + 1) || 0;
      const rate =
        totalPossible > 0
          ? Math.min(100, Math.round((present / totalPossible) * 100))
          : 0;

      const lv = leaveByMonth.get(m + 1);
      const leaveDetailMap = {};
      (lv?.details || []).forEach((d) => {
        leaveDetailMap[d.name] = (leaveDetailMap[d.name] || 0) + d.days;
      });

      monthlyTrend.push({
        month: monthNames[m],
        rate,
        leavesCount: lv?.count || 0,
        leavesDays: lv?.days || 0,
        leaveDetails: Object.entries(leaveDetailMap)
          .map(([name, days]) => ({ name, days }))
          .sort((a, b) => b.days - a.days),
      });
    }

    const firstDay = new Date(year, month - 1, 1).getDay();
    const firstDayIndex = firstDay === 0 ? 6 : firstDay - 1;
    const daysInMonth = new Date(year, month, 0).getDate();
    const heatmapGrid = [];
    let dayCounter = 1;

    for (let w = 0; w < 5; w++) {
      const week = [];
      for (let d = 0; d < 7; d++) {
        const idx = w * 7 + d;
        if (idx < firstDayIndex || dayCounter > daysInMonth) {
          week.push({ day: null, rate: 0 });
        } else {
          const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(dayCounter).padStart(2, "0")}`;
          const dayRecords = attendanceByDate.get(dateStr) || [];
          const pres = new Set(
            dayRecords.map((r) =>
              String(
                typeof r.employeeId === "object"
                  ? r.employeeId.employeeId || r.employeeId._id
                  : r.employeeId
              )
            )
          ).size;
          const rate = totalEmployees > 0 ? (pres / totalEmployees) * 100 : 0;
          week.push({ day: dayCounter, rate, dateStr });
          dayCounter++;
        }
      }
      heatmapGrid.push(week);
    }

    const allActiveShiftByEmp = new Map();
    allActiveShifts.forEach((s) => {
      const eid = String(s.employeeAssignment?.employeeId || s.employeeId);
      if (eid && eid !== "undefined") {
        if (!allActiveShiftByEmp.has(eid)) allActiveShiftByEmp.set(eid, []);
        allActiveShiftByEmp.get(eid).push(s);
      }
    });

    const performersData = employees.map((employee) => {
      const employeeId = String(employee.employeeId);
      const employeeAttendance = attendanceByEmployee.get(employeeId) || [];

      let shiftHours = Number(employee.shiftHours);
      if (!shiftHours || shiftHours <= 0) shiftHours = 8;

      let weekOffCount = Math.min(
        Math.max(Number(employee.weekOffCount) || 0, 0),
        totalDays
      );
      const expectedWorkingDays = Math.max(totalDays - weekOffCount, 0);

      const presentDates = new Set();
      let actualWorkingHours = 0;
      employeeAttendance.forEach((a) => {
        const dt = a.checkInTime || a.checkOutTime || a.createdAt;
        if (dt) presentDates.add(toDateKey(dt));
        actualWorkingHours += Number(a.workingHours) || 0;
      });

      const presentDays = presentDates.size;
      const absentDays = Math.max(expectedWorkingDays - presentDays, 0);

      const workingDaysScore =
        expectedWorkingDays > 0
          ? Math.min(Math.max((presentDays / expectedWorkingDays) * 100, 0), 100)
          : 0;

      const expectedWorkingHours = expectedWorkingDays * shiftHours;
      const workingHoursScore =
        expectedWorkingHours > 0
          ? Math.min(Math.max((actualWorkingHours / expectedWorkingHours) * 100, 0), 100)
          : 0;

      const empShifts = allActiveShiftByEmp.get(employeeId) || [];
      const defaultShift = empShifts[0] || null;
      const defaultStartTime =
        defaultShift?.employeeAssignment?.startTime ||
        defaultShift?.timeSlots?.[0]?.startTime ||
        defaultShift?.startTime ||
        null;

      let lateComingDays = 0;
      if (defaultStartTime) {
        const seen = new Set();
        const [h, mi] = String(defaultStartTime).split(":").map(Number);
        const shiftStartMinutes = (h || 0) * 60 + (mi || 0);
        employeeAttendance.forEach((a) => {
          if (!a.checkInTime) return;
          const ist = getISTDate(a.checkInTime);
          if (!ist) return;
          const dk = toDateKey(a.checkInTime);
          if (seen.has(dk)) return;
          seen.add(dk);
          const checkInMinutes = ist.getHours() * 60 + ist.getMinutes();
          if (checkInMinutes > shiftStartMinutes) lateComingDays++;
        });
      }

      let lateComingScore =
        expectedWorkingDays > 0
          ? ((expectedWorkingDays - lateComingDays) / expectedWorkingDays) * 100
          : 100;
      lateComingScore = Math.max(0, Math.min(lateComingScore, 100));

      const totalScore = lateComingScore + workingDaysScore + workingHoursScore;
      const performancePercentage = totalScore / 3;

      return {
        employeeId: employee._id,
        employeeCode: employee.employeeId,
        name: employee.name,
        email: employee.email,
        department: employee.department,
        shiftType: employee.shiftType,
        shiftHours,
        month,
        year,
        totalDays,
        weekOffCount,
        expectedWorkingDays,
        presentDays,
        absentDays,
        lateComingDays,
        expectedWorkingHours: Number(expectedWorkingHours.toFixed(2)),
        actualWorkingHours: Number(actualWorkingHours.toFixed(2)),
        lateComingScore: Number(lateComingScore.toFixed(2)),
        workingDaysScore: Number(workingDaysScore.toFixed(2)),
        workingHoursScore: Number(workingHoursScore.toFixed(2)),
        totalScore: Number(totalScore.toFixed(2)),
        performancePercentage: Number(performancePercentage.toFixed(2)),
        rate: Number(performancePercentage.toFixed(2)),
      };
    });

    performersData.sort(
      (a, b) =>
        b.performancePercentage - a.performancePercentage ||
        b.presentDays - a.presentDays ||
        b.actualWorkingHours - a.actualWorkingHours ||
        a.lateComingDays - b.lateComingDays
    );
    const topPerformers = performersData.slice(0, 5);

    const departmentPerformance =
      typeof calculateDepartmentPerformance === "function"
        ? calculateDepartmentPerformance(
            employees,
            attendanceRecords,
            allActiveShifts,
            month,
            year
          )
        : [];

    const empNameById = new Map();
    employees.forEach((e) => {
      empNameById.set(String(e.employeeId), e.name);
      empNameById.set(String(e._id), e.name);
    });

    const pendingLeaveRequests = leaves
      .filter((l) => l.status === "pending")
      .map((l) => {
        const rawId =
          typeof l.employeeId === "object" && l.employeeId !== null
            ? l.employeeId.employeeId || l.employeeId._id
            : l.employeeId;
        const resolvedName =
          l.employeeName || empNameById.get(String(rawId)) || String(rawId || "Unknown");
        return {
          _id: l._id,
          employeeId: rawId,
          employeeName: resolvedName,
          leaveType: l.leaveType,
          startDate: l.startDate,
          endDate: l.endDate,
          date: l.date,
          days: l.days || 1,
          status: l.status,
          reason: l.reason || "",
          createdAt: l.createdAt,
        };
      });

    const attendanceStreaks = [];
    const [sYear, sMonth] = [year, month];
    const streakDaysInMonth = new Date(sYear, sMonth, 0).getDate();

    employees.forEach((emp) => {
      const empCode = String(emp.employeeId || emp._id);
      const empAtt = attendanceByEmployee.get(empCode) || [];
      const presentDateSet = new Set();
      empAtt.forEach((a) => {
        if (!a.checkInTime) return;
        const dk = toDateKey(a.checkInTime);
        if (dk.startsWith(`${sYear}-${String(sMonth).padStart(2, "0")}`)) {
          presentDateSet.add(dk);
        }
      });

      let maxStreak = 0;
      let currentStreak = 0;
      for (let d = 1; d <= streakDaysInMonth; d++) {
        const dateObj = new Date(sYear, sMonth - 1, d);
        if (dateObj.getDay() === 0) continue;
        const dateStr = `${sYear}-${String(sMonth).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        if (presentDateSet.has(dateStr)) {
          currentStreak++;
          if (currentStreak > maxStreak) maxStreak = currentStreak;
        } else {
          currentStreak = 0;
        }
      }

      if (maxStreak > 0) {
        attendanceStreaks.push({
          id: empCode,
          name: emp.name || "Unknown",
          streak: maxStreak,
        });
      }
    });
    attendanceStreaks.sort((a, b) => b.streak - a.streak);

    const attendanceRate =
      totalEmployees > 0
        ? Number(((presentIds.size / totalEmployees) * 100).toFixed(1))
        : 0;

    return res.status(200).json({
      success: true,
      data: {
        stats: {
          totalEmployees,
          presentToday: presentIds.size,
          absentToday: Math.max(0, totalEmployees - presentIds.size),
          lateToday: lateIds.size,
          onTimeToday: onTimeIds.size,
          onLeaveToday: onLeaveIds.size,
          forgotCheckoutToday: forgotCheckoutIds.size,
          attendanceRate,
          latestDate,
          totalDepartments: departmentStats.length,
          departments: departmentStats,
        },
        employees,
        masterShifts,
        assignments,
        attendance: attendanceRecords,
        leaves,
        holidays,
        birthdaysToday,
        monthlyTrend,
        heatmapGrid,
        topPerformers,
        departmentPerformance,
        pendingLeaveRequests,
        attendanceStreaks: attendanceStreaks.slice(0, 5),
      },
    });
  } catch (error) {
    console.error("❌ Dashboard summary error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to get dashboard summary",
      error: error.message,
    });
  }
};
// ======================================================
// EXPORTS
// ======================================================

module.exports = {
  getTopPerformers,
  getAllPerformers,
  getDepartmentPerformance,
  getEmployeePerformance,
  getAllDepartment,
  getDashboardSummary,
};