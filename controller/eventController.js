const mongoose = require("mongoose");
const Event = require("../models/Event");
const Employee = require("../models/Employee"); // ✅ NAYA IMPORT ADD KIYA
// const { isEmployeeHidden } = require("../utils/employeeStatus"); // ✅ NAYA IMPORT ADD KIYA

// ==========================================
// DATE PARSING HELPER (Company Events ke liye)
// ==========================================
const parseDate = (dateStr) => {
  if (!dateStr) return null;
  let d = new Date(dateStr);
  if (!isNaN(d.getTime())) return d;
  const parts = dateStr.split(/[-/]/);
  if (parts.length === 3) {
    if (parts[2].length === 4) return new Date(parts[2], parts[1] - 1, parts[0]);
    else if (parts[0].length === 4) return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  return null;
};

// ==========================================
// ADD EVENT
// ==========================================
const createEvent = async (req, res) => {
  try {
    const {
      userId,
      userRole,
      title,
      eventType,
      date,
      reminderBefore,
      repeat,
      notes,
    } = req.body;

    if (!userId || !title || !date) {
      return res.status(400).json({
        success: false,
        message: "User ID, title and date are required",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid User ID",
      });
    }

    const event = await Event.create({
      userId,
      userRole: userRole || "employee",
      title,
      eventType: eventType || "other",
      date,
      reminderBefore:
        reminderBefore !== undefined ? reminderBefore : 1,
      repeat: repeat || "none",
      notes: notes || "",
    });

    res.status(201).json({
      success: true,
      message: "Event added successfully",
      event,
    });
  } catch (error) {
    console.error("Create Event Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create event",
      error: error.message,
    });
  }
};

// ==========================================
// GET MY EVENTS
// ==========================================
const getMyEvents = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid User ID",
      });
    }

    const events = await Event.find({
      userId,
    }).sort({ date: 1 });

    res.status(200).json({
      success: true,
      count: events.length,
      events,
    });
  } catch (error) {
    console.error("Get My Events Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch events",
      error: error.message,
    });
  }
};

// ==========================================
// GET UPCOMING EVENTS
// ==========================================
const getUpcomingEvents = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid User ID",
      });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const next30Days = new Date();
    next30Days.setDate(next30Days.getDate() + 30);
    next30Days.setHours(23, 59, 59, 999);

    const events = await Event.find({
      userId,
      date: {
        $gte: today,
        $lte: next30Days,
      },
    }).sort({ date: 1 });

    res.status(200).json({
      success: true,
      count: events.length,
      events,
    });
  } catch (error) {
    console.error("Upcoming Events Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch upcoming events",
      error: error.message,
    });
  }
};

// ==========================================
// GET TODAY'S REMINDERS
// ==========================================
const getTodayReminders = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid User ID",
      });
    }

    const today = new Date();

    const startOfDay = new Date(today);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(today);
    endOfDay.setHours(23, 59, 59, 999);

    const events = await Event.find({
      userId,
      date: {
        $gte: startOfDay,
        $lte: endOfDay,
      },
    }).sort({ date: 1 });

    res.status(200).json({
      success: true,
      count: events.length,
      events,
    });
  } catch (error) {
    console.error("Today's Reminder Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch today's reminders",
      error: error.message,
    });
  }
};

