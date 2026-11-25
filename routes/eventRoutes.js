const express = require("express");
const router = express.Router();

const {
  createEvent,
  getMyEvents,
  getUpcomingEvents,
  getTodayReminders,
  getEventById,
  updateEvent,
  deleteEvent,
  getCompanyEventsByEmployee,
} = require("../controller/eventController");

// POST
router.post("/", createEvent);

// ✅ COMPANY EVENTS (Yeh /:id se PEHLE hona chahiye)
router.get("/company-by-employee", getCompanyEventsByEmployee);

// SPECIFIC ROUTES
router.get("/my-events/:userId", getMyEvents);
router.get("/upcoming/:userId", getUpcomingEvents);
router.get("/reminders/today/:userId", getTodayReminders);

// ⚠️ DYNAMIC :id ROUTES SABSE LAST
router.get("/:id", getEventById);
router.put("/:id", updateEvent);
router.delete("/:id", deleteEvent);

module.exports = router;