// ==========================================
// ✅ NAYA FUNCTION: GET COMPANY EVENTS (Birthdays & Anniversaries)
// ==========================================
const getCompanyEvents = async (req, res) => {
  try {
    // Query params for filtering (optional)
    const { month, type, search } = req.query;

    // 1. Fetch all employees (only required fields)
    const employees = await Employee.find(
      {},
      "name fullName employeeId department dob joinDate joiningDate _id status"
    );

    // 2. Filter out inactive employees
    const activeEmployees = employees.filter((emp) => !isEmployeeHidden(emp));

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const upcomingEvents = [];

    // 3. Process Birthdays & Anniversaries
    activeEmployees.forEach((emp) => {
      const empName = emp.name || emp.fullName || "Unknown";
      const empId = emp.employeeId || emp._id || "";
      const dept = emp.department || "N/A";

      // ── Birthday Logic ──
      if (emp.dob) {
        const dob = parseDate(emp.dob);
        if (dob) {
          let bdayThisYear = new Date(
            today.getFullYear(),
            dob.getMonth(),
            dob.getDate()
          );
          if (bdayThisYear < today) {
            bdayThisYear = new Date(
              today.getFullYear() + 1,
              dob.getMonth(),
              dob.getDate()
            );
          }
          const diffDays = Math.ceil(
            (bdayThisYear - today) / (1000 * 60 * 60 * 24)
          );

          upcomingEvents.push({
            id: `bday-${emp._id || empId}`,
            empId,
            name: empName,
            dept,
            type: "Birthday",
            date: bdayThisYear,
            daysRemaining: diffDays,
            originalDate: dob,
            milestone: null,
          });
        }
      }

      // ── Work Anniversary Logic ──
      const joinDateStr = emp.joinDate || emp.joiningDate;
      if (joinDateStr) {
        const joinDate = parseDate(joinDateStr);
        if (joinDate && joinDate.getFullYear() < today.getFullYear()) {
          let anniversaryThisYear = new Date(
            today.getFullYear(),
            joinDate.getMonth(),
            joinDate.getDate()
          );
          if (anniversaryThisYear < today) {
            anniversaryThisYear = new Date(
              today.getFullYear() + 1,
              joinDate.getMonth(),
              joinDate.getDate()
            );
          }
          const diffDays = Math.ceil(
            (anniversaryThisYear - today) / (1000 * 60 * 60 * 24)
          );
          const years =
            anniversaryThisYear.getFullYear() - joinDate.getFullYear();

          upcomingEvents.push({
            id: `anniv-${emp._id || empId}`,
            empId,
            name: empName,
            dept,
            type: "Work Anniversary",
            date: anniversaryThisYear,
            daysRemaining: diffDays,
            originalDate: joinDate,
            milestone: years,
          });
        }
      }
    });

    // 4. Sort by daysRemaining
    upcomingEvents.sort((a, b) => a.daysRemaining - b.daysRemaining);

    // 5. Calculate Stats (Top Cards)
    const stats = {
      totalEvents: upcomingEvents.length,
      totalBirthdays: upcomingEvents.filter((e) => e.type === "Birthday")
        .length,
      totalAnniversaries: upcomingEvents.filter(
        (e) => e.type === "Work Anniversary"
      ).length,
    };

    // 6. Apply Filters (if query params provided)
    let filteredEvents = [...upcomingEvents];

    if (month) {
      const [year, monthNum] = month.split("-").map(Number);
      filteredEvents = filteredEvents.filter((e) => {
        const eDate = new Date(e.date);
        return eDate.getMonth() + 1 === monthNum;
      });
    }

    if (type && type !== "All") {
      filteredEvents = filteredEvents.filter((e) => e.type === type);
    }

    if (search) {
      const q = search.toLowerCase();
      filteredEvents = filteredEvents.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          (e.empId && String(e.empId).toLowerCase().includes(q))
      );
    }

    // 7. Send Response
    res.status(200).json({
      success: true,
      stats,
      events: filteredEvents,
      totalFiltered: filteredEvents.length,
    });
  } catch (error) {
    console.error("Company Events Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch company events",
      error: error.message,
    });
  }
};

// ==========================================
// ✅ NAYA FUNCTION: Company Events (Employee ID ke according)
// get-employees API ka exact same data source use karta hai
// ==========================================
// ==========================================
// ✅ COMPANY EVENTS: Birthday & Anniversary calculate
// (Aapke Employee schema ke hisaab se: dob, joinDate, status)
// ==========================================
const getCompanyEventsByEmployee = async (req, res) => {
  try {
    const { month, type, search, employeeId } = req.query;

    // 1. Saare active employees fetch karo
    // (Aapke schema me status: 'active' | 'inactive')
    const employees = await Employee.find({ status: 'active' });

    // 2. Agar specific employee chahiye
    let targetEmployees = employees;
    if (employeeId) {
      targetEmployees = employees.filter(
        (emp) =>
          String(emp._id) === String(employeeId) ||
          String(emp.employeeId) === String(employeeId)
      );
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const upcomingEvents = [];

    // 3. Har employee ke dob aur joinDate se events calculate karo
    targetEmployees.forEach((emp) => {
      const empName = emp.name || `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || "Unknown";
      const empCode = emp.employeeId || "";
      const dept = emp.department || "N/A";
      const primaryId = emp._id;

      // ── 🎂 BIRTHDAY (dob ke according) ──
      if (emp.dob) {
        const dob = new Date(emp.dob);
        if (!isNaN(dob.getTime())) {
          // Is saal ka birthday
          let bdayThisYear = new Date(today.getFullYear(), dob.getMonth(), dob.getDate());
          
          // Agar nikal gaya toh agle saal ka
          if (bdayThisYear < today) {
            bdayThisYear = new Date(today.getFullYear() + 1, dob.getMonth(), dob.getDate());
          }
          
          const diffDays = Math.ceil((bdayThisYear - today) / (1000 * 60 * 60 * 24));
          
          upcomingEvents.push({
            id: `bday-${primaryId}`,
            employeeId: primaryId,
            empCode: empCode,
            empId: empCode,
            name: empName,
            dept,
            type: "Birthday",
            date: bdayThisYear,
            daysRemaining: diffDays,
            originalDate: dob,
            milestone: null,
          });
        }
      }

      // ── 🏆 WORK ANNIVERSARY (joinDate ke according) ──
      if (emp.joinDate) {
        const joinDate = new Date(emp.joinDate);
        // Sirf tab jab joining date is saal se pehle ki ho
        if (!isNaN(joinDate.getTime()) && joinDate.getFullYear() < today.getFullYear()) {
          // Is saal ka anniversary
          let anniversaryThisYear = new Date(today.getFullYear(), joinDate.getMonth(), joinDate.getDate());
          
          // Agar nikal gaya toh agle saal ka
          if (anniversaryThisYear < today) {
            anniversaryThisYear = new Date(today.getFullYear() + 1, joinDate.getMonth(), joinDate.getDate());
          }
          
          const diffDays = Math.ceil((anniversaryThisYear - today) / (1000 * 60 * 60 * 24));
          
          // Kitne saal complete ho rahe hain
          const years = anniversaryThisYear.getFullYear() - joinDate.getFullYear();
          
          upcomingEvents.push({
            id: `anniv-${primaryId}`,
            employeeId: primaryId,
            empCode: empCode,
            empId: empCode,
            name: empName,
            dept,
            type: "Work Anniversary",
            date: anniversaryThisYear,
            daysRemaining: diffDays,
            originalDate: joinDate,
            milestone: years,
          });
        }
      }
    });

    // 4. Sort by daysRemaining
    upcomingEvents.sort((a, b) => a.daysRemaining - b.daysRemaining);

    // 5. Stats (Top 3 cards)
    const stats = {
      totalEvents: upcomingEvents.length,
      totalBirthdays: upcomingEvents.filter((e) => e.type === "Birthday").length,
      totalAnniversaries: upcomingEvents.filter((e) => e.type === "Work Anniversary").length,
    };

    // 6. Filters
    let filteredEvents = [...upcomingEvents];

    // Month filter
    if (month) {
      const [, monthNum] = month.split("-").map(Number);
      filteredEvents = filteredEvents.filter((e) => {
        const eDate = new Date(e.date);
        return eDate.getMonth() + 1 === monthNum;
      });
    }

    // Type filter
    if (type && type !== "All") {
      filteredEvents = filteredEvents.filter((e) => e.type === type);
    }

    // Search filter
    if (search) {
      const q = search.toLowerCase();
      filteredEvents = filteredEvents.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          (e.empCode && String(e.empCode).toLowerCase().includes(q))
      );
    }

    // 7. Response
    res.status(200).json({
      success: true,
      stats,
      events: filteredEvents,
      totalFiltered: filteredEvents.length,
    });

  } catch (error) {
    console.error("Company Events Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch company events",
      error: error.message,
    });
  }
};

// ==========================================
// GET SINGLE EVENT
// ==========================================
const getEventById = async (req, res) => {
  try {
    const { id } = req.params;

    const event = await Event.findById(id);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    res.status(200).json({
      success: true,
      event,
    });
  } catch (error) {
    console.error("Get Event Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch event",
      error: error.message,
    });
  }
};

// ==========================================
// UPDATE EVENT
// ==========================================
const updateEvent = async (req, res) => {
  try {
    const { id } = req.params;

    const {
      userId,
      title,
      eventType,
      date,
      reminderBefore,
      repeat,
      notes,
    } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "User ID is required",
      });
    }

    const event = await Event.findOne({
      _id: id,
      userId,
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    if (title !== undefined) event.title = title;
    if (eventType !== undefined) event.eventType = eventType;
    if (date !== undefined) event.date = date;
    if (reminderBefore !== undefined) {
      event.reminderBefore = reminderBefore;
    }
    if (repeat !== undefined) event.repeat = repeat;
    if (notes !== undefined) event.notes = notes;

    await event.save();

    res.status(200).json({
      success: true,
      message: "Event updated successfully",
      event,
    });
  } catch (error) {
    console.error("Update Event Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update event",
      error: error.message,
    });
  }
};

// ==========================================
// DELETE EVENT
// ==========================================
const deleteEvent = async (req, res) => {
  try {
    const { id } = req.params;
    const { userId } = req.body;

    const query = { _id: id };
    if (userId) {
      query.userId = userId;
    }

    const event = await Event.findOneAndDelete(query);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Event deleted successfully",
    });
  } catch (error) {
    console.error("Delete Event Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to delete event",
      error: error.message,
    });
  }
};

// ==========================================
// EXPORTS (✅ getCompanyEvents ADD KIYA)
// ==========================================
module.exports = {
  createEvent,
  getMyEvents,
  getUpcomingEvents,
  getTodayReminders,
  getEventById,
  updateEvent,
  deleteEvent,
  getCompanyEvents, // ✅ NAYA EXPORT
  getCompanyEventsByEmployee, // ✅ NAYA
  
};