const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
const AppointmentSlotConfig = require("../models/AppointmentSlotConfig");
const AppointmentSlot = require("../models/AppointmentSlot");
const Appointment = require("../models/Appointment");
const Razorpay = require("razorpay");
const puppeteer = require("puppeteer");
const axios = require("axios");
const BankCredit = require("../models/BankCredit");
const ReferralContact = require("../models/ReferralContact");
const uploadPrescription = require("../middleware/uploadPrescription");


// ===== MSG91 Config =====
const MSG91_AUTH_KEY = "432519AzEW3EBfmb1N67482e1aP1"; // .env se lein
const MSG91_WA_API = "https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/";
const MSG91_NAMESPACE = "dad418a7_c0d7_42c8_8f6e_1d6abee724f2";
const INTEGRATED_NUMBER = "919010480303";
const TEMPLATE_NAME = "invoice_link";
const BASE_URL = "https://api.timelyhealth.in"; // PDF link banane ke liye



// ✅ Razorpay instance (env se lo, warna fallback)
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || "rzp_test_TQkLWUaBkiSKBY",
  key_secret: process.env.RAZORPAY_KEY_SECRET || "3uwm0uK0B5PpYpNDWZSIhPlf",
});

const multer = require("multer");
const path = require("path");
const fs = require("fs");

// ---------- Multer setup ----------
const onlineUploadDir = path.join(__dirname, "..", "uploads", "online-reports");
if (!fs.existsSync(onlineUploadDir)) {
  fs.mkdirSync(onlineUploadDir, { recursive: true });
}

const onlineStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, onlineUploadDir),
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `${file.fieldname}-${unique}${ext}`);
  },
});

const onlineUpload = multer({
  storage: onlineStorage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB per file
  fileFilter: (req, file, cb) => {
    const allowed = [
      "application/pdf",
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/webp",
    ];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error(`Invalid file type: ${file.mimetype}`));
  },
});

const onlineUploadFields = onlineUpload.fields([
  { name: "reports", maxCount: 20 },
  { name: "prescriptions", maxCount: 20 },
]);


// Helper function to format minutes to 12-hour AM/PM string
function minutesTo12Hour(mins) {
  let h = Math.floor(mins / 60);
  const m = mins % 60;
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  h = h ? h : 12;
  const strH = String(h).padStart(2, "0");
  const strM = String(m).padStart(2, "0");
  return `${strH}:${strM} ${ampm}`;
}

// Helper function to format minutes to 24-hour HH:mm string
function minutesTo24Hour(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// Helper function to convert "HH:mm" to total minutes
function timeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const parts = timeStr.trim().split(":");
  const h = parseInt(parts[0], 10) || 0;
  const m = parseInt(parts[1], 10) || 0;
  return h * 60 + m;
}



// ===================================================================
// ✅ CONSULT DOCTOR → LAB "Referred By" AUTO-FILL (helper)
// Isko router file me routes se UPAR paste karo (Appointment & ReferralContact
// wahi models hain jo routes me already use ho rahe hain).
// ===================================================================
const normDocName = (n) =>
  String(n || "").toLowerCase().replace(/^dr\.?\s*/, "").replace(/\s+/g, " ").trim();

const hasConsultService = (arr) =>
  (Array.isArray(arr) ? arr : []).some((s) => /doctor\s*consultation/i.test(String(s?.name || "")));

// referral abhi khali hai? (doctor khali ya "Self", customer khali, contact id nahi)
const isNoReferral = ({ contactId, customer, doctor }) =>
  !contactId &&
  !String(customer || "").trim() &&
  (!String(doctor || "").trim() || /^self$/i.test(String(doctor).trim()));

// 1) isi booking me Doctor Consultation + doctor  2) nahi to same phone ki pichhli booking jisme consultation tha
async function resolveConsultDoctor({ phone, selfId, ownDoctorName, ownServices }) {
  let name = "";
  if (String(ownDoctorName || "").trim() && hasConsultService(ownServices)) name = ownDoctorName;

  if (!name && phone) {
    const prev = await Appointment.find({
      patientPhone: String(phone).trim(),
      ...(selfId ? { _id: { $ne: selfId } } : {}),
      "services.name": /doctor\s*consultation/i,
      "slotDetails.doctorName": { $nin: ["", null] },
      cancelled: { $ne: true },
    })
      .sort({ createdAt: -1 })
      .limit(1)
      .select("slotDetails.doctorName")
      .lean();
    name = prev[0]?.slotDetails?.doctorName || "";
  }

  name = String(name || "").trim();
  if (!name) return null;

  // Referral Management ke doctor contact se match (id mil jaye to commission/report sahi chalega)
  const contacts = await ReferralContact.find({ referralType: "doctor" }).select("_id doctorName").lean();
  const c = contacts.find((x) => normDocName(x.doctorName) === normDocName(name));
  return { doctorName: c?.doctorName || name, contactId: c?._id || null };
}

// Default Configuration Preset
const getDefaultConfig = () => {
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const weeklySchedules = days.map((day) => {
    if (day === "Sunday") {
      return {
        dayOfWeek: day,
        isWorking: true,
        shifts: [{ name: "Morning Shift", startTime: "09:00", endTime: "14:00" }],
        breaks: []
      };
    } else {
      return {
        dayOfWeek: day,
        isWorking: true,
        shifts: [
          { name: "Morning Shift", startTime: "09:00", endTime: "14:00" },
          { name: "Evening Shift", startTime: "15:00", endTime: "21:00" }
        ],
        breaks: [
          { name: "Afternoon Break", startTime: "14:00", endTime: "15:00" }
        ]
      };
    }
  });

  return {
    configName: "Default Weekly Appointment Schedule",
    doctorId: "default",
    opDuration: 20, // 20 Mins
    opGap: 5,        // 5 Mins Gap
    consultationFee: 300, // 300 Rs Default Fee
    weeklySchedules
  };
};

// Slot Generation logic based on config for a specific day schedule
const generateSlotsForDaySchedule = (daySchedule, opDuration, opGap, consultationFee = 300, doctorId = "default") => {
  const slots = [];
  if (!daySchedule || !daySchedule.isWorking) return slots;

  const dayOfWeek = daySchedule.dayOfWeek;
  let slotIndex = 1;

  // Process each shift
  (daySchedule.shifts || []).forEach((shift) => {
    const shiftStart = timeToMinutes(shift.startTime);
    const shiftEnd = timeToMinutes(shift.endTime);
    let curr = shiftStart;

    while (curr + opDuration <= shiftEnd) {
      const slotStartMins = curr;
      const slotEndMins = curr + opDuration;

      slots.push({
        slotId: `${dayOfWeek.substring(0, 3).toLowerCase()}_${shift.name.substring(0, 3).toLowerCase()}_${slotIndex}`,
        doctorId,
        doctorName: "General OP Doctor",
        dayOfWeek,
        startTime: minutesTo12Hour(slotStartMins),
        endTime: minutesTo12Hour(slotEndMins),
        startTime24: minutesTo24Hour(slotStartMins),
        endTime24: minutesTo24Hour(slotEndMins),
        duration: opDuration,
        gap: opGap,
        consultationFee,
        paymentStatus: "Pending",
        shift: shift.name,
        type: "op",
        status: "available",
        slotNumber: slotIndex++
      });

      curr = slotEndMins + opGap; // Move cursor by OP Duration + Gap
    }
  });

  // Process breaks
  (daySchedule.breaks || []).forEach((brk) => {
    const brkStart = timeToMinutes(brk.startTime);
    const brkEnd = timeToMinutes(brk.endTime);

    slots.push({
      slotId: `${dayOfWeek.substring(0, 3).toLowerCase()}_break_${slotIndex}`,
      doctorId,
      doctorName: "General OP Doctor",
      dayOfWeek,
      startTime: minutesTo12Hour(brkStart),
      endTime: minutesTo12Hour(brkEnd),
      startTime24: minutesTo24Hour(brkStart),
      endTime24: minutesTo24Hour(brkEnd),
      duration: brkEnd - brkStart,
      gap: 0,
      consultationFee: 0,
      paymentStatus: "Pending",
      shift: "Break",
      type: "break",
      status: "break",
      slotNumber: slotIndex++,
      notes: brk.name || "Scheduled Break"
    });
  });

  // Sort slots by start time
  slots.sort((a, b) => timeToMinutes(a.startTime24) - timeToMinutes(b.startTime24));
  return slots;
};

// 1. GET CONFIGURATION
router.get("/config", async (req, res) => {
  try {
    let config = await AppointmentSlotConfig.findOne({ doctorId: "default" });
    if (!config) {
      const defaultConfig = getDefaultConfig();
      config = await AppointmentSlotConfig.create(defaultConfig);
    }
    return res.status(200).json({ success: true, config });
  } catch (error) {
    console.error("Error fetching slot config:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
});

// 2. SAVE/UPDATE CONFIGURATION
router.post("/config", async (req, res) => {
  try {
    const { opDuration, opGap, consultationFee, weeklySchedules, configName } = req.body;

    let config = await AppointmentSlotConfig.findOne({ doctorId: "default" });
    if (config) {
      if (opDuration !== undefined) config.opDuration = opDuration;
      if (opGap !== undefined) config.opGap = opGap;
      if (consultationFee !== undefined) config.consultationFee = consultationFee;
      if (weeklySchedules) config.weeklySchedules = weeklySchedules;
      if (configName) config.configName = configName;
      await config.save();
    } else {
      config = await AppointmentSlotConfig.create({
        doctorId: "default",
        opDuration: opDuration || 20,
        opGap: opGap || 5,
        consultationFee: consultationFee !== undefined ? consultationFee : 300,
        weeklySchedules: weeklySchedules || getDefaultConfig().weeklySchedules,
        configName: configName || "Default Appointment Schedule"
      });
    }

    return res.status(200).json({
      success: true,
      message: "Slot configuration updated successfully!",
      config
    });
  } catch (error) {
    console.error("Error updating slot config:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
});

// 3. GENERATE SLOTS FOR ALL DAYS (or single day)
router.post("/generate", async (req, res) => {
  try {
    const { dayOfWeek, saveToDb } = req.body;

    // Get latest config
    let config = await AppointmentSlotConfig.findOne({ doctorId: "default" });
    if (!config) {
      config = getDefaultConfig();
    }

    const { opDuration, opGap, consultationFee = 300, weeklySchedules } = config;
    let generatedSlots = [];

    if (dayOfWeek) {
      const daySched = weeklySchedules.find(
        (s) => s.dayOfWeek.toLowerCase() === dayOfWeek.toLowerCase()
      );
      if (daySched) {
        generatedSlots = generateSlotsForDaySchedule(daySched, opDuration, opGap, consultationFee);
      }
    } else {
      (weeklySchedules || []).forEach((daySched) => {
        const daySlots = generateSlotsForDaySchedule(daySched, opDuration, opGap, consultationFee);
        generatedSlots = generatedSlots.concat(daySlots);
      });
    }

    // Save generated slots to DB ONLY if explicitly requested
    if (saveToDb === true) {
      if (dayOfWeek) {
        await AppointmentSlot.deleteMany({ dayOfWeek: new RegExp(`^${dayOfWeek}$`, "i") });
      } else {
        await AppointmentSlot.deleteMany({ doctorId: "default" });
      }
      if (generatedSlots.length > 0) {
        await AppointmentSlot.insertMany(generatedSlots);
      }
    }

    return res.status(200).json({
      success: true,
      message: `Successfully generated ${generatedSlots.length} slots!`,
      totalSlots: generatedSlots.length,
      opDuration,
      opGap,
      consultationFee,
      slots: generatedSlots
    });
  } catch (error) {
    console.error("Error generating slots:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
});


// =============================================
// GET ALL SLOTS (ONLY FROM DB - NO GENERATION)
// ✅ Default = today's slots (backend hi decide karta hai)
// ✅ date/today/doctorId/dayOfWeek/status/shift — sab DB-level
// =============================================
router.get("/", async (req, res) => {
  try {
    const { dayOfWeek, status, shift, doctorId, date, today } = req.query;

    const filter = {};

    if (doctorId && doctorId !== "All") {
      filter.doctorId = doctorId;
    }

    if (dayOfWeek && dayOfWeek !== "All") {
      filter.dayOfWeek = new RegExp(`^${dayOfWeek}$`, "i");
    }

    if (status && status !== "All") {
      filter.status = status;
    }

    if (shift && shift !== "All") {
      filter.shift = new RegExp(`^${shift}$`, "i");
    }

    // ✅ DATE RESOLUTION: today > date > (blank → today default)
    let targetDate = null;

    if (today === "true" || today === "1") {
      // IST-safe today
      const n = new Date();
      const istOffset = 5.5 * 60 * 60 * 1000;
      const ist = new Date(n.getTime() + istOffset);
      const yyyy = ist.getUTCFullYear();
      const mm = String(ist.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(ist.getUTCDate()).padStart(2, "0");
      targetDate = `${yyyy}-${mm}-${dd}`;
    } else if (date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({
          success: false,
          message: "Invalid date format. Use YYYY-MM-DD.",
        });
      }
      targetDate = date;
    } else {
      // ✅ DEFAULT: koi date nahi bheji → aaj ki date hi lo
      const n = new Date();
      const istOffset = 5.5 * 60 * 60 * 1000;
      const ist = new Date(n.getTime() + istOffset);
      const yyyy = ist.getUTCFullYear();
      const mm = String(ist.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(ist.getUTCDate()).padStart(2, "0");
      targetDate = `${yyyy}-${mm}-${dd}`;
    }

    // ✅ Sirf usi date ke slots (koi generic / blank-date slots nahi)
    if (targetDate) {
      filter.date = targetDate;
    }

    const slots = await AppointmentSlot.find(filter)
      .sort({ startTime24: 1 })
      .populate(
        "doctorId",
        "name email phone specialization qualification experience address consultationFee"
      )
      .lean();

    return res.status(200).json({
      success: true,
      date: targetDate || null,
      count: slots.length,
      slots,
    });
  } catch (error) {
    console.error("Error fetching appointment slots:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// =============================================
// GET SLOTS BY DOCTOR ID
// =============================================
router.get("/doctorslots/:doctorId", async (req, res) => {
  try {
    const { doctorId } = req.params;
    const { date, dayOfWeek, status, shift, fromDate, toDate } = req.query;

    // Validate doctorId
    if (!doctorId || !doctorId.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({
        success: false,
        message: "Invalid doctorId",
      });
    }

    // Build filter
    const filter = { doctorId };

    // Optional: filter by specific date
    if (date) {
      filter.date = date; // "YYYY-MM-DD"
    }

    // Optional: filter by dayOfWeek (e.g. Monday)
    if (dayOfWeek && dayOfWeek !== "All") {
      filter.dayOfWeek = new RegExp(`^${dayOfWeek}$`, "i");
    }

    // Optional: filter by status
    if (status && status !== "All") {
      filter.status = status;
    }

    // Optional: filter by shift
    if (shift && shift !== "All") {
      filter.shift = new RegExp(`^${shift}$`, "i");
    }

    // Optional: date range
    if (fromDate || toDate) {
      filter.date = filter.date || {};
      if (fromDate) filter.date.$gte = fromDate;
      if (toDate) filter.date.$lte = toDate;
    }

    // Only active slots (optional — remove if you want all)
    // filter.isActive = true;

    const slots = await AppointmentSlot.find(filter)
      .sort({ date: 1, startTime24: 1 })
      .populate(
        "doctorId",
        "name email phone specialization qualification experience address consultationFee status"
      );

    return res.status(200).json({
      success: true,
      message: "Doctor slots fetched successfully",
      count: slots.length,
      doctorId,
      slots,
    });
  } catch (error) {
    console.error("Error fetching slots by doctorId:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch doctor slots",
      error: error.message,
    });
  }
});

router.put("/updatecharges/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { medicineTotal, labTotal } = req.body;

    if (medicineTotal === undefined && labTotal === undefined) {
      return res.status(400).json({
        success: false,
        message: "At least one of medicineTotal or labTotal is required",
      });
    }

    // Validate
    let newMedicineTotal;
    if (medicineTotal !== undefined && medicineTotal !== null) {
      newMedicineTotal = Number(medicineTotal);
      if (isNaN(newMedicineTotal) || newMedicineTotal < 0) {
        return res.status(400).json({
          success: false,
          message: "medicineTotal must be a valid non-negative number",
        });
      }
    }

    let newLabTotal;
    if (labTotal !== undefined && labTotal !== null) {
      newLabTotal = Number(labTotal);
      if (isNaN(newLabTotal) || newLabTotal < 0) {
        return res.status(400).json({
          success: false,
          message: "labTotal must be a valid non-negative number",
        });
      }
    }

    const booking = await Appointment.findById(id);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found",
      });
    }

    // Final lab/medicine values (new or existing)
    const finalMedicineTotal =
      newMedicineTotal !== undefined
        ? newMedicineTotal
        : Number(booking.medicineTotal) || 0;

    const finalLabTotal =
      newLabTotal !== undefined
        ? newLabTotal
        : Number(booking.labTotal) || 0;

    // ============================================================
    // ✅ CALCULATE EVERYTHING HERE (bypass middleware)
    // ============================================================
    const servicesTotal = Array.isArray(booking.services)
      ? booking.services.reduce((sum, s) => sum + (Number(s.price) || 0), 0)
      : 0;

    // ✅ Subtotal = services + lab + medicine
    const subtotal = servicesTotal + finalLabTotal + finalMedicineTotal;

    // ✅ Commission on subtotal
    const commissionPercent = parseFloat(booking.referralCommission) || 0;
    const commissionAmount = (subtotal * commissionPercent) / 100;

    // ✅ Discount
    const discountAmount = Number(booking.discount) || 0;

    // ✅ Final = subtotal - commission - discount
    const finalPayable = Math.max(
      0,
      subtotal - commissionAmount - discountAmount
    );

    // ✅ Payment status
    const currentPaid = Number(booking.amountPaid) || 0;
    let finalAmountPaid = currentPaid;
    let finalBalanceAmount = Math.max(0, finalPayable - currentPaid);
    let finalPaymentStatus = "Pending";

    if (finalBalanceAmount <= 0 && finalAmountPaid > 0) {
      finalPaymentStatus = "Paid";
      finalAmountPaid = finalPayable;
      finalBalanceAmount = 0;
    } else if (finalAmountPaid > 0 && finalBalanceAmount > 0) {
      finalPaymentStatus = "Partial";
    } else if (finalAmountPaid === 0) {
      finalPaymentStatus = booking.paymentStatus === "Due" ? "Due" : "Pending";
    }

    // ============================================================
    // ✅ FORCE OVERRIDE — bypass pre-save middleware
    // ============================================================
    await Appointment.updateOne(
      { _id: id },
      {
        $set: {
          medicineTotal: finalMedicineTotal,
          labTotal: finalLabTotal,
          servicesTotal,
          subtotal,
          commissionAmount,
          discount: discountAmount,
          finalPayable,
          finalPayableAmount: finalPayable,
          grandTotal: finalPayable,
          totalAmount: finalPayable,
          totalFee: finalPayable,
          amountPaid: finalAmountPaid,
          balanceAmount: finalBalanceAmount,
          partialAmount: finalAmountPaid,
          paymentStatus: finalPaymentStatus,
        },
      }
    );

    // ============================================================
    // ✅ FETCH FRESH DOCUMENT
    // ============================================================
    const updated = await Appointment.findById(id);

    console.log("✅ Charges updated:", {
      servicesTotal,
      labTotal: finalLabTotal,
      medicineTotal: finalMedicineTotal,
      subtotal,
      discount: discountAmount,
      finalPayable,
      amountPaid: finalAmountPaid,
      balanceAmount: finalBalanceAmount,
      paymentStatus: finalPaymentStatus,
    });

    return res.status(200).json({
      success: true,
      message: `Charges updated. New total: ₹${updated.grandTotal}`,
      data: {
        _id: updated._id,
        medicineTotal: updated.medicineTotal,
        labTotal: updated.labTotal,
        servicesTotal: updated.servicesTotal,
        subtotal: updated.subtotal,
        totalAmount: updated.totalAmount,
        grandTotal: updated.grandTotal,
        commissionAmount: updated.commissionAmount,
        discount: updated.discount,
        finalPayable: updated.finalPayable,
        finalPayableAmount: updated.finalPayableAmount,
        amountPaid: updated.amountPaid,
        balanceAmount: updated.balanceAmount,
        paymentStatus: updated.paymentStatus,
        patientName: updated.patientName,
      },
    });
  } catch (error) {
    console.error("❌ Error updating charges:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to update charges",
    });
  }
});


// =====================================================================
//  GET /appointment-slots/getallbookings
//  ✅ Server-side PAGINATION (fast)  +  calculations bilkul pehle jaise
//
//  👉 Apni routes file me purana  router.get("/getallbookings", ...)  poora hata ke
//     YE POORA BLOCK paste karo (helpers + route dono).  `Appointment` model us file me
//     pehle se import hona chahiye (purane route me bhi wahi use ho raha tha).
//
//  Modes (query params se):
//    ?options=true            -> dropdown options (Doctors / Referred By / Booked By) - light
//    ?summary=true + filters  -> cards ke stats + category revenue (poore filtered set pe)
//    ?page=1&limit=10 + filters (+ narrow=1)  -> sirf ek PAGE ki bookings + pagination
//    ?unpaged=true + filters  -> saari bookings (CSV export / calculation popup / doctor login)
//    (koi param nahi)         -> OLD behaviour: saari bookings + stats  (dusre pages ke liye safe)
// =====================================================================
// ---------- fields jo stats / filters ko chahiye (baaki heavy fields nahi uthate) ----------



const GB_PROJECTION =
  "isActive paymentStatus paymentType amountPaid categoryPayment services serviceItems " +
  "labItems medicineItems reviews labTotal medicineTotal finalPayable finalPayableAmount " +
  "grandTotal totalAmount subtotal commissionAmount discount";

const gbEscape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---------- service classification (same as before) ----------
// ✅ Service ka net amount (per-service discount ke baad) — frontend ke svcNetPrice jaisa
const gbSvcNet = (s) => {
  const price = Number(s?.price) || 0;
  const d = Number(s?.discount) || 0;
  const disc = s?.discountType === "%" ? (price * d) / 100 : d;
  return Math.max(0, price - disc);
};

// item me kitna paisa mila: Paid => poora price, Partial => paidAmount (price se cap)
const gbItemNet = (item) => {
  const price = Number(item?.price) || 0;
  const d = Number(item?.discount) || 0;
  const disc = item?.discountType === "%" ? (price * d) / 100 : d;
  return Math.max(0, price - disc);
};
const gbItemPaid = (item) => {
  const net = gbItemNet(item);
  if ((item?.paymentStatus || "").toLowerCase() === "paid") return net;
  return Math.min(Number(item?.paidAmount) || 0, net);
};

const gbClassifyService = (svc) => {
  if (!svc) return "clinic";
  const cat = (svc.category || svc.serviceCategory || svc.type || "").toString().toLowerCase();
  const name = (svc.name || "").toString().toLowerCase();
  if (cat.includes("pharm") || cat.includes("medic") || name.includes("pharm") || name.includes("medic")) return "pharmacy";
  if (cat.includes("lab") || cat.includes("test") || cat.includes("diagnos") || name.includes("lab") || name.includes("test")) return "lab";
  return "clinic";
};

// ---------- AUTO MIGRATION (same logic, sync version) ----------
const gbMigrateCategoryPayment = (booking) => {
  const cp = booking.categoryPayment;
  const allZero =
    !cp ||
    ((!cp.clinic?.paidAmount || cp.clinic.paidAmount === 0) &&
      (!cp.lab?.paidAmount || cp.lab.paidAmount === 0) &&
      (!cp.pharmacy?.paidAmount || cp.pharmacy.paidAmount === 0));

  const ps = booking.paymentStatus;
  const amountPaid = Number(booking.amountPaid) || 0;

  if (!allZero) return null;
  if (ps !== "Paid" && ps !== "Partial") return null;
  if (amountPaid <= 0 && ps !== "Paid") return null;

  const services =
    Array.isArray(booking.services) && booking.services.length > 0
      ? booking.services
      : Array.isArray(booking.serviceItems)
        ? booking.serviceItems
        : [];

  let clinic = 0, lab = 0, pharmacy = 0;

  services.forEach((s) => {
    const cat = (s.category || "").toString().toLowerCase();
    const name = (s.name || "").toString().toLowerCase();
    let c = "clinic";
    if (cat.includes("pharm") || cat.includes("medic") || name.includes("pharm") || name.includes("medic")) c = "pharmacy";
    else if (cat.includes("lab") || cat.includes("test") || name.includes("lab") || name.includes("test")) c = "lab";
    const price = gbSvcNet(s);
    if (c === "lab") lab += price;
    else if (c === "pharmacy") pharmacy += price;
    else clinic += price;
  });

  lab += Number(booking.labTotal) || 0;
  pharmacy += Number(booking.medicineTotal) || 0;

  if (clinic === 0 && lab === 0 && pharmacy === 0) {
    clinic = Number(booking.finalPayable) || Number(booking.totalAmount) || 0;
  }

  if (ps === "Paid") {
    return { clinic: { paidAmount: clinic }, lab: { paidAmount: lab }, pharmacy: { paidAmount: pharmacy } };
  }

  let remaining = amountPaid;
  const allocate = (amt) => {
    if (amt <= 0) return 0;
    const give = Math.min(remaining, amt);
    remaining -= give;
    return give;
  };
  return {
    clinic: { paidAmount: allocate(clinic) },
    lab: { paidAmount: allocate(lab) },
    pharmacy: { paidAmount: allocate(pharmacy) },
  };
};

// docs me migration in-memory lagao + DB me background me save (response ko block nahi karta)
const gbApplyMigration = (docs) => {
  const ops = [];
  for (const b of docs) {
    const ncp = gbMigrateCategoryPayment(b);
    if (ncp) {
      b.categoryPayment = ncp;
      ops.push({ updateOne: { filter: { _id: b._id }, update: { $set: { categoryPayment: ncp } } } });
    }
  }
  if (ops.length > 0) {
    Appointment.bulkWrite(ops, { ordered: false }).catch((err) =>
      console.error("Category payment migration error:", err.message)
    );
  }
};

// ---------- review services jodke final amounts / status (same as before) ----------
const gbDerive = (b) => {
  const reviewsArray = Array.isArray(b.reviews) ? b.reviews : [];
  const reviewServicesTotal = reviewsArray.reduce((sum, r) => sum + (Number(r.price) || 0), 0);

  const servicesArray = Array.isArray(b.services) ? b.services : [];
  const servicesTotal = servicesArray.reduce((sum, s) => sum + gbSvcNet(s), 0);

  const originalFinalPayable =
    Number(b.finalPayable) || Number(b.finalPayableAmount) || Number(b.grandTotal) ||
    Number(b.totalAmount) || servicesTotal || 0;

  const newFinalPayable = originalFinalPayable + reviewServicesTotal;
  const newTotalAmount = Number(b.totalAmount || 0) + reviewServicesTotal;
  const newGrandTotal = Number(b.grandTotal || 0) + reviewServicesTotal;
  const newSubtotal = Number(b.subtotal || 0) + reviewServicesTotal;

  const labItemsArr = Array.isArray(b.labItems) ? b.labItems : [];
  const medItemsArr = Array.isArray(b.medicineItems) ? b.medicineItems : [];
  const hasLabItems = labItemsArr.length > 0;
  const hasMedItems = medItemsArr.length > 0;

  let amountPaid = Number(b.amountPaid) || 0;

  if (hasLabItems || hasMedItems) {
    const cp = b.categoryPayment || {};
    const clinicPaid = Number(cp.clinic?.paidAmount) || 0;
    const labPaid = hasLabItems
      ? labItemsArr.reduce((sum, item) => sum + gbItemPaid(item), 0)
      : (Number(cp.lab?.paidAmount) || 0);
    const pharmacyPaid = hasMedItems
      ? medItemsArr.reduce((sum, item) => sum + gbItemPaid(item), 0)
      : (Number(cp.pharmacy?.paidAmount) || 0);
    amountPaid = clinicPaid + labPaid + pharmacyPaid;
  }

  const newBalanceAmount = Math.max(0, newFinalPayable - amountPaid);

  let newPaymentStatus = b.paymentStatus || "Pending";
  if (newFinalPayable > 0 && amountPaid >= newFinalPayable - 0.5) {
    newPaymentStatus = "Paid";
  } else if (amountPaid > 0 && amountPaid < newFinalPayable) {
    newPaymentStatus = "Partial";
  } else if (amountPaid === 0 && newFinalPayable > 0) {
    newPaymentStatus = b.paymentStatus === "Due" ? "Due" : "Pending";
  }

  return {
    reviewServicesTotal, originalFinalPayable, newFinalPayable, newTotalAmount,
    newGrandTotal, newSubtotal, amountPaid, newBalanceAmount, newPaymentStatus,
  };
};

// ✅ NEW: ek booking ka total discount (services + lab items + medicine items + booking discount) — ₹ ya % dono
const gbBookingDiscount = (b) => {
  const of = (item) => Math.max(0, (Number(item?.price) || 0) - gbItemNet(item));
  const baseServices =
    (Array.isArray(b.services) && b.services.length > 0 && b.services) ||
    (Array.isArray(b.serviceItems) && b.serviceItems.length > 0 && b.serviceItems) ||
    [];
  const labs = Array.isArray(b.labItems) ? b.labItems : [];
  const meds = Array.isArray(b.medicineItems) ? b.medicineItems : [];
  return Math.round(
    baseServices.reduce((sum, s) => sum + of(s), 0) +
    labs.reduce((sum, i) => sum + of(i), 0) +
    meds.reduce((sum, i) => sum + of(i), 0) +
    (Number(b.discount) || 0)
  );
};

const gbTransformRow = (b) => {
  const d = gbDerive(b);
  return {
    ...b,
    totalDiscount: gbBookingDiscount(b), // ✅ NEW (har booking me)
    addedBy: b.addedBy || { name: "N/A", empId: "" },
    _originalFinalPayable: d.originalFinalPayable,
    _reviewServicesTotal: d.reviewServicesTotal,
    finalPayable: d.newFinalPayable,
    finalPayableAmount: d.newFinalPayable,
    grandTotal: d.newGrandTotal,
    totalAmount: d.newTotalAmount,
    subtotal: d.newSubtotal,
    amountPaid: d.amountPaid,
    balanceAmount: d.newBalanceAmount,
    paymentStatus: d.newPaymentStatus,
    reviewServicesTotal: d.reviewServicesTotal,
  };
};

// ---------- revenueCategory filter (same as before) ----------
const gbMatchesRevenueCategory = (b, revenueCategory) => {
  const baseServices =
    (Array.isArray(b.services) && b.services.length > 0 && b.services) ||
    (Array.isArray(b.serviceItems) && b.serviceItems.length > 0 && b.serviceItems) ||
    [];
  const reviewServices = Array.isArray(b.reviews) ? b.reviews : [];
  const allServices = [
    ...baseServices.map((s) => ({ ...s, isReviewService: false })),
    ...reviewServices.map((r) => ({ ...r, isReviewService: true, category: "clinic" })),
  ];

  let hasClinic = false, hasLab = false, hasPharmacy = false;

  allServices.forEach((s) => {
    const cat = s.isReviewService ? "clinic" : gbClassifyService(s);
    const price = Number(s.price) || 0;
    if (price <= 0) return;
    if (cat === "lab") hasLab = true;
    else if (cat === "pharmacy") hasPharmacy = true;
    else hasClinic = true;
  });

  if (Number(b.medicineTotal) > 0) hasPharmacy = true;
  if (Number(b.labTotal) > 0) hasLab = true;
  if (Array.isArray(b.labItems) && b.labItems.length > 0) hasLab = true;
  if (Array.isArray(b.medicineItems) && b.medicineItems.length > 0) hasPharmacy = true;

  if (revenueCategory === "clinic") return hasClinic;
  if (revenueCategory === "lab") return hasLab;
  if (revenueCategory === "pharmacy") return hasPharmacy;
  return true;
};

// ---------- MONGO QUERY ----------
// narrow=false -> stats / purane behaviour (search = bade fields me)
// narrow=true  -> table rows (search sirf Name/Phone/PID, + active / addedBy / referredBy)
const gbBuildQuery = (q, narrow) => {
  const m = { isActive: { $ne: false } };
  if (q.clientId) m.clientId = String(q.clientId).trim().toUpperCase();
  const {
    apptFrom, apptTo, regFrom, regTo, month, doctor, paymentType, paymentStatus,
    bookingType, search, timeFilter, phone,
  } = q;

  if (timeFilter && timeFilter !== "All" && !apptFrom && !apptTo && !month) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const pad = (n) => String(n).padStart(2, "0");
    const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    let from = null, to = null;

    if (timeFilter === "today") {
      from = fmt(today); to = from;
    } else if (timeFilter === "yesterday") {
      const y = new Date(today); y.setDate(y.getDate() - 1);
      from = fmt(y); to = from;
    } else if (timeFilter === "thisWeek") {
      const dow = today.getDay();
      const diff = dow === 0 ? 6 : dow - 1;
      const monday = new Date(today); monday.setDate(monday.getDate() - diff);
      from = fmt(monday); to = fmt(today);
    } else if (timeFilter === "thisMonth") {
      from = fmt(new Date(today.getFullYear(), today.getMonth(), 1));
      to = fmt(new Date(today.getFullYear(), today.getMonth() + 1, 0));
    } else if (timeFilter === "lastMonth") {
      from = fmt(new Date(today.getFullYear(), today.getMonth() - 1, 1));
      to = fmt(new Date(today.getFullYear(), today.getMonth(), 0));
    } else if (timeFilter === "thisYear") {
      from = fmt(new Date(today.getFullYear(), 0, 1));
      to = fmt(new Date(today.getFullYear(), 11, 31));
    }
    if (from && to) m.appointmentDate = { $gte: from, $lte: to };
  }

  if (apptFrom || apptTo) {
    const f = {};
    if (apptFrom) f.$gte = apptFrom;
    if (apptTo) f.$lte = apptTo;
    m.appointmentDate = f;
  }

  if (regFrom || regTo) {
    const f = {};
    if (regFrom) { const d = new Date(regFrom); d.setHours(0, 0, 0, 0); f.$gte = d; }
    if (regTo) { const d = new Date(regTo); d.setHours(23, 59, 59, 999); f.$lte = d; }
    m.createdAt = f;
  }

  if (month && !apptFrom && !apptTo && (!timeFilter || timeFilter === "All")) {
    m.appointmentDate = new RegExp(`^${gbEscape(month)}`);
  }

  if (doctor && doctor !== "All") m["slotDetails.doctorName"] = doctor;
  if (paymentType && paymentType !== "All") m.paymentType = String(paymentType).toLowerCase();
  if (q.doctorId && q.doctorId !== "All") m["slotDetails.doctorId"] = String(q.doctorId).trim();
  if (paymentStatus && paymentStatus !== "All") m.paymentStatus = paymentStatus;

  if (bookingType && bookingType !== "All") {
    if (bookingType === "Walk-In") m.isOP = true;
    else if (bookingType === "Online") m.isOP = { $ne: true };
  } else if (q.opOnly === "1" || q.opOnly === "true") {
    // ✅ OP Management: cards + table dono sirf isOP:true bookings ke hisaab se
    m.isOP = true;
  }

  if (phone) m.patientPhone = String(phone);

  if (search && String(search).trim()) {
    const rx = new RegExp(gbEscape(String(search).trim()), "i");
    if (narrow) {
      // table me wahi dikhta hai jo Name / Phone / PID se match ho
      m.$or = [{ patientName: rx }, { patientPhone: rx }, { customPID: rx }];
    } else {
      m.$or = [
        { patientName: rx }, { patientPhone: rx }, { purpose: rx }, { customPID: rx },
        { bookingType: rx }, { doctorName: rx }, { referredByCustomer: rx },
        { referredByDoctor: rx }, { referredBy: rx },
      ];
    }
  }

  if (narrow) {
    if (q.active === "inactive") m.isActive = { $in: [] }; // inactive bookings is list me aate hi nahi
    if (q.addedBy && q.addedBy !== "All") {
      const raw = String(q.addedBy);
      const idx = raw.lastIndexOf("::");
      if (idx > -1) {
        m["addedBy.name"] = raw.slice(0, idx);
        m["addedBy.empId"] = raw.slice(idx + 2);
      } else {
        m["addedBy.name"] = raw;
        m.$and = (m.$and || []).concat([
          { $or: [{ "addedBy.empId": { $exists: false } }, { "addedBy.empId": null }, { "addedBy.empId": "" }] },
        ]);
      }
    }
    if (q.referredBy && q.referredBy !== "All") {
      const raw = String(q.referredBy);
      if (raw.startsWith("customer::")) m.referredByCustomer = raw.slice("customer::".length);
      else if (raw.startsWith("doctor::")) m.referredByDoctor = raw.slice("doctor::".length);
    }
  }

  return m;
};

// ---------- FRONTEND jaisa normalize + category revenue (cards ke liye, same-to-same) ----------
const gbNormalizePaymentMode = (mode) => {
  let m = String(mode || "").trim().toLowerCase();
  if (m === "wallet") return "online";
  if (m === "card" || m === "credit card" || m === "debit card" || m === "creditcard" || m === "debitcard" || m.includes("card")) return "online";
  if (m === "cash") return "cash";
  if (m === "online") return "online";
  if (m === "insurance") return "insurance";
  return "";
};

const gbAddToRevenueBucket = (bucket, mode, amount) => {
  if (!amount || amount <= 0) return;
  const m = gbNormalizePaymentMode(mode);
  if (m === "cash") bucket.cash += amount;
  else if (m === "online") bucket.online += amount;
  else if (m === "insurance") bucket.insurance += amount;
};

const gbGetBookingServices = (booking) => {
  if (!booking) return [];
  const fromServiceItems = Array.isArray(booking.serviceItems) && booking.serviceItems.length > 0 ? booking.serviceItems : null;
  const fromServices = Array.isArray(booking.services) && booking.services.length > 0 ? booking.services : null;
  const arr = fromServiceItems || fromServices || [];

  const baseServices = arr.map((s) => {
    const rawStatus = s.paymentStatus || booking.paymentStatus || "Due";
    const normalizedStatus = rawStatus === "Pending" ? "Due" : rawStatus;
    return {
      name: s.name || "Service",
      price: Number(s.price) || 0,
      discount: Number(s.discount) || 0,
      discountType: s.discountType || "₹",
      paidAmount: Number(s.paidAmount) || 0,
      category: s.category || s.serviceCategory || s.type || "",
      paymentStatus: normalizedStatus,
      paymentMode: s.paymentMode || "N/A",
      isReviewService: false,
    };
  });

  const reviewServices = Array.isArray(booking?.reviews)
    ? booking.reviews.map((r) => {
      const rawStatus = booking.paymentStatus || "Due";
      const normalizedStatus = rawStatus === "Pending" ? "Due" : rawStatus;
      return {
        name: r.name || "Review Service",
        price: Number(r.price) || 0,
        category: "clinic",
        paymentStatus: normalizedStatus,
        paymentMode: r.paymentMode || "",
        isReviewService: true,
      };
    })
    : [];

  return [...baseServices, ...reviewServices];
};

const gbGetAmountBreakdown = (booking) => {
  const services = gbGetBookingServices(booking);
  let clinic = 0, lab = 0, pharmacy = 0;

  services.forEach((s) => {
    const cat = gbClassifyService(s);
    const price = gbSvcNet(s);
    if (s.isReviewService) clinic += price;
    else if (cat === "lab") lab += price;
    else if (cat === "pharmacy") pharmacy += price;
    else clinic += price;
  });

  pharmacy += Number(booking?.medicineTotal) || 0;
  lab += Number(booking?.labTotal) || 0;

  if (clinic + lab + pharmacy === 0) {
    clinic =
      Number(booking.finalPayable) || Number(booking.finalPayableAmount) ||
      Number(booking.grandTotal) || Number(booking.totalAmount) || 0;
  }
  return { clinic, lab, pharmacy };
};

const gbGetCategoryStatuses = (booking) => {
  const breakdown = gbGetAmountBreakdown(booking);
  const categories = ["clinic", "lab", "pharmacy"];
  const stored = booking?.categoryPayment || {};
  const result = {};
  const bookingPaid = booking?.paymentStatus === "Paid";

  categories.forEach((cat) => {
    const amt = Number(breakdown?.[cat]) || 0;
    if (amt <= 0) { result[cat] = "Empty"; return; }

    let paidAmt = 0;
    let hasExplicit = false;

    if (cat === "clinic") {
      const rawSvcList = Array.isArray(booking?.serviceItems) && booking.serviceItems.length > 0
        ? booking.serviceItems
        : (Array.isArray(booking?.services) ? booking.services : []);
      const clinicItems = rawSvcList.filter((s) => !s.isReviewService && gbClassifyService(s) === "clinic");
      hasExplicit = clinicItems.some((s) => {
        const m = (s.paymentMode || "").toString().trim().toLowerCase();
        return m && m !== "n/a";
      });
      if (hasExplicit && clinicItems.length > 0) {
        paidAmt = clinicItems.reduce((sum, item) => sum + ((item.paymentStatus || "").toLowerCase() === "paid" ? gbSvcNet(item) : 0), 0);
      } else {
        paidAmt = Number(stored?.clinic?.paidAmount) || 0;
      }
    } else if (cat === "lab" && Array.isArray(booking?.labItems) && booking.labItems.length > 0) {
      hasExplicit = booking.labItems.some((item) => {
        const m = (item.paymentMode || "").toString().trim().toLowerCase();
        return m && m !== "n/a";
      });
      if (hasExplicit) {
        paidAmt = booking.labItems.reduce((sum, item) => sum + gbItemPaid(item), 0);
      } else {
        paidAmt = Number(stored?.lab?.paidAmount) || 0;
      }
    } else if (cat === "pharmacy" && Array.isArray(booking?.medicineItems) && booking.medicineItems.length > 0) {
      hasExplicit = booking.medicineItems.some((item) => {
        const m = (item.paymentMode || "").toString().trim().toLowerCase();
        return m && m !== "n/a";
      });
      if (hasExplicit) {
        paidAmt = booking.medicineItems.reduce((sum, item) => sum + gbItemPaid(item), 0);
      } else {
        paidAmt = Number(stored?.pharmacy?.paidAmount) || 0;
      }
    } else {
      paidAmt = Number(stored?.[cat]?.paidAmount) || 0;
    }

    if (!hasExplicit && bookingPaid && paidAmt <= 0 && amt > 0) paidAmt = amt;

    if (paidAmt >= amt - 0.5) result[cat] = "Paid";
    else if (paidAmt > 0) result[cat] = "Partial";
    else result[cat] = "Due";
  });

  return result;
};

// raw DB booking -> wahi shape jo frontend ka transform banata tha (sirf calculation ke fields)
const gbToClientShape = (b, d) => {
  const bookRawPS = d.newPaymentStatus;
  const rawServices =
    (Array.isArray(b.services) && b.services.length > 0 && b.services) ||
    (Array.isArray(b.serviceItems) && b.serviceItems.length > 0 && b.serviceItems) ||
    [];

  const normalizedServices = rawServices.map((s) => {
    const rawSvcPS = s.paymentStatus;
    const fallback = rawSvcPS
      ? (rawSvcPS === "Pending" ? "Due" : rawSvcPS)
      : (bookRawPS ? (bookRawPS === "Pending" ? "Due" : bookRawPS) : "Due");
    return {
      name: s.name || "Service",
      price: Number(s.price) || 0,
      discount: Number(s.discount) || 0,
      discountType: s.discountType || "₹",
      paidAmount: Number(s.paidAmount) || 0,
      transactionId: s.transactionId || "",
      category: s.category || s.serviceCategory || s.type || "",
      paymentStatus: fallback,
      paymentMode: s.paymentMode || "N/A",
    };
  });

  const mapItems = (arr, cat, defName) =>
    Array.isArray(arr)
      ? arr.map((item) => ({
        name: item.name || defName,
        price: Number(item.price) || 0,
        discount: Number(item.discount) || 0,
        discountType: item.discountType === "%" ? "%" : "₹",
        paidAmount: Number(item.paidAmount) || 0,
        dueAmount: Number(item.dueAmount) || 0,
        category: cat,
        paymentMode: item.paymentMode || "",
        paymentStatus: item.paymentStatus || "Due",
      }))
      : [];

  const servicesTotal = normalizedServices.reduce((sum, s) => sum + gbSvcNet(s), 0);
  const subtotal = Number(d.newSubtotal) || servicesTotal;
  const commissionAmount = Number(b.commissionAmount) || 0;
  const discount = Number(b.discount) || 0;
  const finalPayable =
    Number(d.newFinalPayable) || Number(d.newFinalPayable) || Number(d.newGrandTotal) ||
    Number(d.newTotalAmount) || (subtotal - commissionAmount - discount) || 0;
  const totalAmount = Number(d.newTotalAmount) || Number(d.newGrandTotal) || finalPayable;

  return {
    serviceItems: normalizedServices,
    services: normalizedServices,
    labItems: mapItems(b.labItems, "lab", "Lab Test"),
    medicineItems: mapItems(b.medicineItems, "pharmacy", "Medicine"),
    categoryPayment: b.categoryPayment || null,
    paymentStatus: bookRawPS === "Pending" ? "Due" : bookRawPS,
    paymentType: b.paymentType || "",
    medicineTotal: Number(b.medicineTotal) || 0,
    labTotal: Number(b.labTotal) || 0,
    reviews: Array.isArray(b.reviews) ? b.reviews : [],
    finalPayable,
    finalPayableAmount: finalPayable,
    totalAmount,
    grandTotal: totalAmount,
  };
};

// frontend ke `categoryRevenue` useMemo ka same logic (ek booking ke liye)
const gbAccumulateCategoryRevenue = (result, booking) => {
  const bd = gbGetAmountBreakdown(booking);

  if (bd.clinic > 0) {
    result.clinic.total += bd.clinic;
    result.clinic.footFall += 1;

    const catStatuses = gbGetCategoryStatuses(booking);
    const clinicStatus = catStatuses.clinic;
    const fallbackMode = (booking.paymentType || "cash").toLowerCase();

    const rawSvcList = Array.isArray(booking.serviceItems) && booking.serviceItems.length > 0
      ? booking.serviceItems
      : (Array.isArray(booking.services) ? booking.services : []);
    const clinicItems = rawSvcList.filter((s) => gbClassifyService(s) === "clinic");
    const hasPerItemMode = clinicItems.some((s) => {
      const m = (s.paymentMode || "").toString().trim().toLowerCase();
      return m && m !== "n/a";
    });
    if (clinicStatus === "Paid" || clinicStatus === "Partial") {
      let clinicPaidDistributed = 0;
      const clinicPaidTotal = clinicStatus === "Paid"
        ? bd.clinic
        : (Number(booking?.categoryPayment?.clinic?.paidAmount) || 0);
      if (hasPerItemMode && clinicItems.length > 0) {
        clinicItems.forEach((item) => {
          const isPaid = (item.paymentStatus || "").toLowerCase() === "paid";
          if (!isPaid) return;
          const amt = gbSvcNet(item);
          gbAddToRevenueBucket(result.clinic, item.paymentMode, amt);
          clinicPaidDistributed += amt;
        });
      }
      const remaining = Math.max(0, clinicPaidTotal - clinicPaidDistributed);
      if (remaining > 0) gbAddToRevenueBucket(result.clinic, fallbackMode, remaining);
      result.clinic.due += Math.max(0, bd.clinic - clinicPaidTotal);
    } else {
      result.clinic.due += bd.clinic;
    }
  }

  const doItemsCategory = (cat, itemsArr, amount) => {
    if (!(amount > 0)) return;
    const bucket = result[cat];
    bucket.total += amount;
    bucket.footFall += 1;

    const items = Array.isArray(itemsArr) ? itemsArr : [];
    let hasExplicitDue = false;

    if (items.length > 0) {
      items.forEach((item) => {
        const netAmt = gbItemNet(item);
        if (netAmt <= 0) return;
        const paidAmt = Number(item.paidAmount) || 0;
        const itemDue = Number(item.dueAmount) || 0;

        if (item.dueAmount !== undefined) hasExplicitDue = true;

        const fallbackMode = (booking.paymentType || "cash").toLowerCase();
        if (paidAmt > 0) {
          const m = gbNormalizePaymentMode(item.paymentMode);
          if (m) gbAddToRevenueBucket(bucket, item.paymentMode, paidAmt);
          else gbAddToRevenueBucket(bucket, fallbackMode, paidAmt);
        }
        if (itemDue > 0) bucket.due += itemDue;
      });
    }

    if (!hasExplicitDue) {
      const st = gbGetCategoryStatuses(booking)[cat];
      const mode = (booking.paymentType || "cash").toLowerCase();
      const addMode = (v) => {
        if (mode === "cash") bucket.cash += v;
        else if (mode === "online") bucket.online += v;
        else if (mode === "card") bucket.card += v;
        else if (mode === "insurance") bucket.insurance += v;
      };
      if (st === "Paid") {
        addMode(amount);
      } else if (st === "Partial") {
        const paid = Number(booking?.categoryPayment?.[cat]?.paidAmount) || 0;
        addMode(paid);
        bucket.due += Math.max(0, amount - paid);
      } else {
        bucket.due += amount;
      }
    }
  };

  doItemsCategory("lab", booking.labItems, bd.lab);
  doItemsCategory("pharmacy", booking.medicineItems, bd.pharmacy);
};

// ---------- STATS + CATEGORY BREAKDOWN + CATEGORY REVENUE (poore filtered set pe) ----------
const gbSummarize = (docs) => {
  const stats = {
    totalPatients: docs.length,
    active: 0, inactive: 0, paid: 0, partial: 0, pending: 0, due: 0, totalRevenue: 0,
    // ✅ NEW: cards ke liye clinic/lab/pharmacy wise counts (kis source se booking aayi)
    categorySplit: {
      total: { clinic: 0, lab: 0, pharmacy: 0 },
      active: { clinic: 0, lab: 0, pharmacy: 0 },
      inactive: { clinic: 0, lab: 0, pharmacy: 0 },
      paid: { clinic: 0, lab: 0, pharmacy: 0 },
      partial: { clinic: 0, lab: 0, pharmacy: 0 },
      due: { clinic: 0, lab: 0, pharmacy: 0 },
    },
    totalDiscount: 0, // ✅ NEW: sabhi discounts ka total (services + lab items + medicine items + booking discount)
    revenueBreakdown: {
      clinicRevenue: 0, labRevenue: 0, pharmacyRevenue: 0,
      cashCollected: 0, onlineCollected: 0, cardCollected: 0, insuranceCollected: 0,
      totalCollected: 0, dueAmount: 0,
    },
  };

  const emptyCat = () => ({ total: 0, cash: 0, online: 0, card: 0, insurance: 0, due: 0, footFall: 0 });
  const categoryBreakdown = { clinic: emptyCat(), lab: emptyCat(), pharmacy: emptyCat() };
  const categoryRevenue = { clinic: emptyCat(), lab: emptyCat(), pharmacy: emptyCat() };

  const addToBucket = (bucket, mode, amount) => {
    if (!amount || amount <= 0) return;
    let m = String(mode || "").trim().toLowerCase();
    if (m === "wallet") m = "online";
    if (m === "card" || m === "credit card" || m === "debit card" || m === "creditcard" || m === "debitcard" || m.includes("card")) m = "online";
    if (m === "cash") bucket.cash += amount;
    else if (m === "online") bucket.online += amount;
    else if (m === "insurance") bucket.insurance += amount;
  };

  docs.forEach((b) => {
    const d = gbDerive(b);
    // client shape pehle (original status chahiye), phir stats ke liye transformed status set
    const clientShape = gbToClientShape(b, d);
    b.paymentStatus = d.newPaymentStatus;

    if (b.isActive === false) stats.inactive++; else stats.active++;

    const labItemsArr = Array.isArray(b.labItems) ? b.labItems : [];
    const medItemsArr = Array.isArray(b.medicineItems) ? b.medicineItems : [];
    const hasLabItems = labItemsArr.length > 0;
    const hasMedItems = medItemsArr.length > 0;

    const baseServices =
      (Array.isArray(b.services) && b.services.length > 0 && b.services) ||
      (Array.isArray(b.serviceItems) && b.serviceItems.length > 0 && b.serviceItems) ||
      [];

    // ✅ NEW: is booking ka total discount (sirf stats.totalDiscount ke liye, baaki calculation me koi change nahi)
    const gbDiscOf = (item) => Math.max(0, (Number(item?.price) || 0) - gbItemNet(item));
    stats.totalDiscount +=
      baseServices.reduce((sum, s) => sum + gbDiscOf(s), 0) +
      labItemsArr.reduce((sum, i) => sum + gbDiscOf(i), 0) +
      medItemsArr.reduce((sum, i) => sum + gbDiscOf(i), 0) +
      (Number(b.discount) || 0);

    let clinic = 0, lab = 0, pharmacy = 0;
    baseServices.forEach((s) => {
      const price = gbSvcNet(s);
      if (price <= 0) return;
      const cat = gbClassifyService(s);
      if (cat === "lab") lab += price;
      else if (cat === "pharmacy") pharmacy += price;
      else clinic += price;
    });

    if (hasLabItems) lab = labItemsArr.reduce((sum, item) => sum + gbItemNet(item), 0);
    else lab = Math.max(lab, Number(b.labTotal) || 0);

    if (hasMedItems) pharmacy = medItemsArr.reduce((sum, item) => sum + gbItemNet(item), 0);
    else pharmacy = Math.max(pharmacy, Number(b.medicineTotal) || 0);

    (Array.isArray(b.reviews) ? b.reviews : []).forEach((r) => { clinic += Number(r.price) || 0; });

    const cp = b.categoryPayment || {};
    const bookingMarkedPaid = (b.paymentStatus || "").toString().toLowerCase() === "paid";
    let clinicPaid = Number(cp.clinic?.paidAmount) || 0;
    if (bookingMarkedPaid && clinicPaid <= 0 && clinic > 0) clinicPaid = clinic;
    let labPaid = hasLabItems
      ? labItemsArr.reduce((sum, item) => sum + gbItemPaid(item), 0)
      : (Number(cp.lab?.paidAmount) || 0);
    let pharmacyPaid = hasMedItems
      ? medItemsArr.reduce((sum, item) => sum + gbItemPaid(item), 0)
      : (Number(cp.pharmacy?.paidAmount) || 0);
    // items nahi hain (sirf manual total) + booking Paid => UI jaisa full paid maano
    if (bookingMarkedPaid && !hasLabItems && labPaid <= 0 && lab > 0) labPaid = lab;
    if (bookingMarkedPaid && !hasMedItems && pharmacyPaid <= 0 && pharmacy > 0) pharmacyPaid = pharmacy;

    const clinicDue = Math.max(0, clinic - clinicPaid);
    const labDue = Math.max(0, lab - labPaid);
    const pharmacyDue = Math.max(0, pharmacy - pharmacyPaid);

    const paid = clinicPaid + labPaid + pharmacyPaid;
    const due = clinicDue + labDue + pharmacyDue;
    const finalPayableForStatus = clinic + lab + pharmacy;

    let effectiveStatus = (b.paymentStatus || "Pending").toString().toLowerCase();
    if (finalPayableForStatus > 0 && paid >= finalPayableForStatus - 0.5) effectiveStatus = "paid";
    else if (paid > 0 && paid < finalPayableForStatus) effectiveStatus = "partial";
    else if (paid === 0) effectiveStatus = "due";

    if (effectiveStatus === "paid") stats.paid++;
    else if (effectiveStatus === "partial") stats.partial++;
    else if (effectiveStatus === "due") stats.due++;
    else stats.pending++;

    // ✅ NEW: category-wise split (sirf wahi category jisme amount > 0)
    [["clinic", clinic, clinicPaid], ["lab", lab, labPaid], ["pharmacy", pharmacy, pharmacyPaid]].forEach(([cat, amt, pd]) => {
      if (!(amt > 0)) return;
      const sp = stats.categorySplit;
      sp.total[cat]++;
      if (b.isActive === false) sp.inactive[cat]++; else sp.active[cat]++;
      if (pd >= amt - 0.5) sp.paid[cat]++;
      else if (pd > 0) sp.partial[cat]++;
      else sp.due[cat]++;
    });

    if (clinic > 0) categoryBreakdown.clinic.footFall += 1;
    if (lab > 0) categoryBreakdown.lab.footFall += 1;
    if (pharmacy > 0) categoryBreakdown.pharmacy.footFall += 1;

    categoryBreakdown.clinic.total += clinic;
    categoryBreakdown.clinic.due += clinicDue;

    const fallbackMode = (b.paymentType || "cash").toString().toLowerCase();
    const clinicServicesForMode = baseServices.filter((s) => gbClassifyService(s) === "clinic");
    let clinicPaidDistributed = 0;

    if (clinicServicesForMode.length > 0 && clinicServicesForMode.some((s) => s.paymentMode && String(s.paymentMode).trim() !== "")) {
      clinicServicesForMode.forEach((svc) => {
        const isPaid = (svc.paymentStatus || "").toLowerCase() === "paid";
        if (!isPaid) return;
        const price = gbSvcNet(svc);
        addToBucket(categoryBreakdown.clinic, svc.paymentMode, price);
        clinicPaidDistributed += price;
      });
    }

    const clinicRemaining = Math.max(0, clinicPaid - clinicPaidDistributed);
    if (clinicRemaining > 0) addToBucket(categoryBreakdown.clinic, fallbackMode, clinicRemaining);

    categoryBreakdown.lab.total += lab;
    categoryBreakdown.lab.due += labDue;
    if (hasLabItems) {
      labItemsArr.forEach((item) => {
        const paidAmt = gbItemPaid(item);
        if (paidAmt <= 0) return;
        addToBucket(categoryBreakdown.lab, item.paymentMode || fallbackMode, paidAmt);
      });
    } else if (labPaid > 0) {
      addToBucket(categoryBreakdown.lab, fallbackMode, labPaid);
    }

    categoryBreakdown.pharmacy.total += pharmacy;
    categoryBreakdown.pharmacy.due += pharmacyDue;
    if (hasMedItems) {
      medItemsArr.forEach((item) => {
        const paidAmt = gbItemPaid(item);
        if (paidAmt <= 0) return;
        addToBucket(categoryBreakdown.pharmacy, item.paymentMode || fallbackMode, paidAmt);
      });
    } else if (pharmacyPaid > 0) {
      addToBucket(categoryBreakdown.pharmacy, fallbackMode, pharmacyPaid);
    }

    stats.revenueBreakdown.clinicRevenue += clinic;
    stats.revenueBreakdown.labRevenue += lab;
    stats.revenueBreakdown.pharmacyRevenue += pharmacy;
    stats.revenueBreakdown.totalCollected += paid;
    stats.revenueBreakdown.dueAmount += due;

    // 👇 cards me jo "category revenue" dikhta hai (frontend wala logic)
    gbAccumulateCategoryRevenue(categoryRevenue, clientShape);
  });

  ["clinic", "lab", "pharmacy"].forEach((cat) => {
    stats.revenueBreakdown.cashCollected += categoryBreakdown[cat].cash;
    stats.revenueBreakdown.onlineCollected += categoryBreakdown[cat].online;
    stats.revenueBreakdown.cardCollected += categoryBreakdown[cat].card;
    stats.revenueBreakdown.insuranceCollected += categoryBreakdown[cat].insurance;
  });
  stats.totalRevenue = stats.revenueBreakdown.totalCollected;
  stats.totalDiscount = Math.round(stats.totalDiscount);

  Object.keys(categoryBreakdown).forEach((cat) => {
    Object.keys(categoryBreakdown[cat]).forEach((k) => {
      if (k === "footFall") categoryBreakdown[cat][k] = Number(categoryBreakdown[cat][k]) || 0;
      else categoryBreakdown[cat][k] = Math.round(categoryBreakdown[cat][k]);
    });
  });

  // frontend ki tarah: card (online-only) aur grand totals
  categoryRevenue.clinic.card = 0;
  categoryRevenue.lab.card = 0;
  categoryRevenue.pharmacy.card = 0;
  categoryRevenue.grandTotal = categoryRevenue.clinic.total + categoryRevenue.lab.total + categoryRevenue.pharmacy.total;
  categoryRevenue.grandFootFall = categoryRevenue.clinic.footFall + categoryRevenue.lab.footFall + categoryRevenue.pharmacy.footFall;

  return { stats, categoryBreakdown, categoryRevenue };
};

// =====================================================================
//  ROUTE
// =====================================================================


router.get("/getallbookings", async (req, res) => {
  const t0 = Date.now();
  try {
    const q = req.query;
    const revenueCategory = q.revenueCategory && q.revenueCategory !== "All" ? q.revenueCategory : null;
    const SORT = { createdAt: -1, _id: -1 };

    // ───────────── 1) DROPDOWN OPTIONS (light) ─────────────
    if (q.options === "true") {
      const rows = await Appointment.find({ isActive: { $ne: false } })
        .select("slotDetails.doctorName slotDetails.doctorSpecialization doctorName doctorSpecialization referredByCustomer referredByDoctor addedBy.name addedBy.empId")
        .lean();

      const seen = new Map();
      for (const b of rows) {
        const s = b.slotDetails || {};
        const o = {
          doctorName: s.doctorName || b.doctorName || "",
          doctorSpecialization: s.doctorSpecialization || b.doctorSpecialization || "",
          referredByCustomer: b.referredByCustomer || "",
          referredByDoctor: b.referredByDoctor || "",
          addedBy: b.addedBy && b.addedBy.name ? { name: b.addedBy.name, empId: b.addedBy.empId || "" } : null,
        };
        const key = [o.doctorName, o.doctorSpecialization, o.referredByCustomer, o.referredByDoctor, o.addedBy ? o.addedBy.name + "::" + o.addedBy.empId : ""].join("|");
        if (!seen.has(key)) seen.set(key, o);
      }
      res.set("Server-Timing", `total;dur=${Date.now() - t0}`);
      return res.status(200).json({ success: true, options: Array.from(seen.values()) });
    }

    // ───────────── 2) SUMMARY (cards): poore filtered set ke stats ─────────────
    if (q.summary === "true") {
      let docs = await Appointment.find(gbBuildQuery(q, false)).select(GB_PROJECTION).lean();
      gbApplyMigration(docs);
      if (revenueCategory) docs = docs.filter((b) => gbMatchesRevenueCategory(b, revenueCategory));
      const out = gbSummarize(docs);
      res.set("Server-Timing", `total;dur=${Date.now() - t0}`);
      return res.status(200).json({ success: true, ...out, count: docs.length });
    }

    const narrow = q.narrow === "1" || q.narrow === "true";
    const rowsQuery = gbBuildQuery(q, narrow);
    const isPaged = q.page !== undefined || q.limit !== undefined;

    // ───────────── 3) PAGINATED ROWS ─────────────
    if (isPaged) {
      const limit = Math.min(200, Math.max(1, parseInt(q.limit, 10) || 10));
      const page = Math.max(1, parseInt(q.page, 10) || 1);
      const skip = (page - 1) * limit;

      let rows, total;
      if (!revenueCategory) {
        [rows, total] = await Promise.all([
          Appointment.find(rowsQuery).sort(SORT).skip(skip).limit(limit).populate("slotId").lean(),
          Appointment.countDocuments(rowsQuery),
        ]);
      } else {
        // revenue category JS me nikalti hai, isliye pehle light fields se IDs chhaanke phir page ke full docs
        const light = await Appointment.find(rowsQuery).select(GB_PROJECTION).sort(SORT).lean();
        const ids = [];
        for (const d of light) if (gbMatchesRevenueCategory(d, revenueCategory)) ids.push(d._id);
        total = ids.length;
        const pageIds = ids.slice(skip, skip + limit);
        const full = pageIds.length ? await Appointment.find({ _id: { $in: pageIds } }).populate("slotId").lean() : [];
        const map = new Map(full.map((d) => [String(d._id), d]));
        rows = pageIds.map((id) => map.get(String(id))).filter(Boolean);
      }

      gbApplyMigration(rows);
      const bookings = rows.map(gbTransformRow);
      const totalPages = Math.ceil(total / limit);
      const pageTotalDiscount = bookings.reduce((sum, x) => sum + (Number(x.totalDiscount) || 0), 0); // ✅ NEW

      res.set("Server-Timing", `total;dur=${Date.now() - t0}`);
      return res.status(200).json({
        success: true,
        message: "Bookings fetched successfully",
        pagination: {
          currentPage: page, pageSize: limit, totalRecords: total, totalPages,
          hasNextPage: page < totalPages, hasPrevPage: page > 1,
        },
        count: total,
        pageTotalDiscount, // ✅ NEW: is page ki bookings ke discount ka total
        bookings,
      });
    }

    // ───────────── 4) UNPAGED (export / popup / doctor login / purane callers) ─────────────
    const docs = await Appointment.find(rowsQuery).populate("slotId").sort(SORT).lean();
    gbApplyMigration(docs);

    let list = docs.map(gbTransformRow);
    let rawFiltered = docs;
    if (revenueCategory) {
      list = list.filter((b) => gbMatchesRevenueCategory(b, revenueCategory));
      rawFiltered = docs.filter((b) => gbMatchesRevenueCategory(b, revenueCategory));
    }

    if (q.unpaged === "true") {
      res.set("Server-Timing", `total;dur=${Date.now() - t0}`);
      return res.status(200).json({ success: true, count: list.length, bookings: list });
    }

    const { stats, categoryBreakdown, categoryRevenue } = gbSummarize(rawFiltered);
    res.set("Server-Timing", `total;dur=${Date.now() - t0}`);
    return res.status(200).json({
      success: true,
      message: "All bookings fetched successfully",
      stats,
      categoryBreakdown,
      categoryRevenue,
      count: list.length,
      timeFilter: q.timeFilter || "All",
      bookings: list,
    });
  } catch (error) {
    console.error("Error fetching all bookings:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch bookings",
      error: error.message,
    });
  }
});




// =====================================================================
//  GET /appointment-slots/getonlinebookings      (NAYI API — Online Appointments)
//  ✅ Sirf isOP:false (Online) bookings. Saare helpers + route isi file me (self-contained).
//
//  👉 Is file ko apni routes me paste/import karo. Upar ye pehle se hona chahiye:
//        const express = require("express");
//        const router = express.Router();
//        const Appointment = require("<tumhara Appointment model path>");
//     (module.exports = router; file ke end me tumhare existing setup ke hisaab se)
//
//  Modes (query params se):
//    ?options=true            -> dropdown options (Doctors / Referred By / Booked By)
//    ?summary=true + filters  -> cards ke stats + category revenue
//    ?page=1&limit=10 + filters (+ narrow=1) -> ek PAGE + pagination
//    ?unpaged=true + filters  -> saari online bookings (CSV export)
//    (koi param nahi)         -> saari online bookings + stats
//  Filters: apptFrom, apptTo, regFrom, regTo, month, doctor, paymentType, paymentStatus,
//           revenueCategory, search, phone, + (narrow=1) active, addedBy, referredBy
// =====================================================================

// ---------- fields jo stats / filters ko chahiye (baaki heavy fields nahi uthate) ----------
const OB_PROJECTION =
  "isActive paymentStatus paymentType amountPaid categoryPayment services serviceItems " +
  "labItems medicineItems reviews labTotal medicineTotal finalPayable finalPayableAmount " +
  "grandTotal totalAmount subtotal commissionAmount discount";

const obEscape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---------- service classification (same as before) ----------
// ✅ Service ka net amount (per-service discount ke baad) — frontend ke svcNetPrice jaisa
const obSvcNet = (s) => {
  const price = Number(s?.price) || 0;
  const d = Number(s?.discount) || 0;
  const disc = s?.discountType === "%" ? (price * d) / 100 : d;
  return Math.max(0, price - disc);
};

// item me kitna paisa mila: Paid => poora price, Partial => paidAmount (price se cap)
const obItemNet = (item) => {
  const price = Number(item?.price) || 0;
  const d = Number(item?.discount) || 0;
  const disc = item?.discountType === "%" ? (price * d) / 100 : d;
  return Math.max(0, price - disc);
};
const obItemPaid = (item) => {
  const net = obItemNet(item);
  if ((item?.paymentStatus || "").toLowerCase() === "paid") return net;
  return Math.min(Number(item?.paidAmount) || 0, net);
};

const obClassifyService = (svc) => {
  if (!svc) return "clinic";
  const cat = (svc.category || svc.serviceCategory || svc.type || "").toString().toLowerCase();
  const name = (svc.name || "").toString().toLowerCase();
  if (cat.includes("pharm") || cat.includes("medic") || name.includes("pharm") || name.includes("medic")) return "pharmacy";
  if (cat.includes("lab") || cat.includes("test") || cat.includes("diagnos") || name.includes("lab") || name.includes("test")) return "lab";
  return "clinic";
};

// ---------- AUTO MIGRATION (same logic, sync version) ----------
const obMigrateCategoryPayment = (booking) => {
  const cp = booking.categoryPayment;
  const allZero =
    !cp ||
    ((!cp.clinic?.paidAmount || cp.clinic.paidAmount === 0) &&
      (!cp.lab?.paidAmount || cp.lab.paidAmount === 0) &&
      (!cp.pharmacy?.paidAmount || cp.pharmacy.paidAmount === 0));

  const ps = booking.paymentStatus;
  const amountPaid = Number(booking.amountPaid) || 0;

  if (!allZero) return null;
  if (ps !== "Paid" && ps !== "Partial") return null;
  if (amountPaid <= 0 && ps !== "Paid") return null;

  const services =
    Array.isArray(booking.services) && booking.services.length > 0
      ? booking.services
      : Array.isArray(booking.serviceItems)
        ? booking.serviceItems
        : [];

  let clinic = 0, lab = 0, pharmacy = 0;

  services.forEach((s) => {
    const cat = (s.category || "").toString().toLowerCase();
    const name = (s.name || "").toString().toLowerCase();
    let c = "clinic";
    if (cat.includes("pharm") || cat.includes("medic") || name.includes("pharm") || name.includes("medic")) c = "pharmacy";
    else if (cat.includes("lab") || cat.includes("test") || name.includes("lab") || name.includes("test")) c = "lab";
    const price = obSvcNet(s);
    if (c === "lab") lab += price;
    else if (c === "pharmacy") pharmacy += price;
    else clinic += price;
  });

  lab += Number(booking.labTotal) || 0;
  pharmacy += Number(booking.medicineTotal) || 0;

  if (clinic === 0 && lab === 0 && pharmacy === 0) {
    clinic = Number(booking.finalPayable) || Number(booking.totalAmount) || 0;
  }

  if (ps === "Paid") {
    return { clinic: { paidAmount: clinic }, lab: { paidAmount: lab }, pharmacy: { paidAmount: pharmacy } };
  }

  let remaining = amountPaid;
  const allocate = (amt) => {
    if (amt <= 0) return 0;
    const give = Math.min(remaining, amt);
    remaining -= give;
    return give;
  };
  return {
    clinic: { paidAmount: allocate(clinic) },
    lab: { paidAmount: allocate(lab) },
    pharmacy: { paidAmount: allocate(pharmacy) },
  };
};

// docs me migration in-memory lagao + DB me background me save (response ko block nahi karta)
const obApplyMigration = (docs) => {
  const ops = [];
  for (const b of docs) {
    const ncp = obMigrateCategoryPayment(b);
    if (ncp) {
      b.categoryPayment = ncp;
      ops.push({ updateOne: { filter: { _id: b._id }, update: { $set: { categoryPayment: ncp } } } });
    }
  }
  if (ops.length > 0) {
    Appointment.bulkWrite(ops, { ordered: false }).catch((err) =>
      console.error("Category payment migration error:", err.message)
    );
  }
};

// ---------- review services jodke final amounts / status (same as before) ----------
const obDerive = (b) => {
  const reviewsArray = Array.isArray(b.reviews) ? b.reviews : [];
  const reviewServicesTotal = reviewsArray.reduce((sum, r) => sum + (Number(r.price) || 0), 0);

  const servicesArray = Array.isArray(b.services) ? b.services : [];
  const servicesTotal = servicesArray.reduce((sum, s) => sum + obSvcNet(s), 0);

  const originalFinalPayable =
    Number(b.finalPayable) || Number(b.finalPayableAmount) || Number(b.grandTotal) ||
    Number(b.totalAmount) || servicesTotal || 0;

  const newFinalPayable = originalFinalPayable + reviewServicesTotal;
  const newTotalAmount = Number(b.totalAmount || 0) + reviewServicesTotal;
  const newGrandTotal = Number(b.grandTotal || 0) + reviewServicesTotal;
  const newSubtotal = Number(b.subtotal || 0) + reviewServicesTotal;

  const labItemsArr = Array.isArray(b.labItems) ? b.labItems : [];
  const medItemsArr = Array.isArray(b.medicineItems) ? b.medicineItems : [];
  const hasLabItems = labItemsArr.length > 0;
  const hasMedItems = medItemsArr.length > 0;

  let amountPaid = Number(b.amountPaid) || 0;

  if (hasLabItems || hasMedItems) {
    const cp = b.categoryPayment || {};
    const clinicPaid = Number(cp.clinic?.paidAmount) || 0;
    const labPaid = hasLabItems
      ? labItemsArr.reduce((sum, item) => sum + obItemPaid(item), 0)
      : (Number(cp.lab?.paidAmount) || 0);
    const pharmacyPaid = hasMedItems
      ? medItemsArr.reduce((sum, item) => sum + obItemPaid(item), 0)
      : (Number(cp.pharmacy?.paidAmount) || 0);
    amountPaid = clinicPaid + labPaid + pharmacyPaid;
  }

  const newBalanceAmount = Math.max(0, newFinalPayable - amountPaid);

  let newPaymentStatus = b.paymentStatus || "Pending";
  if (newFinalPayable > 0 && amountPaid >= newFinalPayable - 0.5) {
    newPaymentStatus = "Paid";
  } else if (amountPaid > 0 && amountPaid < newFinalPayable) {
    newPaymentStatus = "Partial";
  } else if (amountPaid === 0 && newFinalPayable > 0) {
    newPaymentStatus = b.paymentStatus === "Due" ? "Due" : "Pending";
  }

  return {
    reviewServicesTotal, originalFinalPayable, newFinalPayable, newTotalAmount,
    newGrandTotal, newSubtotal, amountPaid, newBalanceAmount, newPaymentStatus,
  };
};

const obTransformRow = (b) => {
  const d = obDerive(b);
  return {
    ...b,
    addedBy: b.addedBy || { name: "N/A", empId: "" },
    _originalFinalPayable: d.originalFinalPayable,
    _reviewServicesTotal: d.reviewServicesTotal,
    finalPayable: d.newFinalPayable,
    finalPayableAmount: d.newFinalPayable,
    grandTotal: d.newGrandTotal,
    totalAmount: d.newTotalAmount,
    subtotal: d.newSubtotal,
    amountPaid: d.amountPaid,
    balanceAmount: d.newBalanceAmount,
    paymentStatus: d.newPaymentStatus,
    reviewServicesTotal: d.reviewServicesTotal,
  };
};

// ---------- revenueCategory filter (same as before) ----------
const obMatchesRevenueCategory = (b, revenueCategory) => {
  const baseServices =
    (Array.isArray(b.services) && b.services.length > 0 && b.services) ||
    (Array.isArray(b.serviceItems) && b.serviceItems.length > 0 && b.serviceItems) ||
    [];
  const reviewServices = Array.isArray(b.reviews) ? b.reviews : [];
  const allServices = [
    ...baseServices.map((s) => ({ ...s, isReviewService: false })),
    ...reviewServices.map((r) => ({ ...r, isReviewService: true, category: "clinic" })),
  ];

  let hasClinic = false, hasLab = false, hasPharmacy = false;

  allServices.forEach((s) => {
    const cat = s.isReviewService ? "clinic" : obClassifyService(s);
    const price = Number(s.price) || 0;
    if (price <= 0) return;
    if (cat === "lab") hasLab = true;
    else if (cat === "pharmacy") hasPharmacy = true;
    else hasClinic = true;
  });

  if (Number(b.medicineTotal) > 0) hasPharmacy = true;
  if (Number(b.labTotal) > 0) hasLab = true;
  if (Array.isArray(b.labItems) && b.labItems.length > 0) hasLab = true;
  if (Array.isArray(b.medicineItems) && b.medicineItems.length > 0) hasPharmacy = true;

  if (revenueCategory === "clinic") return hasClinic;
  if (revenueCategory === "lab") return hasLab;
  if (revenueCategory === "pharmacy") return hasPharmacy;
  return true;
};

// ---------- MONGO QUERY ----------
// narrow=false -> stats / purane behaviour (search = bade fields me)
// narrow=true  -> table rows (search sirf Name/Phone/PID, + active / addedBy / referredBy)
const obBuildQuery = (q, narrow) => {
  const m = { isActive: { $ne: false } };
  const {
    apptFrom, apptTo, regFrom, regTo, month, doctor, paymentType, paymentStatus,
    bookingType, search, timeFilter, phone,
  } = q;

  if (timeFilter && timeFilter !== "All" && !apptFrom && !apptTo && !month) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const pad = (n) => String(n).padStart(2, "0");
    const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    let from = null, to = null;

    if (timeFilter === "today") {
      from = fmt(today); to = from;
    } else if (timeFilter === "yesterday") {
      const y = new Date(today); y.setDate(y.getDate() - 1);
      from = fmt(y); to = from;
    } else if (timeFilter === "thisWeek") {
      const dow = today.getDay();
      const diff = dow === 0 ? 6 : dow - 1;
      const monday = new Date(today); monday.setDate(monday.getDate() - diff);
      from = fmt(monday); to = fmt(today);
    } else if (timeFilter === "thisMonth") {
      from = fmt(new Date(today.getFullYear(), today.getMonth(), 1));
      to = fmt(new Date(today.getFullYear(), today.getMonth() + 1, 0));
    } else if (timeFilter === "lastMonth") {
      from = fmt(new Date(today.getFullYear(), today.getMonth() - 1, 1));
      to = fmt(new Date(today.getFullYear(), today.getMonth(), 0));
    } else if (timeFilter === "thisYear") {
      from = fmt(new Date(today.getFullYear(), 0, 1));
      to = fmt(new Date(today.getFullYear(), 11, 31));
    }
    if (from && to) m.appointmentDate = { $gte: from, $lte: to };
  }

  if (apptFrom || apptTo) {
    const f = {};
    if (apptFrom) f.$gte = apptFrom;
    if (apptTo) f.$lte = apptTo;
    m.appointmentDate = f;
  }

  if (regFrom || regTo) {
    const f = {};
    if (regFrom) { const d = new Date(regFrom); d.setHours(0, 0, 0, 0); f.$gte = d; }
    if (regTo) { const d = new Date(regTo); d.setHours(23, 59, 59, 999); f.$lte = d; }
    m.createdAt = f;
  }

  if (month && !apptFrom && !apptTo && (!timeFilter || timeFilter === "All")) {
    m.appointmentDate = new RegExp(`^${obEscape(month)}`);
  }

  if (doctor && doctor !== "All") m["slotDetails.doctorName"] = doctor;
  if (paymentType && paymentType !== "All") m.paymentType = String(paymentType).toLowerCase();
  if (paymentStatus && paymentStatus !== "All") m.paymentStatus = paymentStatus;

  if (bookingType && bookingType !== "All") {
    if (bookingType === "Walk-In") m.isOP = true;
    else if (bookingType === "Online") m.isOP = { $ne: true };
  } else if (q.opOnly === "1" || q.opOnly === "true") {
    // ✅ OP Management: cards + table dono sirf isOP:true bookings ke hisaab se
    m.isOP = true;
  }

  // ✅ Online Appointments (/getonlinebookings): hamesha sirf isOP:false (OP nahi) bookings
  if (q.onlineOnly === "1") m.isOP = { $ne: true };

  if (phone) m.patientPhone = String(phone);

  if (search && String(search).trim()) {
    const rx = new RegExp(obEscape(String(search).trim()), "i");
    if (narrow) {
      // table me wahi dikhta hai jo Name / Phone / PID se match ho
      m.$or = [{ patientName: rx }, { patientPhone: rx }, { customPID: rx }];
    } else {
      m.$or = [
        { patientName: rx }, { patientPhone: rx }, { purpose: rx }, { customPID: rx },
        { bookingType: rx }, { doctorName: rx }, { referredByCustomer: rx },
        { referredByDoctor: rx }, { referredBy: rx },
      ];
    }
  }

  if (narrow) {
    if (q.active === "inactive") m.isActive = { $in: [] }; // inactive bookings is list me aate hi nahi
    if (q.addedBy && q.addedBy !== "All") {
      const raw = String(q.addedBy);
      const idx = raw.lastIndexOf("::");
      if (idx > -1) {
        m["addedBy.name"] = raw.slice(0, idx);
        m["addedBy.empId"] = raw.slice(idx + 2);
      } else {
        m["addedBy.name"] = raw;
        m.$and = (m.$and || []).concat([
          { $or: [{ "addedBy.empId": { $exists: false } }, { "addedBy.empId": null }, { "addedBy.empId": "" }] },
        ]);
      }
    }
    if (q.referredBy && q.referredBy !== "All") {
      const raw = String(q.referredBy);
      if (raw.startsWith("customer::")) m.referredByCustomer = raw.slice("customer::".length);
      else if (raw.startsWith("doctor::")) m.referredByDoctor = raw.slice("doctor::".length);
    }
  }

  return m;
};

// ---------- FRONTEND jaisa normalize + category revenue (cards ke liye, same-to-same) ----------
const obNormalizePaymentMode = (mode) => {
  let m = String(mode || "").trim().toLowerCase();
  if (m === "wallet") return "online";
  if (m === "card" || m === "credit card" || m === "debit card" || m === "creditcard" || m === "debitcard" || m.includes("card")) return "online";
  if (m === "cash") return "cash";
  if (m === "online") return "online";
  if (m === "insurance") return "insurance";
  return "";
};

const obAddToRevenueBucket = (bucket, mode, amount) => {
  if (!amount || amount <= 0) return;
  const m = obNormalizePaymentMode(mode);
  if (m === "cash") bucket.cash += amount;
  else if (m === "online") bucket.online += amount;
  else if (m === "insurance") bucket.insurance += amount;
};

const obGetBookingServices = (booking) => {
  if (!booking) return [];
  const fromServiceItems = Array.isArray(booking.serviceItems) && booking.serviceItems.length > 0 ? booking.serviceItems : null;
  const fromServices = Array.isArray(booking.services) && booking.services.length > 0 ? booking.services : null;
  const arr = fromServiceItems || fromServices || [];

  const baseServices = arr.map((s) => {
    const rawStatus = s.paymentStatus || booking.paymentStatus || "Due";
    const normalizedStatus = rawStatus === "Pending" ? "Due" : rawStatus;
    return {
      name: s.name || "Service",
      price: Number(s.price) || 0,
      discount: Number(s.discount) || 0,
      discountType: s.discountType || "₹",
      paidAmount: Number(s.paidAmount) || 0,
      category: s.category || s.serviceCategory || s.type || "",
      paymentStatus: normalizedStatus,
      paymentMode: s.paymentMode || "N/A",
      isReviewService: false,
    };
  });

  const reviewServices = Array.isArray(booking?.reviews)
    ? booking.reviews.map((r) => {
      const rawStatus = booking.paymentStatus || "Due";
      const normalizedStatus = rawStatus === "Pending" ? "Due" : rawStatus;
      return {
        name: r.name || "Review Service",
        price: Number(r.price) || 0,
        category: "clinic",
        paymentStatus: normalizedStatus,
        paymentMode: r.paymentMode || "",
        isReviewService: true,
      };
    })
    : [];

  return [...baseServices, ...reviewServices];
};

const obGetAmountBreakdown = (booking) => {
  const services = obGetBookingServices(booking);
  let clinic = 0, lab = 0, pharmacy = 0;

  services.forEach((s) => {
    const cat = obClassifyService(s);
    const price = obSvcNet(s);
    if (s.isReviewService) clinic += price;
    else if (cat === "lab") lab += price;
    else if (cat === "pharmacy") pharmacy += price;
    else clinic += price;
  });

  pharmacy += Number(booking?.medicineTotal) || 0;
  lab += Number(booking?.labTotal) || 0;

  if (clinic + lab + pharmacy === 0) {
    clinic =
      Number(booking.finalPayable) || Number(booking.finalPayableAmount) ||
      Number(booking.grandTotal) || Number(booking.totalAmount) || 0;
  }
  return { clinic, lab, pharmacy };
};

const obGetCategoryStatuses = (booking) => {
  const breakdown = obGetAmountBreakdown(booking);
  const categories = ["clinic", "lab", "pharmacy"];
  const stored = booking?.categoryPayment || {};
  const result = {};
  const bookingPaid = booking?.paymentStatus === "Paid";

  categories.forEach((cat) => {
    const amt = Number(breakdown?.[cat]) || 0;
    if (amt <= 0) { result[cat] = "Empty"; return; }

    let paidAmt = 0;
    let hasExplicit = false;

    if (cat === "clinic") {
      const rawSvcList = Array.isArray(booking?.serviceItems) && booking.serviceItems.length > 0
        ? booking.serviceItems
        : (Array.isArray(booking?.services) ? booking.services : []);
      const clinicItems = rawSvcList.filter((s) => !s.isReviewService && obClassifyService(s) === "clinic");
      hasExplicit = clinicItems.some((s) => {
        const m = (s.paymentMode || "").toString().trim().toLowerCase();
        return m && m !== "n/a";
      });
      if (hasExplicit && clinicItems.length > 0) {
        paidAmt = clinicItems.reduce((sum, item) => sum + ((item.paymentStatus || "").toLowerCase() === "paid" ? obSvcNet(item) : 0), 0);
      } else {
        paidAmt = Number(stored?.clinic?.paidAmount) || 0;
      }
    } else if (cat === "lab" && Array.isArray(booking?.labItems) && booking.labItems.length > 0) {
      hasExplicit = booking.labItems.some((item) => {
        const m = (item.paymentMode || "").toString().trim().toLowerCase();
        return m && m !== "n/a";
      });
      if (hasExplicit) {
        paidAmt = booking.labItems.reduce((sum, item) => sum + obItemPaid(item), 0);
      } else {
        paidAmt = Number(stored?.lab?.paidAmount) || 0;
      }
    } else if (cat === "pharmacy" && Array.isArray(booking?.medicineItems) && booking.medicineItems.length > 0) {
      hasExplicit = booking.medicineItems.some((item) => {
        const m = (item.paymentMode || "").toString().trim().toLowerCase();
        return m && m !== "n/a";
      });
      if (hasExplicit) {
        paidAmt = booking.medicineItems.reduce((sum, item) => sum + obItemPaid(item), 0);
      } else {
        paidAmt = Number(stored?.pharmacy?.paidAmount) || 0;
      }
    } else {
      paidAmt = Number(stored?.[cat]?.paidAmount) || 0;
    }

    if (!hasExplicit && bookingPaid && paidAmt <= 0 && amt > 0) paidAmt = amt;

    if (paidAmt >= amt - 0.5) result[cat] = "Paid";
    else if (paidAmt > 0) result[cat] = "Partial";
    else result[cat] = "Due";
  });

  return result;
};

// raw DB booking -> wahi shape jo frontend ka transform banata tha (sirf calculation ke fields)
const obToClientShape = (b, d) => {
  const bookRawPS = d.newPaymentStatus;
  const rawServices =
    (Array.isArray(b.services) && b.services.length > 0 && b.services) ||
    (Array.isArray(b.serviceItems) && b.serviceItems.length > 0 && b.serviceItems) ||
    [];

  const normalizedServices = rawServices.map((s) => {
    const rawSvcPS = s.paymentStatus;
    const fallback = rawSvcPS
      ? (rawSvcPS === "Pending" ? "Due" : rawSvcPS)
      : (bookRawPS ? (bookRawPS === "Pending" ? "Due" : bookRawPS) : "Due");
    return {
      name: s.name || "Service",
      price: Number(s.price) || 0,
      discount: Number(s.discount) || 0,
      discountType: s.discountType || "₹",
      paidAmount: Number(s.paidAmount) || 0,
      transactionId: s.transactionId || "",
      category: s.category || s.serviceCategory || s.type || "",
      paymentStatus: fallback,
      paymentMode: s.paymentMode || "N/A",
    };
  });

  const mapItems = (arr, cat, defName) =>
    Array.isArray(arr)
      ? arr.map((item) => ({
        name: item.name || defName,
        price: Number(item.price) || 0,
        discount: Number(item.discount) || 0,
        discountType: item.discountType === "%" ? "%" : "₹",
        paidAmount: Number(item.paidAmount) || 0,
        dueAmount: Number(item.dueAmount) || 0,
        category: cat,
        paymentMode: item.paymentMode || "",
        paymentStatus: item.paymentStatus || "Due",
      }))
      : [];

  const servicesTotal = normalizedServices.reduce((sum, s) => sum + obSvcNet(s), 0);
  const subtotal = Number(d.newSubtotal) || servicesTotal;
  const commissionAmount = Number(b.commissionAmount) || 0;
  const discount = Number(b.discount) || 0;
  const finalPayable =
    Number(d.newFinalPayable) || Number(d.newFinalPayable) || Number(d.newGrandTotal) ||
    Number(d.newTotalAmount) || (subtotal - commissionAmount - discount) || 0;
  const totalAmount = Number(d.newTotalAmount) || Number(d.newGrandTotal) || finalPayable;

  return {
    serviceItems: normalizedServices,
    services: normalizedServices,
    labItems: mapItems(b.labItems, "lab", "Lab Test"),
    medicineItems: mapItems(b.medicineItems, "pharmacy", "Medicine"),
    categoryPayment: b.categoryPayment || null,
    paymentStatus: bookRawPS === "Pending" ? "Due" : bookRawPS,
    paymentType: b.paymentType || "",
    medicineTotal: Number(b.medicineTotal) || 0,
    labTotal: Number(b.labTotal) || 0,
    reviews: Array.isArray(b.reviews) ? b.reviews : [],
    finalPayable,
    finalPayableAmount: finalPayable,
    totalAmount,
    grandTotal: totalAmount,
  };
};

// frontend ke `categoryRevenue` useMemo ka same logic (ek booking ke liye)
const obAccumulateCategoryRevenue = (result, booking) => {
  const bd = obGetAmountBreakdown(booking);

  if (bd.clinic > 0) {
    result.clinic.total += bd.clinic;
    result.clinic.footFall += 1;

    const catStatuses = obGetCategoryStatuses(booking);
    const clinicStatus = catStatuses.clinic;
    const fallbackMode = (booking.paymentType || "cash").toLowerCase();

    const rawSvcList = Array.isArray(booking.serviceItems) && booking.serviceItems.length > 0
      ? booking.serviceItems
      : (Array.isArray(booking.services) ? booking.services : []);
    const clinicItems = rawSvcList.filter((s) => obClassifyService(s) === "clinic");
    const hasPerItemMode = clinicItems.some((s) => {
      const m = (s.paymentMode || "").toString().trim().toLowerCase();
      return m && m !== "n/a";
    });
    if (clinicStatus === "Paid" || clinicStatus === "Partial") {
      let clinicPaidDistributed = 0;
      const clinicPaidTotal = clinicStatus === "Paid"
        ? bd.clinic
        : (Number(booking?.categoryPayment?.clinic?.paidAmount) || 0);
      if (hasPerItemMode && clinicItems.length > 0) {
        clinicItems.forEach((item) => {
          const isPaid = (item.paymentStatus || "").toLowerCase() === "paid";
          if (!isPaid) return;
          const amt = obSvcNet(item);
          obAddToRevenueBucket(result.clinic, item.paymentMode, amt);
          clinicPaidDistributed += amt;
        });
      }
      const remaining = Math.max(0, clinicPaidTotal - clinicPaidDistributed);
      if (remaining > 0) obAddToRevenueBucket(result.clinic, fallbackMode, remaining);
      result.clinic.due += Math.max(0, bd.clinic - clinicPaidTotal);
    } else {
      result.clinic.due += bd.clinic;
    }
  }

  const doItemsCategory = (cat, itemsArr, amount) => {
    if (!(amount > 0)) return;
    const bucket = result[cat];
    bucket.total += amount;
    bucket.footFall += 1;

    const items = Array.isArray(itemsArr) ? itemsArr : [];
    let hasExplicitDue = false;

    if (items.length > 0) {
      items.forEach((item) => {
        const netAmt = obItemNet(item);
        if (netAmt <= 0) return;
        const paidAmt = Number(item.paidAmount) || 0;
        const itemDue = Number(item.dueAmount) || 0;

        if (item.dueAmount !== undefined) hasExplicitDue = true;

        const fallbackMode = (booking.paymentType || "cash").toLowerCase();
        if (paidAmt > 0) {
          const m = obNormalizePaymentMode(item.paymentMode);
          if (m) obAddToRevenueBucket(bucket, item.paymentMode, paidAmt);
          else obAddToRevenueBucket(bucket, fallbackMode, paidAmt);
        }
        if (itemDue > 0) bucket.due += itemDue;
      });
    }

    if (!hasExplicitDue) {
      const st = obGetCategoryStatuses(booking)[cat];
      const mode = (booking.paymentType || "cash").toLowerCase();
      const addMode = (v) => {
        if (mode === "cash") bucket.cash += v;
        else if (mode === "online") bucket.online += v;
        else if (mode === "card") bucket.card += v;
        else if (mode === "insurance") bucket.insurance += v;
      };
      if (st === "Paid") {
        addMode(amount);
      } else if (st === "Partial") {
        const paid = Number(booking?.categoryPayment?.[cat]?.paidAmount) || 0;
        addMode(paid);
        bucket.due += Math.max(0, amount - paid);
      } else {
        bucket.due += amount;
      }
    }
  };

  doItemsCategory("lab", booking.labItems, bd.lab);
  doItemsCategory("pharmacy", booking.medicineItems, bd.pharmacy);
};

// ---------- STATS + CATEGORY BREAKDOWN + CATEGORY REVENUE (poore filtered set pe) ----------
const obSummarize = (docs) => {
  const stats = {
    totalPatients: docs.length,
    active: 0, inactive: 0, paid: 0, partial: 0, pending: 0, due: 0, totalRevenue: 0,
    revenueBreakdown: {
      clinicRevenue: 0, labRevenue: 0, pharmacyRevenue: 0,
      cashCollected: 0, onlineCollected: 0, cardCollected: 0, insuranceCollected: 0,
      totalCollected: 0, dueAmount: 0,
    },
  };

  const emptyCat = () => ({ total: 0, cash: 0, online: 0, card: 0, insurance: 0, due: 0, footFall: 0 });
  const categoryBreakdown = { clinic: emptyCat(), lab: emptyCat(), pharmacy: emptyCat() };
  const categoryRevenue = { clinic: emptyCat(), lab: emptyCat(), pharmacy: emptyCat() };

  const addToBucket = (bucket, mode, amount) => {
    if (!amount || amount <= 0) return;
    let m = String(mode || "").trim().toLowerCase();
    if (m === "wallet") m = "online";
    if (m === "card" || m === "credit card" || m === "debit card" || m === "creditcard" || m === "debitcard" || m.includes("card")) m = "online";
    if (m === "cash") bucket.cash += amount;
    else if (m === "online") bucket.online += amount;
    else if (m === "insurance") bucket.insurance += amount;
  };

  docs.forEach((b) => {
    const d = obDerive(b);
    // client shape pehle (original status chahiye), phir stats ke liye transformed status set
    const clientShape = obToClientShape(b, d);
    b.paymentStatus = d.newPaymentStatus;

    if (b.isActive === false) stats.inactive++; else stats.active++;

    const labItemsArr = Array.isArray(b.labItems) ? b.labItems : [];
    const medItemsArr = Array.isArray(b.medicineItems) ? b.medicineItems : [];
    const hasLabItems = labItemsArr.length > 0;
    const hasMedItems = medItemsArr.length > 0;

    const baseServices =
      (Array.isArray(b.services) && b.services.length > 0 && b.services) ||
      (Array.isArray(b.serviceItems) && b.serviceItems.length > 0 && b.serviceItems) ||
      [];

    let clinic = 0, lab = 0, pharmacy = 0;
    baseServices.forEach((s) => {
      const price = obSvcNet(s);
      if (price <= 0) return;
      const cat = obClassifyService(s);
      if (cat === "lab") lab += price;
      else if (cat === "pharmacy") pharmacy += price;
      else clinic += price;
    });

    if (hasLabItems) lab = labItemsArr.reduce((sum, item) => sum + obItemNet(item), 0);
    else lab = Math.max(lab, Number(b.labTotal) || 0);

    if (hasMedItems) pharmacy = medItemsArr.reduce((sum, item) => sum + obItemNet(item), 0);
    else pharmacy = Math.max(pharmacy, Number(b.medicineTotal) || 0);

    (Array.isArray(b.reviews) ? b.reviews : []).forEach((r) => { clinic += Number(r.price) || 0; });

    const cp = b.categoryPayment || {};
    const bookingMarkedPaid = (b.paymentStatus || "").toString().toLowerCase() === "paid";
    let clinicPaid = Number(cp.clinic?.paidAmount) || 0;
    if (bookingMarkedPaid && clinicPaid <= 0 && clinic > 0) clinicPaid = clinic;
    let labPaid = hasLabItems
      ? labItemsArr.reduce((sum, item) => sum + obItemPaid(item), 0)
      : (Number(cp.lab?.paidAmount) || 0);
    let pharmacyPaid = hasMedItems
      ? medItemsArr.reduce((sum, item) => sum + obItemPaid(item), 0)
      : (Number(cp.pharmacy?.paidAmount) || 0);
    // items nahi hain (sirf manual total) + booking Paid => UI jaisa full paid maano
    if (bookingMarkedPaid && !hasLabItems && labPaid <= 0 && lab > 0) labPaid = lab;
    if (bookingMarkedPaid && !hasMedItems && pharmacyPaid <= 0 && pharmacy > 0) pharmacyPaid = pharmacy;

    const clinicDue = Math.max(0, clinic - clinicPaid);
    const labDue = Math.max(0, lab - labPaid);
    const pharmacyDue = Math.max(0, pharmacy - pharmacyPaid);

    const paid = clinicPaid + labPaid + pharmacyPaid;
    const due = clinicDue + labDue + pharmacyDue;
    const finalPayableForStatus = clinic + lab + pharmacy;

    let effectiveStatus = (b.paymentStatus || "Pending").toString().toLowerCase();
    if (finalPayableForStatus > 0 && paid >= finalPayableForStatus - 0.5) effectiveStatus = "paid";
    else if (paid > 0 && paid < finalPayableForStatus) effectiveStatus = "partial";
    else if (paid === 0) effectiveStatus = "due";

    if (effectiveStatus === "paid") stats.paid++;
    else if (effectiveStatus === "partial") stats.partial++;
    else if (effectiveStatus === "due") stats.due++;
    else stats.pending++;

    if (clinic > 0) categoryBreakdown.clinic.footFall += 1;
    if (lab > 0) categoryBreakdown.lab.footFall += 1;
    if (pharmacy > 0) categoryBreakdown.pharmacy.footFall += 1;

    categoryBreakdown.clinic.total += clinic;
    categoryBreakdown.clinic.due += clinicDue;

    const fallbackMode = (b.paymentType || "cash").toString().toLowerCase();
    const clinicServicesForMode = baseServices.filter((s) => obClassifyService(s) === "clinic");
    let clinicPaidDistributed = 0;

    if (clinicServicesForMode.length > 0 && clinicServicesForMode.some((s) => s.paymentMode && String(s.paymentMode).trim() !== "")) {
      clinicServicesForMode.forEach((svc) => {
        const isPaid = (svc.paymentStatus || "").toLowerCase() === "paid";
        if (!isPaid) return;
        const price = obSvcNet(svc);
        addToBucket(categoryBreakdown.clinic, svc.paymentMode, price);
        clinicPaidDistributed += price;
      });
    }

    const clinicRemaining = Math.max(0, clinicPaid - clinicPaidDistributed);
    if (clinicRemaining > 0) addToBucket(categoryBreakdown.clinic, fallbackMode, clinicRemaining);

    categoryBreakdown.lab.total += lab;
    categoryBreakdown.lab.due += labDue;
    if (hasLabItems) {
      labItemsArr.forEach((item) => {
        const paidAmt = obItemPaid(item);
        if (paidAmt <= 0) return;
        addToBucket(categoryBreakdown.lab, item.paymentMode || fallbackMode, paidAmt);
      });
    } else if (labPaid > 0) {
      addToBucket(categoryBreakdown.lab, fallbackMode, labPaid);
    }

    categoryBreakdown.pharmacy.total += pharmacy;
    categoryBreakdown.pharmacy.due += pharmacyDue;
    if (hasMedItems) {
      medItemsArr.forEach((item) => {
        const paidAmt = obItemPaid(item);
        if (paidAmt <= 0) return;
        addToBucket(categoryBreakdown.pharmacy, item.paymentMode || fallbackMode, paidAmt);
      });
    } else if (pharmacyPaid > 0) {
      addToBucket(categoryBreakdown.pharmacy, fallbackMode, pharmacyPaid);
    }

    stats.revenueBreakdown.clinicRevenue += clinic;
    stats.revenueBreakdown.labRevenue += lab;
    stats.revenueBreakdown.pharmacyRevenue += pharmacy;
    stats.revenueBreakdown.totalCollected += paid;
    stats.revenueBreakdown.dueAmount += due;

    // 👇 cards me jo "category revenue" dikhta hai (frontend wala logic)
    obAccumulateCategoryRevenue(categoryRevenue, clientShape);
  });

  ["clinic", "lab", "pharmacy"].forEach((cat) => {
    stats.revenueBreakdown.cashCollected += categoryBreakdown[cat].cash;
    stats.revenueBreakdown.onlineCollected += categoryBreakdown[cat].online;
    stats.revenueBreakdown.cardCollected += categoryBreakdown[cat].card;
    stats.revenueBreakdown.insuranceCollected += categoryBreakdown[cat].insurance;
  });
  stats.totalRevenue = stats.revenueBreakdown.totalCollected;

  Object.keys(categoryBreakdown).forEach((cat) => {
    Object.keys(categoryBreakdown[cat]).forEach((k) => {
      if (k === "footFall") categoryBreakdown[cat][k] = Number(categoryBreakdown[cat][k]) || 0;
      else categoryBreakdown[cat][k] = Math.round(categoryBreakdown[cat][k]);
    });
  });

  // frontend ki tarah: card (online-only) aur grand totals
  categoryRevenue.clinic.card = 0;
  categoryRevenue.lab.card = 0;
  categoryRevenue.pharmacy.card = 0;
  categoryRevenue.grandTotal = categoryRevenue.clinic.total + categoryRevenue.lab.total + categoryRevenue.pharmacy.total;
  categoryRevenue.grandFootFall = categoryRevenue.clinic.footFall + categoryRevenue.lab.footFall + categoryRevenue.pharmacy.footFall;

  return { stats, categoryBreakdown, categoryRevenue };
};

// =====================================================================
//  ROUTE
// =====================================================================
router.get("/getonlinebookings", async (req, res) => {
  const t0 = Date.now();
  try {
    const q = { ...req.query, onlineOnly: "1" }; // ✅ hamesha sirf isOP:false
    const revenueCategory = q.revenueCategory && q.revenueCategory !== "All" ? q.revenueCategory : null;
    const SORT = { createdAt: -1, _id: -1 };

    // ───────────── 1) DROPDOWN OPTIONS (light) ─────────────
    if (q.options === "true") {
      const optionsFilter = { isActive: { $ne: false } };
      if (req.clientId) optionsFilter.clientId = req.clientId;
      if (q.onlineOnly === "1") optionsFilter.isOP = { $ne: true };
      const rows = await Appointment.find(optionsFilter)
        .select("slotDetails.doctorName slotDetails.doctorSpecialization doctorName doctorSpecialization referredByCustomer referredByDoctor addedBy.name addedBy.empId")
        .lean();

      const seen = new Map();
      for (const b of rows) {
        const s = b.slotDetails || {};
        const o = {
          doctorName: s.doctorName || b.doctorName || "",
          doctorSpecialization: s.doctorSpecialization || b.doctorSpecialization || "",
          referredByCustomer: b.referredByCustomer || "",
          referredByDoctor: b.referredByDoctor || "",
          addedBy: b.addedBy && b.addedBy.name ? { name: b.addedBy.name, empId: b.addedBy.empId || "" } : null,
        };
        const key = [o.doctorName, o.doctorSpecialization, o.referredByCustomer, o.referredByDoctor, o.addedBy ? o.addedBy.name + "::" + o.addedBy.empId : ""].join("|");
        if (!seen.has(key)) seen.set(key, o);
      }
      res.set("Server-Timing", `total;dur=${Date.now() - t0}`);
      return res.status(200).json({ success: true, options: Array.from(seen.values()) });
    }

    // ───────────── 2) SUMMARY (cards): poore filtered set ke stats ─────────────
    if (q.summary === "true") {
      let docs = await Appointment.find(obBuildQuery(q, q.narrow === "1" || q.narrow === "true")).select(OB_PROJECTION).lean();
      obApplyMigration(docs);
      if (revenueCategory) docs = docs.filter((b) => obMatchesRevenueCategory(b, revenueCategory));
      const out = obSummarize(docs);
      res.set("Server-Timing", `total;dur=${Date.now() - t0}`);
      return res.status(200).json({ success: true, ...out, count: docs.length });
    }

    const narrow = q.narrow === "1" || q.narrow === "true";
    const rowsQuery = obBuildQuery(q, narrow);
    const isPaged = q.page !== undefined || q.limit !== undefined;

    // ───────────── 3) PAGINATED ROWS ─────────────
    if (isPaged) {
      const limit = Math.min(200, Math.max(1, parseInt(q.limit, 10) || 10));
      const page = Math.max(1, parseInt(q.page, 10) || 1);
      const skip = (page - 1) * limit;

      let rows, total;
      if (!revenueCategory) {
        [rows, total] = await Promise.all([
          Appointment.find(rowsQuery).sort(SORT).skip(skip).limit(limit).populate("slotId").lean(),
          Appointment.countDocuments(rowsQuery),
        ]);
      } else {
        // revenue category JS me nikalti hai, isliye pehle light fields se IDs chhaanke phir page ke full docs
        const light = await Appointment.find(rowsQuery).select(OB_PROJECTION).sort(SORT).lean();
        const ids = [];
        for (const d of light) if (obMatchesRevenueCategory(d, revenueCategory)) ids.push(d._id);
        total = ids.length;
        const pageIds = ids.slice(skip, skip + limit);
        const full = pageIds.length ? await Appointment.find({ _id: { $in: pageIds } }).populate("slotId").lean() : [];
        const map = new Map(full.map((d) => [String(d._id), d]));
        rows = pageIds.map((id) => map.get(String(id))).filter(Boolean);
      }

      obApplyMigration(rows);
      const bookings = rows.map(obTransformRow);
      const totalPages = Math.ceil(total / limit);

      res.set("Server-Timing", `total;dur=${Date.now() - t0}`);
      return res.status(200).json({
        success: true,
        message: "Bookings fetched successfully",
        pagination: {
          currentPage: page, pageSize: limit, totalRecords: total, totalPages,
          hasNextPage: page < totalPages, hasPrevPage: page > 1,
        },
        count: total,
        bookings,
      });
    }

    // ───────────── 4) UNPAGED (export / popup / doctor login / purane callers) ─────────────
    const docs = await Appointment.find(rowsQuery).populate("slotId").sort(SORT).lean();
    obApplyMigration(docs);

    let list = docs.map(obTransformRow);
    let rawFiltered = docs;
    if (revenueCategory) {
      list = list.filter((b) => obMatchesRevenueCategory(b, revenueCategory));
      rawFiltered = docs.filter((b) => obMatchesRevenueCategory(b, revenueCategory));
    }

    if (q.unpaged === "true") {
      res.set("Server-Timing", `total;dur=${Date.now() - t0}`);
      return res.status(200).json({ success: true, count: list.length, bookings: list });
    }

    const { stats, categoryBreakdown, categoryRevenue } = obSummarize(rawFiltered);
    res.set("Server-Timing", `total;dur=${Date.now() - t0}`);
    return res.status(200).json({
      success: true,
      message: "All bookings fetched successfully",
      stats,
      categoryBreakdown,
      categoryRevenue,
      count: list.length,
      timeFilter: q.timeFilter || "All",
      bookings: list,
    });
  } catch (error) {
    console.error("Error fetching all bookings:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch bookings",
      error: error.message,
    });
  }
});
// ═══════════════════════════════════════════════════════
// HELPERS (backend-side)
// ═══════════════════════════════════════════════════════
const classifyService = (svc) => {
  if (!svc) return "clinic";
  const cat = (svc.category || svc.serviceCategory || svc.type || "").toString().toLowerCase();
  const name = (svc.name || "").toString().toLowerCase();
  if (cat.includes("pharm") || cat.includes("medic") || name.includes("pharm") || name.includes("medic")) return "pharmacy";
  if (cat.includes("lab") || cat.includes("test") || cat.includes("diagnos") || name.includes("lab") || name.includes("test")) return "lab";
  return "clinic";
};

const addToBucket = (bucket, mode, amount) => {
  if (!amount || amount <= 0) return;
  const m = String(mode || "").trim().toLowerCase();
  if (m === "cash" || m === "wallet" || m === "") bucket.cash += amount;
  else if (m === "online") bucket.online += amount;
  else if (m === "card" || m === "credit card") bucket.card += amount;
  else if (m === "insurance") bucket.insurance += amount;
};

// per-service / per-item discount ke baad ka net price
const svcNet = (s) => {
  const price = Number(s?.price) || 0;
  const d = Number(s?.discount) || 0;
  const disc = s?.discountType === "%" ? (price * d) / 100 : d;
  return Math.max(0, price - disc);
};
const itemNet = (i) => Math.max(0, (Number(i?.price) || 0) - (Number(i?.discount) || 0));

// chhota in-memory cache (same filters pe repeat calls ms me)
const DASH_CACHE_TTL = 15 * 1000;
const dashCache = new Map();

const emptyCat = () => ({ total: 0, cash: 0, online: 0, card: 0, insurance: 0, due: 0, footFall: 0 });

// ═══════════════════════════════════════════════════════
// GET /api/op-dashboard-stats
// ⚡ FAST — aggregated data only, no bookings array
// ═══════════════════════════════════════════════════════


router.get("/op-dashboard-stats", async (req, res) => {
  try {
    const cacheKey = JSON.stringify(req.query || {});
    const hit = dashCache.get(cacheKey);
    if (hit && Date.now() - hit.t < DASH_CACHE_TTL) return res.status(200).json(hit.v);

    const {
      apptFrom, apptTo, regFrom, regTo, month,
      doctor, paymentType, paymentStatus, bookingType,
      search, timeFilter, revenueCategory,
      trendYear, // 🔥 Added for Financial Year
    } = req.query;

    // ─── BUILD MONGO QUERY ───
    const mongoQuery = { isActive: { $ne: false } };
    if (req.clientId) mongoQuery.clientId = req.clientId;

    // ... (Existing date filters code remains same) ...
    if (timeFilter && timeFilter !== "All" && !apptFrom && !apptTo && !month) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const pad = (n) => String(n).padStart(2, "0");
      const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      let from = null, to = null;

      if (timeFilter === "today") { from = fmt(today); to = from; }
      else if (timeFilter === "yesterday") {
        const y = new Date(today); y.setDate(y.getDate() - 1);
        from = fmt(y); to = from;
      } else if (timeFilter === "thisWeek") {
        const dow = today.getDay();
        const diff = dow === 0 ? 6 : dow - 1;
        const monday = new Date(today); monday.setDate(monday.getDate() - diff);
        from = fmt(monday); to = fmt(today);
      } else if (timeFilter === "thisMonth") {
        from = fmt(new Date(today.getFullYear(), today.getMonth(), 1));
        to = fmt(new Date(today.getFullYear(), today.getMonth() + 1, 0));
      } else if (timeFilter === "lastMonth") {
        from = fmt(new Date(today.getFullYear(), today.getMonth() - 1, 1));
        to = fmt(new Date(today.getFullYear(), today.getMonth(), 0));
      } else if (timeFilter === "thisYear") {
        from = fmt(new Date(today.getFullYear(), 0, 1));
        to = fmt(new Date(today.getFullYear(), 11, 31));
      }
      if (from && to) mongoQuery.appointmentDate = { $gte: from, $lte: to };
    }

    if (apptFrom || apptTo) {
      const df = {};
      if (apptFrom) df.$gte = apptFrom;
      if (apptTo) df.$lte = apptTo;
      mongoQuery.appointmentDate = df;
    }

    if (regFrom || regTo) {
      const rf = {};
      if (regFrom) { const f = new Date(regFrom); f.setHours(0, 0, 0, 0); rf.$gte = f; }
      if (regTo) { const t = new Date(regTo); t.setHours(23, 59, 59, 999); rf.$lte = t; }
      mongoQuery.createdAt = rf;
    }

    if (month && !apptFrom && !apptTo && (!timeFilter || timeFilter === "All")) {
      mongoQuery.appointmentDate = new RegExp(`^${month}`);
    }

    if (doctor && doctor !== "All") mongoQuery["slotDetails.doctorName"] = doctor;
    if (paymentType && paymentType !== "All") mongoQuery.paymentType = paymentType.toLowerCase();
    if (paymentStatus && paymentStatus !== "All") mongoQuery.paymentStatus = paymentStatus;
    if (bookingType && bookingType !== "All") {
      if (bookingType === "Walk-In") mongoQuery.isOP = true;
      else if (bookingType === "Online") mongoQuery.isOP = { $ne: true };
    }

    if (search && search.trim()) {
      const rx = new RegExp(search.trim(), "i");
      mongoQuery.$or = [
        { patientName: rx }, { patientPhone: rx }, { purpose: rx },
        { customPID: rx }, { bookingType: rx }, { doctorName: rx },
        { referredByCustomer: rx }, { referredByDoctor: rx }, { referredBy: rx },
      ];
    }

    // sirf wahi fields jo calculation me lagte hain (payload chhota = fast)
    const projection = {
      patientName: 1, patientPhone: 1, patientGender: 1,
      paymentStatus: 1, paymentType: 1,
      services: 1, serviceItems: 1,
      labItems: 1, medicineItems: 1,
      labTotal: 1, medicineTotal: 1,
      categoryPayment: 1,
      offerApplied: 1,
      reviews: 1, isReviewed: 1,
      isActive: 1, createdAt: 1,
    };

    // cursor se stream: poori list memory me nahi, aur sort ki zaroorat nahi
    const cursor = Appointment.find(mongoQuery, projection).lean().cursor({ batchSize: 1000 });
    let bookingCount = 0;

    // ═══════════════════════════════════════════════════════
    // AGGREGATE STATS
    // ═══════════════════════════════════════════════════════
    const stats = {
      totalPatients: 0, active: 0, inactive: 0,
      paid: 0, partial: 0, due: 0, pending: 0, totalRevenue: 0,
    };

    const categoryBreakdown = {
      clinic: emptyCat(),
      lab: emptyCat(),
      pharmacy: emptyCat(),
    };

    const uniquePatients = new Set();

    // 🔥 FY Trend Data Setup (Apr-Mar)
    const fyMonths = [
      { key: 3, label: "Apr" }, { key: 4, label: "May" }, { key: 5, label: "Jun" },
      { key: 6, label: "Jul" }, { key: 7, label: "Aug" }, { key: 8, label: "Sep" },
      { key: 9, label: "Oct" }, { key: 10, label: "Nov" }, { key: 11, label: "Dec" },
      { key: 0, label: "Jan" }, { key: 1, label: "Feb" }, { key: 2, label: "Mar" }
    ];

    const trendMonthMap = {};
    fyMonths.forEach(m => {
      trendMonthMap[m.key] = {
        month: m.label,
        clinicRevenue: 0,
        labRevenue: 0,
        pharmacyRevenue: 0,
        totalRevenue: 0
      };
    });

    const methodCounts = { cash: 0, online: 0, card: 0, insurance: 0 };
    const genderCounts = { Male: 0, Female: 0, Other: 0 };
    const seenGender = new Set();

    let reviewedCount = 0;
    let totalReviewServices = 0;
    let offersCount = 0;
    let totalOfferDeduction = 0;

    // ═══════════════════════════════════════════════════════
    // LOOP BOOKINGS
    // ═══════════════════════════════════════════════════════
    for await (const b of cursor) {
      bookingCount++;
      const patientKey = (b.patientPhone || b.patientName || "").toString().trim();
      if (patientKey) uniquePatients.add(patientKey);

      if (b.isActive === false) stats.inactive++;
      else stats.active++;

      const baseServices = (Array.isArray(b.services) && b.services) || (Array.isArray(b.serviceItems) && b.serviceItems) || [];

      let clinic = 0, lab = 0, pharmacy = 0;
      baseServices.forEach((s) => {
        const price = svcNet(s);
        if (price <= 0) return;
        const cat = classifyService(s);
        if (cat === "lab") lab += price;
        else if (cat === "pharmacy") pharmacy += price;
        else clinic += price;
      });

      const labItemsArr = Array.isArray(b.labItems) ? b.labItems : [];
      const medItemsArr = Array.isArray(b.medicineItems) ? b.medicineItems : [];
      const hasLabItems = labItemsArr.length > 0;
      const hasMedItems = medItemsArr.length > 0;

      if (hasLabItems) {
        lab = labItemsArr.reduce((sum, it) => sum + itemNet(it), 0);
      } else {
        lab = Math.max(lab, Number(b.labTotal) || 0);
      }

      if (hasMedItems) {
        pharmacy = medItemsArr.reduce((sum, it) => sum + itemNet(it), 0);
      } else {
        pharmacy = Math.max(pharmacy, Number(b.medicineTotal) || 0);
      }

      const reviewsArr = Array.isArray(b.reviews) ? b.reviews : [];
      reviewsArr.forEach((r) => { clinic += Number(r.price) || 0; });

      if (b.isReviewed === true) reviewedCount++;
      totalReviewServices += reviewsArr.length;

      const cp = b.categoryPayment || {};
      const clinicPaid = Number(cp.clinic?.paidAmount) || 0;

      const labPaid = hasLabItems
        ? labItemsArr.reduce((sum, it) => sum + ((it.paymentStatus || "").toLowerCase() === "paid" ? itemNet(it) : 0), 0)
        : (Number(cp.lab?.paidAmount) || 0);

      const pharmacyPaid = hasMedItems
        ? medItemsArr.reduce((sum, it) => sum + ((it.paymentStatus || "").toLowerCase() === "paid" ? itemNet(it) : 0), 0)
        : (Number(cp.pharmacy?.paidAmount) || 0);

      const clinicDue = Math.max(0, clinic - clinicPaid);
      const labDue = Math.max(0, lab - labPaid);
      const pharmacyDue = Math.max(0, pharmacy - pharmacyPaid);

      const paid = clinicPaid + labPaid + pharmacyPaid;
      const due = clinicDue + labDue + pharmacyDue;
      const totalPayable = clinic + lab + pharmacy;

      let effectiveStatus = "pending";
      if (totalPayable > 0 && paid >= totalPayable - 0.5) effectiveStatus = "paid";
      else if (paid > 0 && paid < totalPayable) effectiveStatus = "partial";
      else if (paid === 0) effectiveStatus = "due";

      if (effectiveStatus === "paid") stats.paid++;
      else if (effectiveStatus === "partial") stats.partial++;
      else if (effectiveStatus === "due") stats.due++;
      else stats.pending++;

      if (clinic > 0) categoryBreakdown.clinic.footFall++;
      if (lab > 0) categoryBreakdown.lab.footFall++;
      if (pharmacy > 0) categoryBreakdown.pharmacy.footFall++;

      categoryBreakdown.clinic.total += clinic;
      categoryBreakdown.clinic.due += clinicDue;

      const fallbackMode = (b.paymentType || "cash").toString().toLowerCase();
      const clinicServicesForMode = baseServices.filter((s) => classifyService(s) === "clinic");
      let clinicPaidDistributed = 0;
      const hasExplicitClinicMode = clinicServicesForMode.some(
        (s) => s.paymentMode && String(s.paymentMode).trim() !== "" && String(s.paymentMode).trim().toLowerCase() !== "n/a"
      );

      if (hasExplicitClinicMode) {
        clinicServicesForMode.forEach((svc) => {
          if ((svc.paymentStatus || "").toLowerCase() !== "paid") return;
          const price = svcNet(svc);
          addToBucket(categoryBreakdown.clinic, svc.paymentMode, price);
          clinicPaidDistributed += price;
        });
      }
      const clinicRemaining = Math.max(0, clinicPaid - clinicPaidDistributed);
      if (clinicRemaining > 0) addToBucket(categoryBreakdown.clinic, fallbackMode, clinicRemaining);

      categoryBreakdown.lab.total += lab;
      categoryBreakdown.lab.due += labDue;

      if (hasLabItems) {
        labItemsArr.forEach((it) => {
          if ((it.paymentStatus || "").toLowerCase() !== "paid") return;
          addToBucket(categoryBreakdown.lab, it.paymentMode || fallbackMode, itemNet(it));
        });
      } else if (labPaid > 0) {
        addToBucket(categoryBreakdown.lab, fallbackMode, labPaid);
      }

      categoryBreakdown.pharmacy.total += pharmacy;
      categoryBreakdown.pharmacy.due += pharmacyDue;

      if (hasMedItems) {
        medItemsArr.forEach((it) => {
          if ((it.paymentStatus || "").toLowerCase() !== "paid") return;
          addToBucket(categoryBreakdown.pharmacy, it.paymentMode || fallbackMode, itemNet(it));
        });
      } else if (pharmacyPaid > 0) {
        addToBucket(categoryBreakdown.pharmacy, fallbackMode, pharmacyPaid);
      }

      if (effectiveStatus === "paid") {
        const m = (b.paymentType || "cash").toLowerCase();
        if (m === "cash" || m === "") methodCounts.cash++;
        else if (m === "online") methodCounts.online++;
        else if (m === "card") methodCounts.card++;
        else if (m === "insurance") methodCounts.insurance++;
      }

      if (patientKey && !seenGender.has(patientKey)) {
        seenGender.add(patientKey);
        const g = b.patientGender || "Other";
        if (genderCounts[g] !== undefined) genderCounts[g]++;
        else genderCounts.Other++;
      }

      if (b.offerApplied && Number(b.offerApplied.offerAmount) > 0) {
        offersCount++;
        totalOfferDeduction += Number(b.offerApplied.offerAmount) || 0;
      }

      // 🔥 TREND DATA POPULATION (FY Logic)
      if (trendYear && b.createdAt) {
        const d = new Date(b.createdAt);
        // Check if booking belongs to selected FY year
        const isMatch = d.getFullYear() === parseInt(trendYear, 10);

        if (isMatch) {
          const mIndex = d.getMonth();
          if (trendMonthMap[mIndex]) {
            trendMonthMap[mIndex].clinicRevenue += clinicPaid;
            trendMonthMap[mIndex].labRevenue += labPaid;
            trendMonthMap[mIndex].pharmacyRevenue += pharmacyPaid;
            trendMonthMap[mIndex].totalRevenue += paid;
          }
        }
      }
    }

    // Revenue totals
    const totalCollected =
      categoryBreakdown.clinic.cash + categoryBreakdown.clinic.online + categoryBreakdown.clinic.card + categoryBreakdown.clinic.insurance +
      categoryBreakdown.lab.cash + categoryBreakdown.lab.online + categoryBreakdown.lab.card + categoryBreakdown.lab.insurance +
      categoryBreakdown.pharmacy.cash + categoryBreakdown.pharmacy.online + categoryBreakdown.pharmacy.card + categoryBreakdown.pharmacy.insurance;

    const totalDue = categoryBreakdown.clinic.due + categoryBreakdown.lab.due + categoryBreakdown.pharmacy.due;

    stats.totalPatients = uniquePatients.size;
    stats.totalRevenue = Math.round(totalCollected);

    Object.keys(categoryBreakdown).forEach((cat) => {
      Object.keys(categoryBreakdown[cat]).forEach((k) => {
        if (k === "footFall") categoryBreakdown[cat][k] = Number(categoryBreakdown[cat][k]) || 0;
        else categoryBreakdown[cat][k] = Math.round(categoryBreakdown[cat][k]);
      });
    });

    // 🔥 Convert FY Trend Data to Array
    const trendData = fyMonths.map(m => trendMonthMap[m.key]);

    const payload = {
      success: true,
      stats: {
        ...stats,
        totalCollected: Math.round(totalCollected),
        totalDue: Math.round(totalDue),
        totalBilled: Math.round(totalCollected + totalDue),
      },
      categoryBreakdown,
      genderData: [
        { name: "Male", value: genderCounts.Male, color: "#3b82f6" },
        { name: "Female", value: genderCounts.Female, color: "#ec4899" },
        { name: "Other", value: genderCounts.Other, color: "#a855f7" },
      ],
      paymentStatusData: [
        { name: "Paid", value: stats.paid, color: "#10b981" },
        { name: "Partial", value: stats.partial, color: "#f59e0b" },
        { name: "Pending", value: stats.due + stats.pending, color: "#ef4444" },
      ],
      paymentMethodData: [
        { name: "Cash", value: methodCounts.cash, color: "#10b981" },
        { name: "Online", value: methodCounts.online, color: "#6366f1" },
        { name: "Insurance", value: methodCounts.insurance, color: "#8b5cf6" },
        { name: "Card", value: methodCounts.card, color: "#06b6d4" },
      ],
      trend: {
        monthLabel: `FY ${trendYear}`,
        daysData: trendData, // Ab isme FY ka data hoga
        totalMonthPatients: bookingCount,
        totalMonthRevenue: Math.round(totalCollected),
        peakDay: "-",
      },
      extras: {
        reviewedCount,
        totalReviewServices,
        offersCount,
        totalOfferDeduction: Math.round(totalOfferDeduction),
      },
      count: bookingCount,
    };
    dashCache.set(cacheKey, { t: Date.now(), v: payload });
    if (dashCache.size > 50) dashCache.delete(dashCache.keys().next().value);
    return res.status(200).json(payload);
  } catch (error) {
    console.error("Dashboard stats error:", error);
    return res.status(500).json({ success: false, message: "Failed", error: error.message });
  }
});


// // ═══════════════════════════════════════════════════════════════════════
// // NEW: Optimized Revenue Analytics API
// // File: routes/appointmentSlots.js (or wherever your routes are)
// // Add this new route ALONGSIDE your existing /getallbookings route
// // ═══════════════════════════════════════════════════════════════════════

// router.get("/revenue-analytics", async (req, res) => {
//   try {
//     // ═══════════════════════════════════════════════════════════
//     // 1️⃣ BUILD MONGO QUERY (unchanged)
//     // ═══════════════════════════════════════════════════════════
//     const mongoQuery = { isActive: { $ne: false } };
//     const { from, to, timeFilter } = req.query;

//     let resolvedFrom = from || null;
//     let resolvedTo = to || null;

//     if (from || to) {
//       const dateFilter = {};
//       if (from) dateFilter.$gte = from;
//       if (to) dateFilter.$lte = to;
//       mongoQuery.appointmentDate = dateFilter;
//     } else if (timeFilter && timeFilter !== "All") {
//       const today = new Date();
//       today.setHours(0, 0, 0, 0);
//       const padFn = (n) => String(n).padStart(2, "0");
//       const fmtD = (d) => `${d.getFullYear()}-${padFn(d.getMonth() + 1)}-${padFn(d.getDate())}`;

//       let fromDate = null, toDate = null;

//       if (timeFilter === "today") { fromDate = fmtD(today); toDate = fromDate; }
//       else if (timeFilter === "yesterday") { const y = new Date(today); y.setDate(y.getDate() - 1); fromDate = fmtD(y); toDate = fromDate; }
//       else if (timeFilter === "thisWeek") {
//         const dow = today.getDay(); const diff = dow === 0 ? 6 : dow - 1;
//         const mon = new Date(today); mon.setDate(mon.getDate() - diff);
//         fromDate = fmtD(mon); toDate = fmtD(today);
//       } else if (timeFilter === "thisMonth") {
//         const first = new Date(today.getFullYear(), today.getMonth(), 1);
//         const last = new Date(today.getFullYear(), today.getMonth() + 1, 0);
//         fromDate = fmtD(first); toDate = fmtD(last);
//       } else if (timeFilter === "lastMonth") {
//         const first = new Date(today.getFullYear(), today.getMonth() - 1, 1);
//         const last = new Date(today.getFullYear(), today.getMonth(), 0);
//         fromDate = fmtD(first); toDate = fmtD(last);
//       } else if (timeFilter === "thisYear") {
//         const first = new Date(today.getFullYear(), 0, 1);
//         const last = new Date(today.getFullYear(), 11, 31);
//         fromDate = fmtD(first); toDate = fmtD(last);
//       }

//       if (fromDate && toDate) {
//         mongoQuery.appointmentDate = { $gte: fromDate, $lte: toDate };
//         resolvedFrom = fromDate;
//         resolvedTo = toDate;
//       }
//     }

//     // ═══════════════════════════════════════════════════════════
//     // 2️⃣ FETCH (unchanged)
//     // ═══════════════════════════════════════════════════════════
//     const bookings = await Appointment.find(mongoQuery)
//       .select({
//         appointmentDate: 1, paymentType: 1, paymentStatus: 1, amountPaid: 1,
//         finalPayable: 1, finalPayableAmount: 1, grandTotal: 1, totalAmount: 1,
//         labTotal: 1, medicineTotal: 1, services: 1, serviceItems: 1,
//         labItems: 1, medicineItems: 1, categoryPayment: 1, reviews: 1, isActive: 1,
//       })
//       .lean();

//     // ═══════════════════════════════════════════════════════════
//     // 3️⃣ HELPERS (unchanged)
//     // ═══════════════════════════════════════════════════════════
//     const classifyService = (svc) => {
//       if (!svc) return "clinic";
//       const cat = (svc.category || svc.serviceCategory || svc.type || "").toString().toLowerCase();
//       const name = (svc.name || "").toString().toLowerCase();
//       if (cat.includes("pharm") || cat.includes("medic") || name.includes("pharm") || name.includes("medic")) return "pharmacy";
//       if (cat.includes("lab") || cat.includes("test") || cat.includes("diagnos") || name.includes("lab") || name.includes("test")) return "lab";
//       return "clinic";
//     };

//     const addToBucket = (bucket, mode, amount) => {
//       if (!amount || amount <= 0) return;
//       const m = String(mode || "").trim().toLowerCase();
//       if (m === "cash") bucket.cash += amount;
//       else if (m === "online") bucket.online += amount;
//       else if (m === "card") bucket.card += amount;
//       else if (m === "insurance") bucket.insurance += amount;
//     };

//     const makeBucket = () => ({
//       clinic: { total: 0, cash: 0, online: 0, card: 0, insurance: 0, due: 0, footFall: 0 },
//       lab: { total: 0, cash: 0, online: 0, card: 0, insurance: 0, due: 0, footFall: 0 },
//       pharmacy: { total: 0, cash: 0, online: 0, card: 0, insurance: 0, due: 0, footFall: 0 },
//     });

//     const aggregateBooking = (b, categoryBreakdown) => {
//       const labItemsArr = Array.isArray(b.labItems) ? b.labItems : [];
//       const medItemsArr = Array.isArray(b.medicineItems) ? b.medicineItems : [];
//       const hasLabItems = labItemsArr.length > 0;
//       const hasMedItems = medItemsArr.length > 0;

//       const baseServices =
//         (Array.isArray(b.services) && b.services.length > 0 && b.services) ||
//         (Array.isArray(b.serviceItems) && b.serviceItems.length > 0 && b.serviceItems) ||
//         [];

//       let clinic = 0, lab = 0, pharmacy = 0;
//       baseServices.forEach((s) => {
//         const price = Number(s.price) || 0;
//         if (price <= 0) return;
//         const cat = classifyService(s);
//         if (cat === "lab") lab += price;
//         else if (cat === "pharmacy") pharmacy += price;
//         else clinic += price;
//       });

//       if (hasLabItems) lab = labItemsArr.reduce((sum, item) => sum + (Number(item.price) || 0), 0);
//       else lab = Math.max(lab, Number(b.labTotal) || 0);

//       if (hasMedItems) pharmacy = medItemsArr.reduce((sum, item) => sum + (Number(item.price) || 0), 0);
//       else pharmacy = Math.max(pharmacy, Number(b.medicineTotal) || 0);

//       (Array.isArray(b.reviews) ? b.reviews : []).forEach((r) => {
//         clinic += Number(r.price) || 0;
//       });

//       const cp = b.categoryPayment || {};
//       const clinicPaid = Number(cp.clinic?.paidAmount) || 0;

//       const labPaid = hasLabItems
//         ? labItemsArr.reduce((sum, item) =>
//             sum + ((item.paymentStatus || "").toLowerCase() === "paid" ? (Number(item.price) || 0) : 0), 0)
//         : (Number(cp.lab?.paidAmount) || 0);

//       const pharmacyPaid = hasMedItems
//         ? medItemsArr.reduce((sum, item) =>
//             sum + ((item.paymentStatus || "").toLowerCase() === "paid" ? (Number(item.price) || 0) : 0), 0)
//         : (Number(cp.pharmacy?.paidAmount) || 0);

//       const clinicDue = Math.max(0, clinic - clinicPaid);
//       const labDue = Math.max(0, lab - labPaid);
//       const pharmacyDue = Math.max(0, pharmacy - pharmacyPaid);

//       if (clinic > 0) categoryBreakdown.clinic.footFall += 1;
//       if (lab > 0) categoryBreakdown.lab.footFall += 1;
//       if (pharmacy > 0) categoryBreakdown.pharmacy.footFall += 1;

//       const fallbackMode = (b.paymentType || "cash").toString().toLowerCase();

//       categoryBreakdown.clinic.total += clinic;
//       categoryBreakdown.clinic.due += clinicDue;
//       const clinicServicesForMode = baseServices.filter((s) => classifyService(s) === "clinic");
//       let clinicPaidDistributed = 0;
//       if (clinicServicesForMode.length > 0 && clinicServicesForMode.some((s) => s.paymentMode && String(s.paymentMode).trim() !== "")) {
//         clinicServicesForMode.forEach((svc) => {
//           if ((svc.paymentStatus || "").toLowerCase() !== "paid") return;
//           const price = Number(svc.price) || 0;
//           addToBucket(categoryBreakdown.clinic, svc.paymentMode, price);
//           clinicPaidDistributed += price;
//         });
//       }
//       const clinicRemaining = Math.max(0, clinicPaid - clinicPaidDistributed);
//       if (clinicRemaining > 0) addToBucket(categoryBreakdown.clinic, fallbackMode, clinicRemaining);

//       categoryBreakdown.lab.total += lab;
//       categoryBreakdown.lab.due += labDue;
//       if (hasLabItems) {
//         labItemsArr.forEach((item) => {
//           if ((item.paymentStatus || "").toLowerCase() !== "paid") return;
//           addToBucket(categoryBreakdown.lab, item.paymentMode || fallbackMode, Number(item.price) || 0);
//         });
//       } else if (labPaid > 0) {
//         addToBucket(categoryBreakdown.lab, fallbackMode, labPaid);
//       }

//       categoryBreakdown.pharmacy.total += pharmacy;
//       categoryBreakdown.pharmacy.due += pharmacyDue;
//       if (hasMedItems) {
//         medItemsArr.forEach((item) => {
//           if ((item.paymentStatus || "").toLowerCase() !== "paid") return;
//           addToBucket(categoryBreakdown.pharmacy, item.paymentMode || fallbackMode, Number(item.price) || 0);
//         });
//       } else if (pharmacyPaid > 0) {
//         addToBucket(categoryBreakdown.pharmacy, fallbackMode, pharmacyPaid);
//       }
//     };

//     const roundBucket = (bucket) => {
//       Object.keys(bucket).forEach((cat) => {
//         Object.keys(bucket[cat]).forEach((k) => {
//           if (k === "footFall") bucket[cat][k] = Number(bucket[cat][k]) || 0;
//           else bucket[cat][k] = Math.round(bucket[cat][k]);
//         });
//       });
//     };

//     // ═══════════════════════════════════════════════════════════
//     // 4️⃣ OVERALL AGGREGATE
//     // ═══════════════════════════════════════════════════════════
//     const categoryBreakdown = makeBucket();
//     bookings.forEach((b) => aggregateBooking(b, categoryBreakdown));
//     roundBucket(categoryBreakdown);

//     // ═══════════════════════════════════════════════════════════
//     // 5️⃣ BUILD ROWS — daily (≤31 days) or monthly (>31 days)
//     // ═══════════════════════════════════════════════════════════
//     const padL = (n) => String(n).padStart(2, "0");
//     const fmtDateL = (d) => `${d.getFullYear()}-${padL(d.getMonth() + 1)}-${padL(d.getDate())}`;
//     const parseYMD = (s) => {
//       const [y, m, d] = s.split("-").map(Number);
//       return new Date(y, m - 1, d);
//     };

//     const rows = [];
//     let isMonthlyView = false;

//     if (resolvedFrom && resolvedTo) {
//       const fromD = parseYMD(resolvedFrom);
//       const toD = parseYMD(resolvedTo);
//       const diffDays = Math.round((toD - fromD) / (1000 * 60 * 60 * 24)) + 1;

//       if (diffDays <= 31) {
//         const dailyMap = new Map();
//         for (let i = 0; i < diffDays; i++) {
//           const d = new Date(fromD);
//           d.setDate(d.getDate() + i);
//           const key = fmtDateL(d);
//           dailyMap.set(key, { date: key, label: key, bucket: makeBucket(), count: 0 });
//         }

//         bookings.forEach((b) => {
//           const key = b.appointmentDate;
//           if (!dailyMap.has(key)) return;
//           const row = dailyMap.get(key);
//           aggregateBooking(b, row.bucket);
//           row.count += 1;
//         });

//         dailyMap.forEach((row) => {
//           roundBucket(row.bucket);
//           rows.push({
//             date: row.date,
//             label: row.label,
//             count: row.count,
//             categoryBreakdown: row.bucket,
//           });
//         });
//       } else {
//         isMonthlyView = true;
//         const monthlyMap = new Map();
//         const cursor = new Date(fromD.getFullYear(), fromD.getMonth(), 1);
//         const endMonth = new Date(toD.getFullYear(), toD.getMonth(), 1);

//         while (cursor <= endMonth) {
//           const y = cursor.getFullYear();
//           const m = cursor.getMonth() + 1;
//           const key = `${y}-${padL(m)}`;
//           monthlyMap.set(key, {
//             date: key, label: key,
//             year: y, month: m,
//             bucket: makeBucket(), count: 0,
//             dailyMap: new Map()
//           });
//           cursor.setMonth(cursor.getMonth() + 1);
//         }

//         bookings.forEach((b) => {
//           if (!b.appointmentDate) return;
//           const [y, m] = b.appointmentDate.split("-").map(Number);
//           const monthKey = `${y}-${padL(m)}`;

//           if (monthlyMap.has(monthKey)) {
//             const monthRow = monthlyMap.get(monthKey);
//             aggregateBooking(b, monthRow.bucket);
//             monthRow.count += 1;

//             if (!monthRow.dailyMap.has(b.appointmentDate)) {
//               monthRow.dailyMap.set(b.appointmentDate, {
//                 date: b.appointmentDate,
//                 label: b.appointmentDate,
//                 bucket: makeBucket(),
//                 count: 0,
//               });
//             }
//             const dayRow = monthRow.dailyMap.get(b.appointmentDate);
//             aggregateBooking(b, dayRow.bucket);
//             dayRow.count += 1;
//           }
//         });

//         monthlyMap.forEach((row) => {
//           roundBucket(row.bucket);
//           const monthDataArr = Array.from(row.dailyMap.values())
//             .sort((a, b) => a.date.localeCompare(b.date))
//             .map(day => {
//               roundBucket(day.bucket);
//               return {
//                 date: day.date,
//                 label: day.label,
//                 count: day.count,
//                 categoryBreakdown: day.bucket,
//               };
//             });

//           rows.push({
//             date: row.date, label: row.label,
//             year: row.year, month: row.month,
//             count: row.count,
//             categoryBreakdown: row.bucket,
//             monthData: monthDataArr
//           });
//         });
//       }
//     }

//     // ═══════════════════════════════════════════════════════════
//     // 5.5️⃣ 🔥 ATTACH BANK CREDIT + CASH RECEIVED (Day-wise & Month-wise)
//     // ═══════════════════════════════════════════════════════════

//     // ✅ Helper: BankCredit doc ko normalized shape me convert karo
//     //    (row-level + __total__ dono ke liye same shape)
//     const mapCreditDoc = (bc) => ({
//       bankCredit: Number(bc.bankCredit) || 0,
//       cashReceived: Number(bc.cashReceived) || 0,
//       grandTotal: Number(bc.grandTotal) || 0,
//       creditedDiff: Number(bc.creditedDiff) || 0,
//       diffStatus: bc.diffStatus || "—",
//       cashDiff: Number(bc.cashDiff) || 0,
//       cashStatus: bc.cashStatus || "—",
//       retailPharmacy: bc.retailPharmacy || {},
//       savedBy: bc.savedBy || "Admin",
//       savedAt: bc.savedAt || null,
//     });

//     if (rows.length > 0) {
//       try {
//         if (isMonthlyView) {
//           // ✅ MONTHLY VIEW: har month ke andar ke saare din ka sum
//           const allCredits = await BankCredit.find({}).lean();

//           rows.forEach((r) => {
//             const monthKey = r.date; // e.g., "2026-10"
//             let monthlyRetail = { cash: 0, online: 0, footFall: 0, total: 0, due: 0, card: 0, insurance: 0 };
//             let monthlyBank = 0, monthlyCash = 0, monthlyGrand = 0;
//             let monthlyCreditDiff = 0, monthlyCashDiff = 0;

//             allCredits.forEach((bc) => {
//               const rk = bc.rowKey;
//               if (!rk) return;

//               const isMatch =
//                 rk === monthKey ||                       // direct monthly key
//                 rk.startsWith(monthKey + "-");           // daily key under this month

//               if (!isMatch) return;

//               if (bc.retailPharmacy) {
//                 monthlyRetail.cash += Number(bc.retailPharmacy.cash) || 0;
//                 monthlyRetail.online += Number(bc.retailPharmacy.online) || 0;
//                 monthlyRetail.footFall += Number(bc.retailPharmacy.footFall) || 0;
//                 monthlyRetail.total += Number(bc.retailPharmacy.total) || 0;
//                 monthlyRetail.due += Number(bc.retailPharmacy.due) || 0;
//                 monthlyRetail.card += Number(bc.retailPharmacy.card) || 0;
//                 monthlyRetail.insurance += Number(bc.retailPharmacy.insurance) || 0;
//               }
//               monthlyBank += Number(bc.bankCredit) || 0;
//               monthlyCash += Number(bc.cashReceived) || 0;
//               monthlyGrand += Number(bc.grandTotal) || 0;
//               monthlyCreditDiff += Number(bc.creditedDiff) || 0;
//               monthlyCashDiff += Number(bc.cashDiff) || 0;
//             });

//             const hasData =
//               monthlyRetail.total > 0 ||
//               monthlyBank > 0 ||
//               monthlyCash > 0;

//             if (hasData) {
//               // diffStatus derive karo
//               let diffStatus = "—";
//               if (monthlyBank || monthlyGrand) {
//                 const abs = Math.abs(monthlyCreditDiff);
//                 diffStatus = abs < 0.5 ? "MATCHED" : monthlyCreditDiff > 0 ? "CREDIT MORE" : "CREDIT LESS";
//               }

//               let cashStatus = "—";
//               if (monthlyCash) {
//                 const abs = Math.abs(monthlyCashDiff);
//                 cashStatus = abs < 0.5 ? "MATCHED" : monthlyCashDiff > 0 ? "RCVD MORE" : "RCVD LESS";
//               }

//               r.bankCredit = {
//                 bankCredit: monthlyBank,
//                 cashReceived: monthlyCash,          // ✅ NEW
//                 grandTotal: monthlyGrand,
//                 creditedDiff: monthlyCreditDiff,
//                 diffStatus,
//                 cashDiff: monthlyCashDiff,          // ✅ NEW
//                 cashStatus,                         // ✅ NEW
//                 retailPharmacy: monthlyRetail,
//               };
//             } else {
//               r.bankCredit = null;
//             }
//           });

//         } else {
//           // ✅ DAILY VIEW: exact rowKey match
//           const rowKeys = rows.map((r) => r.date);
//           const perRowCredits = await BankCredit.find({
//             rowKey: { $in: rowKeys },
//           }).lean();

//           const creditMap = new Map();
//           perRowCredits.forEach((bc) => creditMap.set(bc.rowKey, bc));

//           rows.forEach((r) => {
//             const bc = creditMap.get(r.date);
//             r.bankCredit = bc ? mapCreditDoc(bc) : null;

//             // ✅ Frontend `r.cashReceived` bhi padhta hai (fallback ke liye)
//             r.cashReceived = bc ? (Number(bc.cashReceived) || 0) : null;
//           });
//         }
//       } catch (bcErr) {
//         console.warn("Per-row bank credit fetch failed:", bcErr.message);
//         rows.forEach((r) => {
//           r.bankCredit = null;
//           r.cashReceived = null;
//         });
//       }
//     }

//     // ═══════════════════════════════════════════════════════════
//     // 6️⃣ FETCH OVERALL BANK CREDIT (only __total__ rowKey)
//     // ═══════════════════════════════════════════════════════════
//     let bankCreditData = null;
//     if (resolvedFrom && resolvedTo) {
//       try {
//         const totalDoc = await BankCredit.findOne({
//           rowKey: "__total__",
//         }).lean();

//         bankCreditData = totalDoc ? mapCreditDoc(totalDoc) : null;
//       } catch (bcErr) {
//         console.warn("Bank credit fetch failed (non-blocking):", bcErr.message);
//       }
//     }

//     // ═══════════════════════════════════════════════════════════
//     // 7️⃣ RESPONSE
//     // ═══════════════════════════════════════════════════════════
//     return res.status(200).json({
//       success: true,
//       message: "Revenue analytics fetched successfully",
//       count: bookings.length,
//       categoryBreakdown,
//       rows,
//       bankCredit: bankCreditData || null,
//       // ✅ Top-level cashReceived (frontend fallback ke liye)
//       cashReceived: bankCreditData?.cashReceived ?? null,
//       dateRange: { from: resolvedFrom, to: resolvedTo },
//     });

//   } catch (error) {
//     console.error("Error in revenue-analytics:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Failed to fetch revenue analytics",
//       error: error.message,
//     });
//   }
// });


// ═══════════════════════════════════════════════════════════════════════
// NEW: Optimized Revenue Analytics API
// File: routes/appointmentSlots.js (or wherever your routes are)
// Add this new route ALONGSIDE your existing /getallbookings route
// ═══════════════════════════════════════════════════════════════════════


// ═══════════════════════════════════════════════════════════════════════
// NEW: Optimized Revenue Analytics API
// File: routes/appointmentSlots.js (or wherever your routes are)
// Add this new route ALONGSIDE your existing /getallbookings route
// ═══════════════════════════════════════════════════════════════════════
router.get("/revenue-analytics", async (req, res) => {
  try {
    // ═══════════════════════════════════════════════════════════
    // 1️⃣ BUILD MONGO QUERY
    // ═══════════════════════════════════════════════════════════
    const mongoQuery = { isActive: { $ne: false } };
    const { from, to, timeFilter } = req.query;

    let resolvedFrom = from || null;
    let resolvedTo = to || null;

    if (from || to) {
      const dateFilter = {};
      if (from) dateFilter.$gte = from;
      if (to) dateFilter.$lte = to;
      mongoQuery.appointmentDate = dateFilter;
    } else if (timeFilter && timeFilter !== "All") {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const padFn = (n) => String(n).padStart(2, "0");
      const fmtD = (d) => `${d.getFullYear()}-${padFn(d.getMonth() + 1)}-${padFn(d.getDate())}`;

      let fromDate = null, toDate = null;

      if (timeFilter === "today") { fromDate = fmtD(today); toDate = fromDate; }
      else if (timeFilter === "yesterday") { const y = new Date(today); y.setDate(y.getDate() - 1); fromDate = fmtD(y); toDate = fromDate; }
      else if (timeFilter === "thisWeek") {
        const dow = today.getDay(); const diff = dow === 0 ? 6 : dow - 1;
        const mon = new Date(today); mon.setDate(mon.getDate() - diff);
        fromDate = fmtD(mon); toDate = fmtD(today);
      } else if (timeFilter === "thisMonth") {
        const first = new Date(today.getFullYear(), today.getMonth(), 1);
        const last = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        fromDate = fmtD(first); toDate = fmtD(last);
      } else if (timeFilter === "lastMonth") {
        const first = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        const last = new Date(today.getFullYear(), today.getMonth(), 0);
        fromDate = fmtD(first); toDate = fmtD(last);
      } else if (timeFilter === "thisYear") {
        const first = new Date(today.getFullYear(), 0, 1);
        const last = new Date(today.getFullYear(), 11, 31);
        fromDate = fmtD(first); toDate = fmtD(last);
      }

      if (fromDate && toDate) {
        mongoQuery.appointmentDate = { $gte: fromDate, $lte: toDate };
        resolvedFrom = fromDate;
        resolvedTo = toDate;
      }
    }

    // ═══════════════════════════════════════════════════════════
    // 2️⃣ FETCH
    // ═══════════════════════════════════════════════════════════
    const bookings = await Appointment.find(mongoQuery)
      .select({
        appointmentDate: 1, paymentType: 1, paymentStatus: 1, amountPaid: 1,
        finalPayable: 1, finalPayableAmount: 1, grandTotal: 1, totalAmount: 1,
        labTotal: 1, medicineTotal: 1, services: 1, serviceItems: 1,
        labItems: 1, medicineItems: 1, categoryPayment: 1, reviews: 1, isActive: 1,
      })
      .lean();

    // ═══════════════════════════════════════════════════════════
    // 3️⃣ HELPERS
    // ═══════════════════════════════════════════════════════════
    const classifyService = (svc) => {
      if (!svc) return "clinic";
      const cat = (svc.category || svc.serviceCategory || svc.type || "").toString().toLowerCase();
      const name = (svc.name || "").toString().toLowerCase();
      if (cat.includes("pharm") || cat.includes("medic") || name.includes("pharm") || name.includes("medic")) return "pharmacy";
      if (cat.includes("lab") || cat.includes("test") || cat.includes("diagnos") || name.includes("lab") || name.includes("test")) return "lab";
      return "clinic";
    };

    const addToBucket = (bucket, mode, amount) => {
      if (!amount || amount <= 0) return;
      let m = String(mode || "").trim().toLowerCase();

      // ✅ Wallet → online
      if (m === "wallet") m = "online";

      // ✅ Card ke saare variants → online
      if (
        m === "card" ||
        m === "credit card" ||      // 👈 YEH ADD KARO (aapka exact case)
        m === "debit card" ||
        m === "creditcard" ||
        m === "debitcard" ||
        m.includes("card")
      ) {
        m = "online";
      }

      if (m === "cash") bucket.cash += amount;
      else if (m === "online") bucket.online += amount;
      else if (m === "insurance") bucket.insurance += amount;
    };

    // per-service discount ke baad ka net price (₹ ya %)
    const svcNet = (s) => {
      const price = Number(s?.price) || 0;
      const d = Number(s?.discount) || 0;
      const disc = s?.discountType === "%" ? (price * d) / 100 : d;
      return Math.max(0, price - disc);
    };

    // lab / pharmacy item ka net price (item discount ke baad)
    const itemNet = (i) => {
      const p = Number(i?.price) || 0, d = Number(i?.discount) || 0;
      return Math.max(0, p - (i?.discountType === "%" ? (p * d) / 100 : d));
    };

    // item me kitna paisa mila: Paid => poora net, Partial => paidAmount (net se cap)
    const itemPaid = (i) => {
      const net = itemNet(i);
      if ((i?.paymentStatus || "").toLowerCase() === "paid") return net;
      return Math.min(Number(i?.paidAmount) || 0, net);
    };

    const makeBucket = () => ({
      clinic: { total: 0, cash: 0, online: 0, card: 0, insurance: 0, due: 0, footFall: 0 },
      lab: { total: 0, cash: 0, online: 0, card: 0, insurance: 0, due: 0, footFall: 0 },
      pharmacy: { total: 0, cash: 0, online: 0, card: 0, insurance: 0, due: 0, footFall: 0 },
    });

    const aggregateBooking = (b, categoryBreakdown) => {
      const labItemsArr = Array.isArray(b.labItems) ? b.labItems : [];
      const medItemsArr = Array.isArray(b.medicineItems) ? b.medicineItems : [];
      const hasLabItems = labItemsArr.length > 0;
      const hasMedItems = medItemsArr.length > 0;

      const baseServices =
        (Array.isArray(b.services) && b.services.length > 0 && b.services) ||
        (Array.isArray(b.serviceItems) && b.serviceItems.length > 0 && b.serviceItems) ||
        [];

      let clinic = 0, lab = 0, pharmacy = 0;
      baseServices.forEach((s) => {
        const price = svcNet(s);
        if (price <= 0) return;
        const cat = classifyService(s);
        if (cat === "lab") lab += price;
        else if (cat === "pharmacy") pharmacy += price;
        else clinic += price;
      });

      if (hasLabItems) lab = labItemsArr.reduce((sum, item) => sum + itemNet(item), 0);
      else lab = Math.max(lab, Number(b.labTotal) || 0);

      if (hasMedItems) pharmacy = medItemsArr.reduce((sum, item) => sum + itemNet(item), 0);
      else pharmacy = Math.max(pharmacy, Number(b.medicineTotal) || 0);

      (Array.isArray(b.reviews) ? b.reviews : []).forEach((r) => {
        clinic += Number(r.price) || 0;
      });

      const cp = b.categoryPayment || {};

      // ✅ FIX: paidAmount ko total se cap karo — phantom amount (jaise 2000) na aaye
      const clinicPaid = Math.min(Number(cp.clinic?.paidAmount) || 0, clinic);

      const labPaid = Math.min(
        hasLabItems
          ? labItemsArr.reduce((sum, item) => sum + itemPaid(item), 0)
          : (Number(cp.lab?.paidAmount) || 0),
        lab
      );

      const pharmacyPaid = Math.min(
        hasMedItems
          ? medItemsArr.reduce((sum, item) => sum + itemPaid(item), 0)
          : (Number(cp.pharmacy?.paidAmount) || 0),
        pharmacy
      );

      const clinicDue = Math.max(0, clinic - clinicPaid);
      const labDue = Math.max(0, lab - labPaid);
      const pharmacyDue = Math.max(0, pharmacy - pharmacyPaid);

      if (clinic > 0) categoryBreakdown.clinic.footFall += 1;
      if (lab > 0) categoryBreakdown.lab.footFall += 1;
      if (pharmacy > 0) categoryBreakdown.pharmacy.footFall += 1;

      const fallbackMode = (b.paymentType || "cash").toString().toLowerCase();

      categoryBreakdown.clinic.total += clinic;
      categoryBreakdown.clinic.due += clinicDue;
      const clinicServicesForMode = baseServices.filter((s) => classifyService(s) === "clinic");
      let clinicPaidDistributed = 0;
      if (clinicServicesForMode.length > 0 && clinicServicesForMode.some((s) => s.paymentMode && String(s.paymentMode).trim() !== "")) {
        clinicServicesForMode.forEach((svc) => {
          if ((svc.paymentStatus || "").toLowerCase() !== "paid") return;
          const price = svcNet(svc);
          addToBucket(categoryBreakdown.clinic, svc.paymentMode, price);
          clinicPaidDistributed += price;
        });
      }
      const clinicRemaining = Math.max(0, clinicPaid - clinicPaidDistributed);
      if (clinicRemaining > 0) addToBucket(categoryBreakdown.clinic, fallbackMode, clinicRemaining);

      categoryBreakdown.lab.total += lab;
      categoryBreakdown.lab.due += labDue;
      if (hasLabItems) {
        labItemsArr.forEach((item) => {
          const paidAmt = itemPaid(item);
          if (paidAmt <= 0) return;
          addToBucket(categoryBreakdown.lab, item.paymentMode || fallbackMode, paidAmt);
        });
      } else if (labPaid > 0) {
        addToBucket(categoryBreakdown.lab, fallbackMode, labPaid);
      }

      categoryBreakdown.pharmacy.total += pharmacy;
      categoryBreakdown.pharmacy.due += pharmacyDue;
      if (hasMedItems) {
        medItemsArr.forEach((item) => {
          const paidAmt = itemPaid(item);
          if (paidAmt <= 0) return;
          addToBucket(categoryBreakdown.pharmacy, item.paymentMode || fallbackMode, paidAmt);
        });
      } else if (pharmacyPaid > 0) {
        addToBucket(categoryBreakdown.pharmacy, fallbackMode, pharmacyPaid);
      }
    };

    const roundBucket = (bucket) => {
      Object.keys(bucket).forEach((cat) => {
        Object.keys(bucket[cat]).forEach((k) => {
          if (k === "footFall") bucket[cat][k] = Number(bucket[cat][k]) || 0;
          else bucket[cat][k] = Math.round(bucket[cat][k]);
        });
      });
    };

    // ═══════════════════════════════════════════════════════════
    // 4️⃣ OVERALL AGGREGATE
    // ═══════════════════════════════════════════════════════════
    const categoryBreakdown = makeBucket();
    bookings.forEach((b) => aggregateBooking(b, categoryBreakdown));
    roundBucket(categoryBreakdown);

    // ═══════════════════════════════════════════════════════════
    // 5️⃣ BUILD ROWS — daily (≤31 days) or monthly (>31 days)
    // ═══════════════════════════════════════════════════════════
    const padL = (n) => String(n).padStart(2, "0");
    const fmtDateL = (d) => `${d.getFullYear()}-${padL(d.getMonth() + 1)}-${padL(d.getDate())}`;
    const parseYMD = (s) => {
      const [y, m, d] = s.split("-").map(Number);
      return new Date(y, m - 1, d);
    };

    const rows = [];
    let isMonthlyView = false;

    if (resolvedFrom && resolvedTo) {
      const fromD = parseYMD(resolvedFrom);
      const toD = parseYMD(resolvedTo);
      const diffDays = Math.round((toD - fromD) / (1000 * 60 * 60 * 24)) + 1;

      if (diffDays <= 31) {
        const dailyMap = new Map();
        for (let i = 0; i < diffDays; i++) {
          const d = new Date(fromD);
          d.setDate(d.getDate() + i);
          const key = fmtDateL(d);
          dailyMap.set(key, { date: key, label: key, bucket: makeBucket(), count: 0 });
        }

        bookings.forEach((b) => {
          const key = b.appointmentDate;
          if (!dailyMap.has(key)) return;
          const row = dailyMap.get(key);
          aggregateBooking(b, row.bucket);
          row.count += 1;
        });

        dailyMap.forEach((row) => {
          roundBucket(row.bucket);
          rows.push({
            date: row.date,
            label: row.label,
            count: row.count,
            categoryBreakdown: row.bucket,
          });
        });
      } else {
        isMonthlyView = true;
        const monthlyMap = new Map();
        const cursor = new Date(fromD.getFullYear(), fromD.getMonth(), 1);
        const endMonth = new Date(toD.getFullYear(), toD.getMonth(), 1);

        while (cursor <= endMonth) {
          const y = cursor.getFullYear();
          const m = cursor.getMonth() + 1;
          const key = `${y}-${padL(m)}`;
          monthlyMap.set(key, {
            date: key, label: key,
            year: y, month: m,
            bucket: makeBucket(), count: 0,
            dailyMap: new Map()
          });
          cursor.setMonth(cursor.getMonth() + 1);
        }

        bookings.forEach((b) => {
          if (!b.appointmentDate) return;
          const [y, m] = b.appointmentDate.split("-").map(Number);
          const monthKey = `${y}-${padL(m)}`;

          if (monthlyMap.has(monthKey)) {
            const monthRow = monthlyMap.get(monthKey);
            aggregateBooking(b, monthRow.bucket);
            monthRow.count += 1;

            if (!monthRow.dailyMap.has(b.appointmentDate)) {
              monthRow.dailyMap.set(b.appointmentDate, {
                date: b.appointmentDate,
                label: b.appointmentDate,
                bucket: makeBucket(),
                count: 0,
              });
            }
            const dayRow = monthRow.dailyMap.get(b.appointmentDate);
            aggregateBooking(b, dayRow.bucket);
            dayRow.count += 1;
          }
        });

        monthlyMap.forEach((row) => {
          roundBucket(row.bucket);
          const monthDataArr = Array.from(row.dailyMap.values())
            .sort((a, b) => a.date.localeCompare(b.date))
            .map(day => {
              roundBucket(day.bucket);
              return {
                date: day.date,
                label: day.label,
                count: day.count,
                categoryBreakdown: day.bucket,
              };
            });

          rows.push({
            date: row.date, label: row.label,
            year: row.year, month: row.month,
            count: row.count,
            categoryBreakdown: row.bucket,
            monthData: monthDataArr
          });
        });
      }
    }

    // ═══════════════════════════════════════════════════════════
    // 5.5️⃣ 🔥 ATTACH BANK CREDIT + CASH RECEIVED (Day-wise & Month-wise)
    // ═══════════════════════════════════════════════════════════
    const mapCreditDoc = (bc) => ({
      bankCredit: Number(bc.bankCredit) || 0,
      cashReceived: Number(bc.cashReceived) || 0,
      grandTotal: Number(bc.grandTotal) || 0,
      creditedDiff: Number(bc.creditedDiff) || 0,
      diffStatus: bc.diffStatus || "—",
      cashDiff: Number(bc.cashDiff) || 0,
      cashStatus: bc.cashStatus || "—",
      cashDenominations: Array.isArray(bc.cashDenominations)
        ? bc.cashDenominations.map((d) => ({
          denomination: Number(d.denomination) || 0,
          qty: Number(d.qty) || 0,
          amount: Number(d.amount) || 0,
        }))
        : [],
      // ✅ NEW: Admin-entered denominations
      rcvdCashDenominations: Array.isArray(bc.rcvdCashDenominations)
        ? bc.rcvdCashDenominations.map((d) => ({
          denomination: Number(d.denomination) || 0,
          qty: Number(d.qty) || 0,
          amount: Number(d.amount) || 0,
        }))
        : [],
      // ✅ NEW: Clinic / Lab cash denominations
      clinicCashDenominations: Array.isArray(bc.clinicCashDenominations)
        ? bc.clinicCashDenominations.map((d) => ({
          denomination: Number(d.denomination) || 0,
          qty: Number(d.qty) || 0,
          amount: Number(d.amount) || 0,
        }))
        : [],
      labCashDenominations: Array.isArray(bc.labCashDenominations)
        ? bc.labCashDenominations.map((d) => ({
          denomination: Number(d.denomination) || 0,
          qty: Number(d.qty) || 0,
          amount: Number(d.amount) || 0,
        }))
        : [],
      clinicRcvdCashDenominations: Array.isArray(bc.clinicRcvdCashDenominations)
        ? bc.clinicRcvdCashDenominations.map((d) => ({
          denomination: Number(d.denomination) || 0,
          qty: Number(d.qty) || 0,
          amount: Number(d.amount) || 0,
        }))
        : [],
      labRcvdCashDenominations: Array.isArray(bc.labRcvdCashDenominations)
        ? bc.labRcvdCashDenominations.map((d) => ({
          denomination: Number(d.denomination) || 0,
          qty: Number(d.qty) || 0,
          amount: Number(d.amount) || 0,
        }))
        : [],
      clinicRcvdCashReceived: Number(bc.clinicRcvdCashReceived) || 0,
      labRcvdCashReceived: Number(bc.labRcvdCashReceived) || 0,
      clinicCashReceived: Number(bc.clinicCashReceived) || 0,
      labCashReceived: Number(bc.labCashReceived) || 0,
      retailPharmacy: bc.retailPharmacy || {},
      savedBy: bc.savedBy || "Admin",
      savedAt: bc.savedAt || null,
      reconciledBy: bc.reconciledBy || "",
      reconciledAt: bc.reconciledAt || null,
      adminCashRcvd: !!bc.adminCashRcvd,
      adminCashRcvdAt: bc.adminCashRcvdAt || null,
      adminCashRcvdBy: bc.adminCashRcvdBy || "",
    });
    if (rows.length > 0) {
      try {
        if (isMonthlyView) {
          const allCredits = await BankCredit.find({}).lean();

          rows.forEach((r) => {
            const monthKey = r.date;
            let monthlyRetail = { cash: 0, online: 0, footFall: 0, total: 0, due: 0, card: 0, insurance: 0 };
            let monthlyBank = 0, monthlyCash = 0, monthlyGrand = 0;
            let monthlyCreditDiff = 0, monthlyCashDiff = 0;

            allCredits.forEach((bc) => {
              const rk = bc.rowKey;
              if (!rk) return;

              const isMatch =
                rk === monthKey ||
                rk.startsWith(monthKey + "-");

              if (!isMatch) return;

              if (bc.retailPharmacy) {
                monthlyRetail.cash += Number(bc.retailPharmacy.cash) || 0;
                monthlyRetail.online += Number(bc.retailPharmacy.online) || 0;
                monthlyRetail.footFall += Number(bc.retailPharmacy.footFall) || 0;
                monthlyRetail.total += Number(bc.retailPharmacy.total) || 0;
                monthlyRetail.due += Number(bc.retailPharmacy.due) || 0;
                monthlyRetail.card += Number(bc.retailPharmacy.card) || 0;
                monthlyRetail.insurance += Number(bc.retailPharmacy.insurance) || 0;
              }
              monthlyBank += Number(bc.bankCredit) || 0;
              monthlyCash += Number(bc.cashReceived) || 0;
              monthlyGrand += Number(bc.grandTotal) || 0;
              monthlyCreditDiff += Number(bc.creditedDiff) || 0;
              monthlyCashDiff += Number(bc.cashDiff) || 0;
            });

            const hasData =
              monthlyRetail.total > 0 ||
              monthlyBank > 0 ||
              monthlyCash > 0;

            if (!Array.isArray(r.monthData)) r.monthData = [];
            const existingDays = new Set(r.monthData.map((d) => d.date));
            allCredits.forEach((bc) => {
              const rk = bc.rowKey;
              if (rk && rk.length === 10 && rk.startsWith(monthKey + "-") && !existingDays.has(rk)) {
                existingDays.add(rk);
                r.monthData.push({ date: rk, label: rk, count: 0, categoryBreakdown: makeBucket() });
              }
            });
            r.monthData.sort((x, y) => x.date.localeCompare(y.date));
            r.monthData.forEach((d) => {
              const dayCredit = allCredits.find((bc) => bc.rowKey === d.date);
              d.bankCredit = dayCredit ? mapCreditDoc(dayCredit) : null;
              d.cashReceived = dayCredit ? (Number(dayCredit.cashReceived) || 0) : null;
            });

            if (hasData) {
              let diffStatus = "—";
              if (monthlyBank || monthlyGrand) {
                const abs = Math.abs(monthlyCreditDiff);
                diffStatus = abs < 0.5 ? "MATCHED" : monthlyCreditDiff > 0 ? "CREDIT MORE" : "CREDIT LESS";
              }

              let cashStatus = "—";
              if (monthlyCash) {
                const abs = Math.abs(monthlyCashDiff);
                cashStatus = abs < 0.5 ? "MATCHED" : monthlyCashDiff > 0 ? "RCVD MORE" : "RCVD LESS";
              }

              r.bankCredit = {
                bankCredit: monthlyBank,
                cashReceived: monthlyCash,
                grandTotal: monthlyGrand,
                creditedDiff: monthlyCreditDiff,
                diffStatus,
                cashDiff: monthlyCashDiff,
                cashStatus,
                retailPharmacy: monthlyRetail,
              };
            } else {
              r.bankCredit = null;
            }
          });

        } else {
          const rowKeys = rows.map((r) => r.date);
          const perRowCredits = await BankCredit.find({
            rowKey: { $in: rowKeys },
          }).lean();

          const creditMap = new Map();
          perRowCredits.forEach((bc) => creditMap.set(bc.rowKey, bc));

          rows.forEach((r) => {
            const bc = creditMap.get(r.date);
            r.bankCredit = bc ? mapCreditDoc(bc) : null;
            r.cashReceived = bc ? (Number(bc.cashReceived) || 0) : null;
          });
        }
      } catch (bcErr) {
        console.warn("Per-row bank credit fetch failed:", bcErr.message);
        rows.forEach((r) => {
          r.bankCredit = null;
          r.cashReceived = null;
        });
      }
    }

    // ═══════════════════════════════════════════════════════════
    // 6️⃣ FETCH OVERALL BANK CREDIT (only __total__ rowKey)
    // ═══════════════════════════════════════════════════════════
    let bankCreditData = null;
    if (resolvedFrom && resolvedTo) {
      try {
        const totalDoc = await BankCredit.findOne({
          rowKey: "__total__",
        }).lean();

        bankCreditData = totalDoc ? mapCreditDoc(totalDoc) : null;
      } catch (bcErr) {
        console.warn("Bank credit fetch failed (non-blocking):", bcErr.message);
      }
    }

    // ═══════════════════════════════════════════════════════════
    // 7️⃣ RESPONSE
    // ═══════════════════════════════════════════════════════════
    return res.status(200).json({
      success: true,
      message: "Revenue analytics fetched successfully",
      count: bookings.length,
      categoryBreakdown,
      rows,
      bankCredit: bankCreditData || null,
      cashReceived: bankCreditData?.cashReceived ?? null,
      dateRange: { from: resolvedFrom, to: resolvedTo },
    });

  } catch (error) {
    console.error("Error in revenue-analytics:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch revenue analytics",
      error: error.message,
    });
  }
});
router.post("/save-bank-credit", async (req, res) => {
  try {
    const {
      fromDate,
      toDate,
      rowKey,
      bankCredit,
      cashReceived,
      grandTotal,
      creditedDiff,
      diffStatus,
      cashDiff,
      cashStatus,
      cashDenominations,        // employee-side
      rcvdCashDenominations,    // ✅ NEW admin-side
      clinicCashDenominations,  // ✅ NEW clinic cash notes
      labCashDenominations,     // ✅ NEW lab cash notes (employee side)
      clinicRcvdCashDenominations, // ✅ NEW clinic cash notes (admin received)
      labRcvdCashDenominations,    // ✅ NEW lab cash notes (admin received)
      clinicRcvdCashReceived,
      labRcvdCashReceived,
      clinicCashReceived,
      labCashReceived,
      savedBy,
      reconciledBy, // ✅ NEW: reconcile karne wale ka naam
      adminCashRcvd,   // ✅ NEW: Rcv button (true => cash received confirm)
      adminCashRcvdBy, // ✅ NEW: kisne Rcv kiya
      notes,
      retailPharmacy,
    } = req.body;

    if (!fromDate || !toDate) {
      return res.status(400).json({ success: false, message: "fromDate and toDate are required" });
    }

    const bc = bankCredit === undefined || bankCredit === null ? 0 : Number(bankCredit) || 0;
    if (bc < 0) return res.status(400).json({ success: false, message: "bankCredit cannot be negative" });

    const cr = cashReceived === undefined || cashReceived === null ? 0 : Number(cashReceived) || 0;
    if (cr < 0) return res.status(400).json({ success: false, message: "cashReceived cannot be negative" });

    const safeNum = (v) => { const n = Number(v); return isNaN(n) ? 0 : n; };

    const rp = retailPharmacy || {};
    const retailPharmacyData = {
      cash: safeNum(rp.cash),
      online: safeNum(rp.online),
      due: safeNum(rp.due),
      total: safeNum(rp.total) || safeNum(rp.cash) + safeNum(rp.online),
      card: safeNum(rp.card),
      insurance: safeNum(rp.insurance),
      footFall: safeNum(rp.footFall),
    };

    const VALID_DENOMS = [500, 200, 100, 50, 20, 10, 5, 2, 1];
    const sanitizeDenoms = (arr) =>
      Array.isArray(arr)
        ? arr
          .map((d) => {
            const denomination = Number(d?.denomination);
            const qty = Number(d?.qty) || 0;
            if (!VALID_DENOMS.includes(denomination)) return null;
            if (qty <= 0) return null;
            return { denomination, qty, amount: denomination * qty };
          })
          .filter(Boolean)
          .sort((a, b) => b.denomination - a.denomination)
        : [];

    const gt = Number(grandTotal) || 0;

    const bDiff = creditedDiff !== undefined ? Number(creditedDiff) : bc - gt;
    const bAbsDiff = Math.abs(bDiff);
    let bStatus = diffStatus;
    if (!bStatus) {
      if (!bc && !gt) bStatus = "—";
      else if (bAbsDiff < 0.5) bStatus = "MATCHED";
      else if (bDiff > 0) bStatus = "CREDIT MORE";
      else bStatus = "CREDIT LESS";
    }

    const cDiff = cashDiff !== undefined ? Number(cashDiff) : 0;
    const cAbsDiff = Math.abs(cDiff);
    let cStatus = cashStatus;
    if (!cStatus) {
      if (!cr) cStatus = "—";
      else if (cAbsDiff < 0.5) cStatus = "MATCHED";
      else if (cDiff > 0) cStatus = "RCVD MORE";
      else cStatus = "RCVD LESS";
    }

    const normalizedRowKey = rowKey ? String(rowKey).trim() : null;
    const filter = normalizedRowKey
      ? { rowKey: normalizedRowKey }
      : { fromDate, toDate, rowKey: null };

    // ✅ Build $set dynamically — sirf wahi fields set honge jo request me bheji gayi hain
    const setFields = {
      fromDate,
      toDate,
      rowKey: normalizedRowKey,
      bankCredit: bc,
      grandTotal: gt,
      creditedDiff: bDiff,
      diffStatus: bStatus,
      notes: notes || "",
      retailPharmacy: retailPharmacyData,
    };

    // ✅ Kisne save kiya (savedBy) — sirf tab update hoga jab bheja gaya ho; reconcile-only save me purana savedBy safe rahe
    const setOnInsertFields = {}; // ✅ savedBy sirf pehli baar (naya record) — update me purana naam safe
    const savedByName = typeof savedBy === "string" ? savedBy.trim() : "";
    const reconciledByName = typeof reconciledBy === "string" ? reconciledBy.trim() : "";
    if (savedByName) {
      setFields.savedBy = savedByName;
      setFields.savedAt = new Date();
    } else if (!reconciledByName) {
      setOnInsertFields.savedBy = req.user?.name || req.user?.employeeName || "Admin";
      setOnInsertFields.savedAt = new Date();
    }
    // ✅ Reconciled By (+ time)
    if (reconciledByName) {
      setFields.reconciledBy = reconciledByName;
      setFields.reconciledAt = new Date();
    }

    // ✅ Rcv button: adminCashRcvd true + timestamp + by (sirf tab jab request me true aaye)
    if (adminCashRcvd === true || adminCashRcvd === "true") {
      setFields.adminCashRcvd = true;
      setFields.adminCashRcvdAt = new Date();
      setFields.adminCashRcvdBy =
        (typeof adminCashRcvdBy === "string" && adminCashRcvdBy.trim()) ||
        reconciledByName || req.user?.name || req.user?.employeeName || "Admin";
    }

    // ✅ Cash reconciliation fields: sirf tab set honge jab request me aaye (warna purana saved data safe rahe)
    if (cashReceived !== undefined) setFields.cashReceived = cr;
    if (cashDiff !== undefined || cashStatus !== undefined || cashReceived !== undefined) {
      setFields.cashDiff = cDiff;
      setFields.cashStatus = cStatus;
    }

    if (Array.isArray(cashDenominations)) {
      setFields.cashDenominations = sanitizeDenoms(cashDenominations);
    }
    if (Array.isArray(rcvdCashDenominations)) {
      setFields.rcvdCashDenominations = sanitizeDenoms(rcvdCashDenominations);
    }

    // ✅ Clinic / Lab cash denominations (sirf tab jab bheje gaye)
    if (Array.isArray(clinicCashDenominations)) {
      setFields.clinicCashDenominations = sanitizeDenoms(clinicCashDenominations);
    }
    if (Array.isArray(labCashDenominations)) {
      setFields.labCashDenominations = sanitizeDenoms(labCashDenominations);
    }
    if (Array.isArray(clinicRcvdCashDenominations)) {
      setFields.clinicRcvdCashDenominations = sanitizeDenoms(clinicRcvdCashDenominations);
    }
    if (Array.isArray(labRcvdCashDenominations)) {
      setFields.labRcvdCashDenominations = sanitizeDenoms(labRcvdCashDenominations);
    }
    if (clinicRcvdCashReceived !== undefined) setFields.clinicRcvdCashReceived = safeNum(clinicRcvdCashReceived);
    if (labRcvdCashReceived !== undefined) setFields.labRcvdCashReceived = safeNum(labRcvdCashReceived);
    if (clinicCashReceived !== undefined) setFields.clinicCashReceived = safeNum(clinicCashReceived);
    if (labCashReceived !== undefined) setFields.labCashReceived = safeNum(labCashReceived);

    const savedRecord = await BankCredit.findOneAndUpdate(
      filter,
      { $set: setFields, ...(Object.keys(setOnInsertFields).length ? { $setOnInsert: setOnInsertFields } : {}) },
      { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );

    return res.status(200).json({
      success: true,
      message: "Bank credit & cash received saved successfully",
      data: savedRecord,
    });
  } catch (error) {
    console.error("Error saving bank credit:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to save bank credit",
      error: error.message,
    });
  }
});
// ✅ GET ALL INACTIVE BOOKINGS
// Route: GET /getallinactivebookings
router.get("/getallinactivebookings", async (req, res) => {
  try {
    // ✅ Sirf INACTIVE bookings — latest created first
    const inactiveFilter = { isActive: false };
    if (req.clientId) inactiveFilter.clientId = req.clientId;
    const bookings = await Appointment.find(inactiveFilter).sort({ createdAt: -1 });

    // ✅ Transform each booking — merge review total into finalPayable
    const transformedBookings = bookings.map((booking) => {
      const b = booking.toObject ? booking.toObject() : booking;

      // ✅ Calculate review services total
      const reviewsArray = Array.isArray(b.reviews) ? b.reviews : [];
      const reviewServicesTotal = reviewsArray.reduce(
        (sum, r) => sum + (Number(r.price) || 0),
        0
      );

      // ✅ Calculate services total
      const servicesArray = Array.isArray(b.services) ? b.services : [];
      const servicesTotal = servicesArray.reduce(
        (sum, s) => sum + (Number(s.price) || 0),
        0
      );

      // ✅ Calculate original totals
      const originalFinalPayable =
        Number(b.finalPayable) ||
        Number(b.finalPayableAmount) ||
        Number(b.grandTotal) ||
        Number(b.totalAmount) ||
        servicesTotal ||
        0;

      // ✅ NEW Total = original finalPayable + review services total
      const newFinalPayable = originalFinalPayable + reviewServicesTotal;
      const newTotalAmount = Number(b.totalAmount || 0) + reviewServicesTotal;
      const newGrandTotal = Number(b.grandTotal || 0) + reviewServicesTotal;
      const newSubtotal = Number(b.subtotal || 0) + reviewServicesTotal;

      // ✅ Recalculate balance
      const amountPaid = Number(b.amountPaid) || 0;
      const newBalanceAmount = Math.max(0, newFinalPayable - amountPaid);

      // ✅ Recalculate payment status based on new total
      let newPaymentStatus = b.paymentStatus || "Pending";
      if (newFinalPayable > 0 && amountPaid >= newFinalPayable) {
        newPaymentStatus = "Paid";
      } else if (amountPaid > 0 && amountPaid < newFinalPayable) {
        newPaymentStatus = "Partial";
      } else if (amountPaid === 0 && newFinalPayable > 0) {
        newPaymentStatus = b.paymentStatus === "Due" ? "Due" : "Pending";
      }

      // ✅ Return updated booking with merged amounts
      return {
        ...b,
        _originalFinalPayable: originalFinalPayable,
        _reviewServicesTotal: reviewServicesTotal,

        finalPayable: newFinalPayable,
        finalPayableAmount: newFinalPayable,
        grandTotal: newGrandTotal,
        totalAmount: newTotalAmount,
        subtotal: newSubtotal,
        balanceAmount: newBalanceAmount,
        paymentStatus: newPaymentStatus,
        reviewServicesTotal,
      };
    });

    return res.status(200).json({
      success: true,
      count: transformedBookings.length,
      message: "All inactive bookings fetched successfully",
      bookings: transformedBookings,
    });

  } catch (error) {
    console.error("Error fetching inactive bookings:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch inactive bookings",
      error: error.message,
    });
  }
});

router.post("/save-bank-credit", async (req, res) => {
  try {
    const {
      fromDate,
      toDate,
      rowKey,
      bankCredit,
      cashReceived,
      grandTotal,
      creditedDiff,
      diffStatus,
      cashDiff,
      cashStatus,
      cashDenominations,        // employee-side
      rcvdCashDenominations,    // ✅ NEW admin-side
      clinicCashDenominations,  // ✅ NEW clinic cash notes
      labCashDenominations,     // ✅ NEW lab cash notes (employee side)
      clinicRcvdCashDenominations, // ✅ NEW clinic cash notes (admin received)
      labRcvdCashDenominations,    // ✅ NEW lab cash notes (admin received)
      clinicRcvdCashReceived,
      labRcvdCashReceived,
      clinicCashReceived,
      labCashReceived,
      savedBy,
      notes,
      retailPharmacy,
    } = req.body;

    if (!fromDate || !toDate) {
      return res.status(400).json({ success: false, message: "fromDate and toDate are required" });
    }

    const bc = bankCredit === undefined || bankCredit === null ? 0 : Number(bankCredit) || 0;
    if (bc < 0) return res.status(400).json({ success: false, message: "bankCredit cannot be negative" });

    const cr = cashReceived === undefined || cashReceived === null ? 0 : Number(cashReceived) || 0;
    if (cr < 0) return res.status(400).json({ success: false, message: "cashReceived cannot be negative" });

    const safeNum = (v) => { const n = Number(v); return isNaN(n) ? 0 : n; };

    const rp = retailPharmacy || {};
    const retailPharmacyData = {
      cash: safeNum(rp.cash),
      online: safeNum(rp.online),
      due: safeNum(rp.due),
      total: safeNum(rp.total) || safeNum(rp.cash) + safeNum(rp.online),
      card: safeNum(rp.card),
      insurance: safeNum(rp.insurance),
      footFall: safeNum(rp.footFall),
    };

    const VALID_DENOMS = [500, 200, 100, 50, 20, 10, 5, 2, 1];
    const sanitizeDenoms = (arr) =>
      Array.isArray(arr)
        ? arr
          .map((d) => {
            const denomination = Number(d?.denomination);
            const qty = Number(d?.qty) || 0;
            if (!VALID_DENOMS.includes(denomination)) return null;
            if (qty <= 0) return null;
            return { denomination, qty, amount: denomination * qty };
          })
          .filter(Boolean)
          .sort((a, b) => b.denomination - a.denomination)
        : [];

    const gt = Number(grandTotal) || 0;

    const bDiff = creditedDiff !== undefined ? Number(creditedDiff) : bc - gt;
    const bAbsDiff = Math.abs(bDiff);
    let bStatus = diffStatus;
    if (!bStatus) {
      if (!bc && !gt) bStatus = "—";
      else if (bAbsDiff < 0.5) bStatus = "MATCHED";
      else if (bDiff > 0) bStatus = "CREDIT MORE";
      else bStatus = "CREDIT LESS";
    }

    const cDiff = cashDiff !== undefined ? Number(cashDiff) : 0;
    const cAbsDiff = Math.abs(cDiff);
    let cStatus = cashStatus;
    if (!cStatus) {
      if (!cr) cStatus = "—";
      else if (cAbsDiff < 0.5) cStatus = "MATCHED";
      else if (cDiff > 0) cStatus = "RCVD MORE";
      else cStatus = "RCVD LESS";
    }

    const normalizedRowKey = rowKey ? String(rowKey).trim() : null;
    const filter = normalizedRowKey
      ? { rowKey: normalizedRowKey }
      : { fromDate, toDate, rowKey: null };

    // ✅ Build $set dynamically — sirf wahi fields set honge jo request me bheji gayi hain
    const setFields = {
      fromDate,
      toDate,
      rowKey: normalizedRowKey,
      bankCredit: bc,
      grandTotal: gt,
      creditedDiff: bDiff,
      diffStatus: bStatus,
      savedBy: savedBy || "Admin",
      savedAt: new Date(),
      notes: notes || "",
      retailPharmacy: retailPharmacyData,
    };

    // ✅ Cash reconciliation fields: sirf tab set honge jab request me aaye (warna purana saved data safe rahe)
    if (cashReceived !== undefined) setFields.cashReceived = cr;
    if (cashDiff !== undefined || cashStatus !== undefined || cashReceived !== undefined) {
      setFields.cashDiff = cDiff;
      setFields.cashStatus = cStatus;
    }

    if (Array.isArray(cashDenominations)) {
      setFields.cashDenominations = sanitizeDenoms(cashDenominations);
    }
    if (Array.isArray(rcvdCashDenominations)) {
      setFields.rcvdCashDenominations = sanitizeDenoms(rcvdCashDenominations);
    }

    // ✅ Clinic / Lab cash denominations (sirf tab jab bheje gaye)
    if (Array.isArray(clinicCashDenominations)) {
      setFields.clinicCashDenominations = sanitizeDenoms(clinicCashDenominations);
    }
    if (Array.isArray(labCashDenominations)) {
      setFields.labCashDenominations = sanitizeDenoms(labCashDenominations);
    }
    if (Array.isArray(clinicRcvdCashDenominations)) {
      setFields.clinicRcvdCashDenominations = sanitizeDenoms(clinicRcvdCashDenominations);
    }
    if (Array.isArray(labRcvdCashDenominations)) {
      setFields.labRcvdCashDenominations = sanitizeDenoms(labRcvdCashDenominations);
    }
    if (clinicRcvdCashReceived !== undefined) setFields.clinicRcvdCashReceived = safeNum(clinicRcvdCashReceived);
    if (labRcvdCashReceived !== undefined) setFields.labRcvdCashReceived = safeNum(labRcvdCashReceived);
    if (clinicCashReceived !== undefined) setFields.clinicCashReceived = safeNum(clinicCashReceived);
    if (labCashReceived !== undefined) setFields.labCashReceived = safeNum(labCashReceived);

    const savedRecord = await BankCredit.findOneAndUpdate(
      filter,
      { $set: setFields },
      { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );

    return res.status(200).json({
      success: true,
      message: "Bank credit & cash received saved successfully",
      data: savedRecord,
    });
  } catch (error) {
    console.error("Error saving bank credit:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to save bank credit",
      error: error.message,
    });
  }
});
// ✅ GET ALL INACTIVE BOOKINGS
// Route: GET /getallinactivebookings
router.get("/getallinactivebookings", async (req, res) => {
  try {
    // ✅ Sirf INACTIVE bookings — latest created first
    const inactiveFilter = { isActive: false };
    if (req.clientId) inactiveFilter.clientId = req.clientId;
    const bookings = await Appointment.find(inactiveFilter).sort({ createdAt: -1 });

    // ✅ Transform each booking — merge review total into finalPayable
    const transformedBookings = bookings.map((booking) => {
      const b = booking.toObject ? booking.toObject() : booking;

      // ✅ Calculate review services total
      const reviewsArray = Array.isArray(b.reviews) ? b.reviews : [];
      const reviewServicesTotal = reviewsArray.reduce(
        (sum, r) => sum + (Number(r.price) || 0),
        0
      );

      // ✅ Calculate services total
      const servicesArray = Array.isArray(b.services) ? b.services : [];
      const servicesTotal = servicesArray.reduce(
        (sum, s) => sum + (Number(s.price) || 0),
        0
      );

      // ✅ Calculate original totals
      const originalFinalPayable =
        Number(b.finalPayable) ||
        Number(b.finalPayableAmount) ||
        Number(b.grandTotal) ||
        Number(b.totalAmount) ||
        servicesTotal ||
        0;

      // ✅ NEW Total = original finalPayable + review services total
      const newFinalPayable = originalFinalPayable + reviewServicesTotal;
      const newTotalAmount = Number(b.totalAmount || 0) + reviewServicesTotal;
      const newGrandTotal = Number(b.grandTotal || 0) + reviewServicesTotal;
      const newSubtotal = Number(b.subtotal || 0) + reviewServicesTotal;

      // ✅ Recalculate balance
      const amountPaid = Number(b.amountPaid) || 0;
      const newBalanceAmount = Math.max(0, newFinalPayable - amountPaid);

      // ✅ Recalculate payment status based on new total
      let newPaymentStatus = b.paymentStatus || "Pending";
      if (newFinalPayable > 0 && amountPaid >= newFinalPayable) {
        newPaymentStatus = "Paid";
      } else if (amountPaid > 0 && amountPaid < newFinalPayable) {
        newPaymentStatus = "Partial";
      } else if (amountPaid === 0 && newFinalPayable > 0) {
        newPaymentStatus = b.paymentStatus === "Due" ? "Due" : "Pending";
      }

      // ✅ Return updated booking with merged amounts
      return {
        ...b,
        _originalFinalPayable: originalFinalPayable,
        _reviewServicesTotal: reviewServicesTotal,

        finalPayable: newFinalPayable,
        finalPayableAmount: newFinalPayable,
        grandTotal: newGrandTotal,
        totalAmount: newTotalAmount,
        subtotal: newSubtotal,
        balanceAmount: newBalanceAmount,
        paymentStatus: newPaymentStatus,
        reviewServicesTotal,
      };
    });

    return res.status(200).json({
      success: true,
      count: transformedBookings.length,
      message: "All inactive bookings fetched successfully",
      bookings: transformedBookings,
    });

  } catch (error) {
    console.error("Error fetching inactive bookings:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch inactive bookings",
      error: error.message,
    });
  }
});



// =============================================
// 6. CREATE MANUAL CUSTOM SLOT (FIXED with date)
// =============================================
router.post("/", async (req, res) => {
  try {
    /* ─────────────────────────────────────────
       ✅ DETECT MODE: single vs bulk
       ───────────────────────────────────────── */
    const isBulk = Array.isArray(req.body?.slots);
    const inputSlots = isBulk ? req.body.slots : [req.body];

    if (isBulk && inputSlots.length === 0) {
      return res.status(400).json({
        success: false,
        message: "`slots` array is required and cannot be empty"
      });
    }

    // Safety cap for bulk
    const MAX_BULK = 2000;
    if (inputSlots.length > MAX_BULK) {
      return res.status(400).json({
        success: false,
        message: `Too many slots in one request (max ${MAX_BULK}). Split into multiple requests.`
      });
    }

    /* ─────────────────────────────────────────
       ✅ HELPERS
       ───────────────────────────────────────── */
    const deriveDayOfWeek = (dayOfWeek, date) => {
      if (!date) return dayOfWeek;
      const d = new Date(date + "T00:00:00");
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString("en-US", { weekday: "long" });
      }
      return dayOfWeek;
    };

    const calcDuration = (duration, startTime24, endTime24) => {
      let dur = duration;
      if (!dur && startTime24 && endTime24) {
        const [sh, sm] = startTime24.split(":").map(Number);
        const [eh, em] = endTime24.split(":").map(Number);
        dur = eh * 60 + em - (sh * 60 + sm);
      }
      return dur || 20;
    };

    /* ─────────────────────────────────────────
       ✅ SINGLE MODE (backward compatible)
       ───────────────────────────────────────── */
    if (!isBulk) {
      const {
        dayOfWeek,
        startTime,
        endTime,
        startTime24,
        endTime24,
        shift,
        status,
        type,
        patientName,
        notes,
        doctorId,
        doctorName,
        doctorSpecialization,
        duration,
        gap,
        consultationFee,
        date,
        slotNumber,
        patientPhone,
        patientAge,
        patientGender,
        patientAddress,
        purpose,
        paymentStatus
      } = req.body;

      if (!dayOfWeek || !startTime || !endTime) {
        return res.status(400).json({
          success: false,
          message: "Day, Start Time, and End Time are required"
        });
      }

      const finalDayOfWeek = deriveDayOfWeek(dayOfWeek, date);

      // Duplicate check
      const duplicateQuery = {
        doctorId: doctorId || "default",
        startTime,
        endTime,
        ...(date ? { date } : { dayOfWeek: finalDayOfWeek })
      };
      if (req.clientId) duplicateQuery.clientId = req.clientId;

      const existing = await AppointmentSlot.findOne(duplicateQuery);
      if (existing) {
        return res.status(409).json({
          success: false,
          message: date
            ? `Slot already exists for ${date} at ${startTime} - ${endTime}`
            : `Slot already exists for ${finalDayOfWeek} at ${startTime} - ${endTime}`,
          existingSlotId: existing.slotId
        });
      }

      // Unique slotId
      let slotId;
      if (date) {
        const dateKey = date.replace(/-/g, "");
        const timeKey = (startTime24 || startTime)
          .replace(/[:\s]/g, "")
          .substring(0, 4);
        slotId = `slot_${dateKey}_${timeKey}_${Math.floor(Math.random() * 1000)}`;
      } else {
        const dayPrefix = finalDayOfWeek.substring(0, 3).toLowerCase();
        const count = await AppointmentSlot.countDocuments({
          dayOfWeek: finalDayOfWeek,
          $or: [{ date: "" }, { date: null }, { date: { $exists: false } }]
        });
        slotId = `custom_${dayPrefix}_${count + 1}`;
      }

      const calculatedDuration = calcDuration(duration, startTime24, endTime24);

      const newSlot = new AppointmentSlot({
        slotId,
        doctorId: doctorId || "default",
        doctorName: doctorName || "General OP Doctor",
        doctorSpecialization: doctorSpecialization || "",
        dayOfWeek: finalDayOfWeek,
        date: date || "",
        startTime,
        endTime,
        startTime24: startTime24 || startTime,
        endTime24: endTime24 || endTime,
        duration: calculatedDuration,
        gap: gap || 5,
        shift: shift || "Morning",
        type: type || "op",
        status: status || "available",
        consultationFee: consultationFee || 300,
        slotNumber: slotNumber || 0,
        patientName: patientName || "",
        patientPhone: patientPhone || "",
        patientAge: patientAge || "",
        patientGender: patientGender || "Male",
        patientAddress: patientAddress || "",
        purpose: purpose || "",
        notes: notes || "",
        paymentStatus: paymentStatus || "Pending",
        isActive: true,
        clientId: req.clientId || "SUPER_ADMIN"
      });

      await newSlot.save();

      return res.status(201).json({
        success: true,
        message: date
          ? `Slot created for ${date} at ${startTime} - ${endTime}`
          : `Custom slot created for ${finalDayOfWeek}`,
        slot: newSlot
      });
    }

    /* ─────────────────────────────────────────
       ✅ BULK MODE
       ───────────────────────────────────────── */
    const toInsert = [];
    const skipped = [];
    const seenKeys = new Set(); // in-batch duplicate guard

    for (let i = 0; i < inputSlots.length; i++) {
      const s = inputSlots[i] || {};
      const {
        dayOfWeek,
        startTime,
        endTime,
        startTime24,
        endTime24,
        shift,
        status,
        type,
        doctorId,
        doctorName,
        doctorSpecialization,
        duration,
        gap,
        consultationFee,
        date,
        slotNumber,
        patientName,
        patientPhone,
        patientAge,
        patientGender,
        patientAddress,
        purpose,
        notes,
        paymentStatus
      } = s;

      // Required fields
      if (!dayOfWeek || !startTime || !endTime) {
        skipped.push({
          index: i,
          reason: "Missing dayOfWeek/startTime/endTime",
          slot: { dayOfWeek, startTime, endTime, date }
        });
        continue;
      }

      const finalDayOfWeek = deriveDayOfWeek(dayOfWeek, date);
      const doctorKey = doctorId || "default";
      const dedupeKey = `${doctorKey}|${date || ""}|${finalDayOfWeek}|${startTime}|${endTime}`;

      // In-batch duplicate
      if (seenKeys.has(dedupeKey)) {
        skipped.push({
          index: i,
          reason: "Duplicate within request",
          slot: { date, startTime, endTime, doctorId: doctorKey }
        });
        continue;
      }

      // DB duplicate
      const duplicateQuery = {
        doctorId: doctorKey,
        startTime,
        endTime,
        ...(date ? { date } : { dayOfWeek: finalDayOfWeek })
      };
      if (req.clientId) duplicateQuery.clientId = req.clientId;
      const existing = await AppointmentSlot.findOne(duplicateQuery).select(
        "_id slotId"
      );
      if (existing) {
        skipped.push({
          index: i,
          reason: "Already exists in DB",
          existingSlotId: existing.slotId,
          slot: { date, startTime, endTime, doctorId: doctorKey }
        });
        continue;
      }

      seenKeys.add(dedupeKey);

      // Unique slotId
      let slotId;
      if (date) {
        const dateKey = date.replace(/-/g, "");
        const timeKey = (startTime24 || startTime)
          .replace(/[:\s]/g, "")
          .substring(0, 4);
        const rnd = Math.floor(Math.random() * 100000);
        slotId = `slot_${dateKey}_${timeKey}_${rnd}_${i}`;
      } else {
        const dayPrefix = finalDayOfWeek.substring(0, 3).toLowerCase();
        slotId = `custom_${dayPrefix}_bulk_${Date.now()}_${i}`;
      }

      toInsert.push({
        slotId,
        clientId: req.clientId || "SUPER_ADMIN",
        doctorId: doctorKey,
        doctorName: doctorName || "General OP Doctor",
        doctorSpecialization: doctorSpecialization || "",
        dayOfWeek: finalDayOfWeek,
        date: date || "",
        startTime,
        endTime,
        startTime24: startTime24 || startTime,
        endTime24: endTime24 || endTime,
        duration: calcDuration(duration, startTime24, endTime24),
        gap: gap || 5,
        shift: shift || "Morning",
        type: type || "op",
        status: status || "available",
        consultationFee: consultationFee || 300,
        slotNumber: slotNumber || 0,
        patientName: patientName || "",
        patientPhone: patientPhone || "",
        patientAge: patientAge || "",
        patientGender: patientGender || "Male",
        patientAddress: patientAddress || "",
        purpose: purpose || "",
        notes: notes || "",
        paymentStatus: paymentStatus || "Pending",
        isActive: true,
        clientId: req.clientId || "SUPER_ADMIN"
      });
    }

    let created = [];
    if (toInsert.length > 0) {
      try {
        created = await AppointmentSlot.insertMany(toInsert, {
          ordered: false // continue on individual failures
        });
      } catch (bulkErr) {
        console.error("Bulk insert partial error:", bulkErr.message);
        // insertMany with ordered:false throws but still inserts valid docs.
        // Re-fetch whatever got inserted by our generated slotIds.
        const ids = toInsert.map((s) => s.slotId);
        created = await AppointmentSlot.find({ slotId: { $in: ids } });
      }
    }

    return res.status(201).json({
      success: true,
      message: `${created.length} slot(s) created, ${skipped.length} skipped`,
      total: inputSlots.length,
      createdCount: created.length,
      skippedCount: skipped.length,
      created,
      skipped
    });
  } catch (error) {
    console.error("Error creating slot(s):", error);
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Slot ID already exists"
      });
    }
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
});



// 7. UPDATE SLOT STATUS OR DETAILS
// 7. UPDATE SLOT STATUS OR DETAILS
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    const updatedSlot = await Appointment.findByIdAndUpdate(id, updateData, { new: true });
    if (!updatedSlot) {
      return res.status(404).json({ success: false, message: "Slot not found" });
    }

    return res.status(200).json({ success: true, message: "Slot updated successfully!", slot: updatedSlot });
  } catch (error) {
    console.error("Error updating slot:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
});



// 9. CLEAR ALL SLOTS
router.delete("/clear/all", async (req, res) => {
  try {
    await AppointmentSlot.deleteMany({ doctorId: "default" });
    return res.status(200).json({ success: true, message: "All slots cleared successfully!" });
  } catch (error) {
    console.error("Error clearing slots:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
});


router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    console.log("DELETE SLOT ID:", id);

    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Slot ID"
      });
    }

    const deletedSlot = await AppointmentSlot.findByIdAndDelete(id);

    if (!deletedSlot) {
      return res.status(404).json({
        success: false,
        message: "Slot not found"
      });
    }

    console.log("Slot deleted successfully:", deletedSlot._id);

    return res.status(200).json({
      success: true,
      message: "Slot deleted successfully!",
      deletedSlot
    });

  } catch (error) {
    console.error("DELETE SLOT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// ================================================================
// 2. UPDATE PARTNER PAYMENT STATUS (WITH TIMESTAMP)
// ================================================================
router.put("/:bookingId/update-partner-payment", async (req, res) => {
  try {
    const { bookingId } = req.params;
    const { partnerPaymentStatus } = req.body;

    // Validate input
    if (!bookingId) {
      return res.status(400).json({
        success: false,
        message: "Booking ID is required"
      });
    }

    if (!partnerPaymentStatus) {
      return res.status(400).json({
        success: false,
        message: "Partner payment status is required"
      });
    }

    // Validate partnerPaymentStatus values
    const validStatuses = ["Due", "Pending", "Paid"];
    if (!validStatuses.includes(partnerPaymentStatus)) {
      return res.status(400).json({
        success: false,
        message: `Invalid partner payment status. Allowed values: ${validStatuses.join(", ")}`
      });
    }

    // Find booking by ID
    const booking = await Appointment.findById(bookingId);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found"
      });
    }

    // Store previous status for reference
    const previousStatus = booking.partnerPaymentStatus || "Due";

    // Update partner payment status
    booking.partnerPaymentStatus = partnerPaymentStatus;
    booking.updatedAt = new Date();

    // ===== ADD TIMESTAMP FIELD =====
    booking.partnerPaymentUpdatedAt = new Date(); // NEW: dedicated timestamp field

    // Save the updated booking
    await booking.save();

    // Return success response with timestamp
    return res.status(200).json({
      success: true,
      message: `Partner payment status updated from "${previousStatus}" to "${partnerPaymentStatus}" successfully`,
      data: {
        _id: booking._id,
        partnerPaymentStatus: booking.partnerPaymentStatus,
        previousStatus: previousStatus,
        updatedAt: booking.updatedAt,
        partnerPaymentUpdatedAt: booking.partnerPaymentUpdatedAt, // NEW: timestamp field
        formattedDate: new Date(booking.partnerPaymentUpdatedAt).toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true
        })
      }
    });

  } catch (error) {
    console.error("Error updating partner payment status:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update partner payment status",
      error: error.message
    });
  }
});


router.get("/getallreferralbookings", async (req, res) => {
  console.log("🟢 FAST CODE v5 —", new Date().toISOString());
  try {
    const {
      apptFrom, apptTo, regFrom, regTo, month, doctor,
      paymentType, paymentStatus, bookingType, search,
      timeFilter, revenueCategory,
    } = req.query;

    // ═══════════════════════════════════════════════════════
    // 1️⃣ BUILD MATCH
    // ═══════════════════════════════════════════════════════
    const match = {
      $or: [
        { referralContactId: { $ne: null } },
        { referralDoctorId: { $ne: null } },
        { referralCustomerId: { $ne: null } },
      ],
    };

    // Time filter
    if (timeFilter && timeFilter !== "All" && !apptFrom && !apptTo && !month) {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const pad = (n) => String(n).padStart(2, "0");
      const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      let from, to;
      if (timeFilter === "today") { from = fmt(today); to = from; }
      else if (timeFilter === "yesterday") {
        const y = new Date(today); y.setDate(y.getDate() - 1);
        from = fmt(y); to = from;
      } else if (timeFilter === "thisWeek") {
        const dow = today.getDay(); const diff = dow === 0 ? 6 : dow - 1;
        const mon = new Date(today); mon.setDate(mon.getDate() - diff);
        from = fmt(mon); to = fmt(today);
      } else if (timeFilter === "thisMonth") {
        from = fmt(new Date(today.getFullYear(), today.getMonth(), 1));
        to = fmt(new Date(today.getFullYear(), today.getMonth() + 1, 0));
      } else if (timeFilter === "lastMonth") {
        from = fmt(new Date(today.getFullYear(), today.getMonth() - 1, 1));
        to = fmt(new Date(today.getFullYear(), today.getMonth(), 0));
      } else if (timeFilter === "thisYear") {
        from = fmt(new Date(today.getFullYear(), 0, 1));
        to = fmt(new Date(today.getFullYear(), 11, 31));
      }
      if (from && to) match.appointmentDate = { $gte: from, $lte: to };
    }

    if (apptFrom || apptTo) {
      match.appointmentDate = {};
      if (apptFrom) match.appointmentDate.$gte = apptFrom;
      if (apptTo) match.appointmentDate.$lte = apptTo;
    }

    if (regFrom || regTo) {
      match.createdAt = {};
      if (regFrom) { const f = new Date(regFrom); f.setHours(0, 0, 0, 0); match.createdAt.$gte = f; }
      if (regTo) { const t = new Date(regTo); t.setHours(23, 59, 59, 999); match.createdAt.$lte = t; }
    }

    if (month && !apptFrom && !apptTo && (!timeFilter || timeFilter === "All")) {
      match.appointmentDate = new RegExp(`^${month}`);
    }
    if (doctor && doctor !== "All") match["slotDetails.doctorName"] = doctor;
    if (paymentType && paymentType !== "All") match.paymentType = paymentType.toLowerCase();
    if (paymentStatus && paymentStatus !== "All") match.paymentStatus = paymentStatus;
    if (bookingType && bookingType !== "All") {
      if (bookingType === "Walk-In") match.isOP = true;
      else if (bookingType === "Online") match.isOP = { $ne: true };
    }
    if (search && search.trim()) {
      const rx = new RegExp(search.trim(), "i");
      match.$and = [
        { $or: match.$or },
        {
          $or: [
            { patientName: rx }, { patientPhone: rx }, { purpose: rx },
            { referredByDoctor: rx }, { referredByCustomer: rx }, { referredBy: rx },
          ],
        },
      ];
      delete match.$or;
    }

    // ═══════════════════════════════════════════════════════
    // 2️⃣ FETCH — LEAN, NO POPULATE, SELECT ONLY NEEDED
    // ═══════════════════════════════════════════════════════
    // ✅ Referral contacts separately fetch karenge (sirf jo IDs chahiye) — 1 query
    // ✅ Booking pe populate nahi — N+1 khatam
    // ✅ .lean() + .select() → 3-5x faster

    const bookings = await Appointment.find(match)
      .select({
        _id: 1, customPID: 1, bookingType: 1, slotId: 1, patientId: 1,
        patientName: 1, patientAge: 1, patientGender: 1, patientPhone: 1,
        patientAddress: 1, patientTitle: 1, patientDob: 1,
        dayOfWeek: 1, date: 1, startTime: 1, endTime: 1,
        doctorId: 1, doctorName: 1, doctorSpecialization: 1,
        purpose: 1, symptoms: 1, appointmentType: 1,
        paymentType: 1, paymentStatus: 1, partialAmount: 1,
        doctorPaymentStatus: 1, doctorPaymentUpdatedAt: 1, doctorReferralPaidAmount: 1,
        customerPaymentStatus: 1, customerPaymentUpdatedAt: 1, customerReferralPaidAmount: 1,
        partnerPaymentStatus: 1, partnerPaymentUpdatedAt: 1,
        subtotal: 1, commissionAmount: 1, discount: 1,
        finalPayable: 1, finalPayableAmount: 1, totalAmount: 1, grandTotal: 1,
        amountPaid: 1, balanceAmount: 1,
        serviceAmount: 1, labAmount: 1, pharmacyAmount: 1, feesAmount: 1,
        medicineTotal: 1, labTotal: 1,
        servicePayable: 1, labPayable: 1, pharmacyPayable: 1, feesPayable: 1,
        partnerPayable: 1,
        serviceCommissionPct: 1, pharmacyCommissionPct: 1,
        labCommissionPct: 1, feesCommissionPct: 1, clinicCommissionPct: 1,
        serviceCommissionType: 1, pharmacyCommissionType: 1,
        labCommissionType: 1, feesCommissionType: 1,
        status: 1,
        services: 1, serviceItems: 1,
        createdAt: 1, bookedAt: 1, appointmentDate: 1, isOP: 1,
        referredBy: 1, referralContactId: 1, referredByCustomer: 1, referredByDoctor: 1,
        referralCustomerId: 1, referralDoctorId: 1,
        referralCommission: 1, referralCommissionType: 1,
        slotDetails: 1,
        labItems: 1, medicineItems: 1, // ✅ patient discount (gross price + discount) nikalne ke liye
        paymentQrImage: 1, // ✅ YAHAN ADD KIYA (QR IMAGE)
        validity: 1, // ✅ free revisit validity (sirf dikhane ke liye)
      })
      .lean()
      .sort({ createdAt: -1 })
      .maxTimeMS(5000)
      .exec();

    // ═══════════════════════════════════════════════════════
    // 3️⃣ FETCH REFERRAL CONTACTS IN ONE QUERY (no N+1)
    // ═══════════════════════════════════════════════════════
    const refIds = new Set();
    const refNames = new Set();

    bookings.forEach((b) => {
      if (b.referralCustomerId) refIds.add(String(b.referralCustomerId));
      if (b.referralDoctorId) refIds.add(String(b.referralDoctorId));
      if (b.referralContactId) refIds.add(String(b.referralContactId));
      if (b.referredByCustomer) refNames.add(b.referredByCustomer.trim());
      if (b.referredByDoctor) refNames.add(b.referredByDoctor.trim());
      if (b.referredBy) refNames.add(b.referredBy.trim());
    });

    let referralMap = new Map();
    let referralNameMap = new Map();

    const contactOrFilters = [];
    // ✅ Safe check: sirf 24-hex valid ObjectId hi query karein
    const validIds = Array.from(refIds).filter((id) => id && id.length === 24);
    if (validIds.length > 0) contactOrFilters.push({ _id: { $in: validIds } });
    if (refNames.size > 0) {
      contactOrFilters.push({ customerName: { $in: Array.from(refNames) } });
      contactOrFilters.push({ doctorName: { $in: Array.from(refNames) } });
    }

    if (contactOrFilters.length > 0) {
      const refContacts = await ReferralContact.find(
        { $or: contactOrFilters },
        {
          _id: 1, referralType: 1,
          doctorName: 1, doctorOrganization: 1, doctorPhone: 1, doctorSpecialization: 1,
          customerName: 1, customerPhone: 1, customerAddress: 1,
          serviceCommission: 1, serviceCommissionType: 1,
          clinicCommission: 1, clinicCommissionType: 1,
          pharmacyCommission: 1, pharmacyCommissionType: 1,
          labCommission: 1, labCommissionType: 1,
          feesCommission: 1, feesCommissionType: 1,
          totalCommission: 1,
          paymentQrImage: 1, // ✅ Done
        }
      ).lean().maxTimeMS(3000).exec();

      refContacts.forEach((r) => {
        referralMap.set(String(r._id), r);
        if (r.customerName) referralNameMap.set(r.customerName.trim().toLowerCase(), r);
        if (r.doctorName) referralNameMap.set(r.doctorName.trim().toLowerCase(), r);
      });
    }

    // ═══════════════════════════════════════════════════════
    // 4️⃣ HELPERS (unchanged)
    // ═══════════════════════════════════════════════════════
    const classifyService = (svc) => {
      if (!svc) return "service";
      const cat = (svc.category || svc.serviceCategory || svc.type || "").toString().toLowerCase();
      const name = (svc.name || "").toString().toLowerCase();
      const combined = `${cat} ${name}`;
      if (combined.includes("consult") || combined.includes("doctor fee") ||
        combined.includes("doctorfee") || combined.includes("opd") ||
        combined.includes("visiting") || combined.includes("visit fee") ||
        combined.includes("consultation fee")) return "fees";
      if (combined.includes("pharm") || combined.includes("medic")) return "pharmacy";
      if (combined.includes("lab") || combined.includes("test") || combined.includes("diagnos")) return "lab";
      return "service";
    };

    const calcCategoryPayable = (amount, commissionVal, commissionType) => {
      if (!amount || amount <= 0) return 0;
      const type = (commissionType || "%").trim();
      if (type === "₹") return Math.round(Number(commissionVal) || 0);
      return Math.round((amount * (Number(commissionVal) || 0)) / 100);
    };

    const normalizePaymentStatus = (raw) => {
      const s = (raw || "Pending").toString();
      if (s === "Due" || s === "Pending" || s === "due" || s === "pending") return "Pending";
      if (s === "Paid" || s === "paid") return "Paid";
      if (s === "Partial" || s === "partial") return "Partial";
      return "Pending";
    };

    const normalizePaymentMode = (raw) => {
      const pt = (raw || "cash").toString().toLowerCase();
      if (pt === "cash") return "cash";
      if (pt === "wallet") return "wallet";
      if (pt === "online" || pt === "upi" || pt === "card" || pt === "insurance") return "online";
      return "cash";
    };

    // ✅ Home Collection referral commission me count nahi hota (revenue/amount me count hota hai)
    const isHomeCollection = (item) => /home\s*collection/i.test(String(item?.name || ""));

    // per-service discount ke baad ka net price (₹ ya %)
    const svcNet = (s) => {
      const price = Number(s?.price) || 0;
      const d = Number(s?.discount) || 0;
      const disc = s?.discountType === "%" ? (price * d) / 100 : d;
      return Math.max(0, price - disc);
    };

    // ═══════════════════════════════════════════════════════
    // 5️⃣ TRANSFORM
    // ═══════════════════════════════════════════════════════
    const transform = (b) => {
      const slotDetails = b.slotDetails || {};
      const rawServices =
        (Array.isArray(b.services) && b.services.length > 0 && b.services) ||
        (Array.isArray(b.serviceItems) && b.serviceItems.length > 0 && b.serviceItems) ||
        [];

      const normalizedServices = rawServices.map((s) => ({
        serviceId: s.serviceId || s._id || "",
        _id: s.serviceId || s._id || "",
        name: s.name || "Service",
        price: svcNet(s),
        grossPrice: Number(s.price) || 0,
        discount: Number(s.discount) || 0,
        discountType: s.discountType || "₹",
        description: s.description || "",
        category: s.category || s.serviceCategory || s.type || "",
        paymentStatus: normalizePaymentStatus(s.paymentStatus || b.paymentStatus || "Pending"),
        serviceCategory: classifyService(s),
      }));

      let serviceAmount = 0, labAmount = 0, pharmacyAmount = 0, feesAmount = 0;
      // ✅ GROSS = discount se pehle ki price (referral commission isi pe banta hai)
      let serviceGross = 0, labGross = 0, pharmacyGross = 0, feesGross = 0;
      // ✅ Home Collection (lab) ka hissa — referral calc se bahar
      let hcNet = 0, hcGross = 0;
      normalizedServices.forEach((s) => {
        const cat = classifyService(s);
        const price = Number(s.price) || 0; // already net
        const gross = Number(s.grossPrice) || price;
        if (cat === "lab" && isHomeCollection(s)) { hcNet += price; hcGross += gross; }
        if (cat === "lab") { labAmount += price; labGross += gross; }
        else if (cat === "pharmacy") { pharmacyAmount += price; pharmacyGross += gross; }
        else if (cat === "fees") { feesAmount += price; feesGross += gross; }
        else { serviceAmount += price; serviceGross += gross; }
      });

      const manualMedicineTotal = Number(b.medicineTotal) || 0;
      const manualLabTotal = Number(b.labTotal) || 0;
      pharmacyAmount += manualMedicineTotal;
      labAmount += manualLabTotal;

      // Lab / Medicine items: price = gross, discount (₹ ya %) alag se. Items na ho to stored total hi gross maano
      const itemsGross = (arr, fallback) => {
        const list = Array.isArray(arr) ? arr : [];
        if (list.length === 0) return fallback;
        const g = list.reduce((sum, i) => sum + (Number(i?.price) || 0), 0);
        return g > 0 ? g : fallback;
      };
      labGross += itemsGross(b.labItems, manualLabTotal);
      if (Array.isArray(b.labItems)) {
        b.labItems.forEach((i) => {
          if (isHomeCollection(i)) { hcNet += svcNet(i); hcGross += Number(i?.price) || 0; }
        });
      }
      pharmacyGross += itemsGross(b.medicineItems, manualMedicineTotal);
      // safety: gross kabhi net se kam nahi
      serviceGross = Math.max(serviceGross, serviceAmount);
      labGross = Math.max(labGross, labAmount);
      pharmacyGross = Math.max(pharmacyGross, pharmacyAmount);
      feesGross = Math.max(feesGross, feesAmount);

      // ✅ Free revisit (validity active) — sirf response me flag, calculation me koi change nahi
      const freeRevisitSvc = normalizedServices.find((s) => /free\s*revisit/i.test(String(s.description || "")));
      const isFreeRevisit = !!freeRevisitSvc;
      const freeRevisitTill = (() => {
        const m = String(freeRevisitSvc?.description || "").match(/valid till\s*(\d{4}-\d{2}-\d{2})/i);
        return m ? m[1] : "";
      })();

      const servicesTotal = normalizedServices.reduce((sum, s) => sum + (Number(s.price) || 0), 0);
      const subtotal = Number(b.subtotal) || (servicesTotal + manualMedicineTotal + manualLabTotal);
      const commissionAmount = Number(b.commissionAmount) || 0;
      const discountAmount = Number(b.discount) || 0;
      let finalPayable =
        Number(b.finalPayable) || Number(b.finalPayableAmount) ||
        Number(b.grandTotal) || Number(b.totalAmount) ||
        (subtotal - commissionAmount - discountAmount) || 0;

      // service-level discount: stored total gross ho to net category total pe le aao
      const svcDiscountTotal = normalizedServices.reduce((sum, s) => sum + Math.max(0, (Number(s.grossPrice) || 0) - (Number(s.price) || 0)), 0);
      if (svcDiscountTotal > 0) {
        const netCatTotal = serviceAmount + labAmount + pharmacyAmount + feesAmount;
        if (finalPayable > netCatTotal + 0.5) finalPayable = netCatTotal;
      }
      let amountPaid = Number(b.amountPaid) || 0;
      let balanceAmount = Number(b.balanceAmount) || Math.max(0, finalPayable - amountPaid);

      if (svcDiscountTotal > 0) {
        if (normalizePaymentStatus(b.paymentStatus) === "Paid") amountPaid = finalPayable;
        else amountPaid = Math.min(amountPaid, finalPayable);
        balanceAmount = Math.max(0, finalPayable - amountPaid);
      }

      // ✅ Referral contact from map (Pehle ID se dhundo, nahi toh Name se dhundo)
      const rc = (() => {
        const ids = [b.referralCustomerId, b.referralDoctorId, b.referralContactId];
        for (const id of ids) {
          if (id) {
            const found = referralMap.get(String(id));
            if (found) return found;
          }
        }
        // Agar ID se nahi mila toh Name se match karein
        const name = (b.referredByCustomer || b.referredByDoctor || b.referredBy || "").trim().toLowerCase();
        if (name && referralNameMap.has(name)) return referralNameMap.get(name);
        return null;
      })();

      const serviceCommissionVal = Number(rc?.serviceCommission) || Number(rc?.clinicCommission) || 0;
      const serviceCommissionType = rc?.serviceCommissionType || rc?.clinicCommissionType || "%";
      const pharmacyCommissionVal = Number(rc?.pharmacyCommission) || 0;
      const pharmacyCommissionType = rc?.pharmacyCommissionType || "%";
      const labCommissionVal = Number(rc?.labCommission) || 0;
      const labCommissionType = rc?.labCommissionType || "%";
      const feesCommissionVal = Number(rc?.feesCommission) || 0;
      const feesCommissionType = rc?.feesCommissionType || "%";

      // ✅ Referral payable = (GROSS pe commission) − (patient ko diya gaya discount), kam se kam 0
      //    discount ₹ ho ya % — gross − net se hi nikalta hai, isliye dono same kaam karte hain
      const calcReferralShare = (gross, net, commissionVal, commissionType) => {
        const commission = calcCategoryPayable(gross, commissionVal, commissionType);
        const discountGiven = Math.max(0, Math.round((Number(gross) || 0) - (Number(net) || 0)));
        return { commission, discountGiven, payable: Math.max(0, commission - discountGiven) };
      };
      const serviceShare = calcReferralShare(serviceGross, serviceAmount, serviceCommissionVal, serviceCommissionType);
      // Lab: Home Collection hata ke (referral ke liye lab base)
      const refLabGross = Math.max(0, labGross - hcGross);
      const refLabNet = Math.max(0, labAmount - hcNet);
      const labShare = calcReferralShare(refLabGross, refLabNet, labCommissionVal, labCommissionType);
      const pharmacyShare = calcReferralShare(pharmacyGross, pharmacyAmount, pharmacyCommissionVal, pharmacyCommissionType);
      const feesShare = calcReferralShare(feesGross, feesAmount, feesCommissionVal, feesCommissionType);

      const servicePayable = serviceShare.payable;
      const labPayable = labShare.payable;
      const pharmacyPayable = pharmacyShare.payable;
      const feesPayable = feesShare.payable;
      const partnerPayable = servicePayable + labPayable + pharmacyPayable + feesPayable;

      const referralPayoutPct = finalPayable > 0
        ? Math.round((partnerPayable / finalPayable) * 10000) / 100
        : 0;

      return {
        _id: b._id,
        customPID: b.customPID || "",
        bookingType: b.bookingType || "",
        slotId: b.slotId || b._id,
        patientId: b.patientId || "",
        patientName: b.patientName || "",
        patientAge: b.patientAge || "",
        patientGender: b.patientGender || "",
        patientPhone: b.patientPhone || "",
        patientAddress: b.patientAddress || "",
        patientTitle: b.patientTitle || "Mr.",
        patientDob: b.patientDob || "",
        dayOfWeek: slotDetails.dayOfWeek || b.dayOfWeek || "",
        date: slotDetails.date || b.appointmentDate || b.date || "",
        startTime: slotDetails.startTime || b.startTime || "",
        endTime: slotDetails.endTime || b.endTime || "",
        doctorId: slotDetails.doctorId || b.doctorId || "",
        doctorName: slotDetails.doctorName || b.doctorName || "",
        doctorSpecialization: slotDetails.doctorSpecialization || b.doctorSpecialization || "",
        purpose: b.purpose || "",
        symptoms: b.symptoms || "",
        appointmentType: b.appointmentType || "Consultation",
        paymentType: normalizePaymentMode(b.paymentType),
        paymentStatus: normalizePaymentStatus(b.paymentStatus),
        partialAmount: Number(b.partialAmount) || 0,
        doctorPaymentStatus: normalizePaymentStatus(b.doctorPaymentStatus || "Pending"),
        doctorPaymentUpdatedAt: b.doctorPaymentUpdatedAt || null,
        doctorReferralPaidAmount: Number(b.doctorReferralPaidAmount) || 0,
        customerPaymentStatus: normalizePaymentStatus(b.customerPaymentStatus || "Pending"),
        customerPaymentUpdatedAt: b.customerPaymentUpdatedAt || null,
        customerReferralPaidAmount: Number(b.customerReferralPaidAmount) || 0,
        partnerPaymentStatus: normalizePaymentStatus(b.partnerPaymentStatus || "Pending"),
        partnerPaymentUpdatedAt: b.partnerPaymentUpdatedAt || null,
        subtotal, commissionAmount, discount: discountAmount,
        finalPayable, finalPayableAmount: finalPayable,
        totalAmount: Number(b.totalAmount) || finalPayable,
        grandTotal: Number(b.grandTotal) || finalPayable,
        amountPaid, balanceAmount,
        serviceAmount, labAmount, pharmacyAmount, feesAmount,
        medicineTotal: manualMedicineTotal, labTotal: manualLabTotal,
        serviceCommissionPct: serviceCommissionVal,
        pharmacyCommissionPct: pharmacyCommissionVal,
        labCommissionPct: labCommissionVal,
        feesCommissionPct: feesCommissionVal,
        clinicCommissionPct: serviceCommissionVal,
        serviceCommissionType, pharmacyCommissionType,
        labCommissionType, feesCommissionType,
        servicePayable, labPayable, pharmacyPayable, feesPayable, partnerPayable,
        // ✅ NAYE fields (sirf dikhane ke liye): gross, commission (discount se pehle), patient ko diya discount
        serviceGross, labGross: refLabGross, pharmacyGross, feesGross,
        labHomeCollectionAmount: Math.round(hcNet), // Home Collection (referral me count nahi)
        serviceCommissionAmount: serviceShare.commission,
        labCommissionAmount: labShare.commission,
        pharmacyCommissionAmount: pharmacyShare.commission,
        feesCommissionAmount: feesShare.commission,
        serviceDiscountGiven: serviceShare.discountGiven,
        labDiscountGiven: labShare.discountGiven,
        pharmacyDiscountGiven: pharmacyShare.discountGiven,
        feesDiscountGiven: feesShare.discountGiven,
        referralPayoutPct,
        status: b.status || "confirmed",
        validity: b.validity || "",
        isFreeRevisit,
        freeRevisitTill,
        services: normalizedServices,
        serviceItems: normalizedServices,
        createdAt: b.createdAt || b.bookedAt || new Date().toISOString(),
        bookedAt: b.bookedAt || b.createdAt || new Date().toISOString(),
        appointmentDate: b.appointmentDate || slotDetails.date || "",
        isOP: b.isOP || false,
        referredBy: b.referredBy || "",
        referralContactId: b.referralContactId || "",
        referredByCustomer: b.referredByCustomer || "",
        referredByDoctor: b.referredByDoctor || "",
        referralCustomerId: b.referralCustomerId || "",
        referralDoctorId: b.referralDoctorId || "",
        referralCommission: b.referralCommission || "",
        referralCommissionType: b.referralCommissionType || "",
        referralType: rc?.referralType || "",
        referralType: rc?.referralType || "",
        paymentQrImage: rc?.paymentQrImage || "", // ✅ TOP LEVEL FIELD
        referralContactDetails: rc
          ? {
            _id: rc._id,
            referralType: rc.referralType,
            name: rc.doctorName || rc.customerName || "",
            organization: rc.doctorOrganization || "",
            phone: rc.doctorPhone || rc.customerPhone || "",
            specialization: rc.doctorSpecialization || "",
            serviceCommission: serviceCommissionVal,
            serviceCommissionType,
            clinicCommission: serviceCommissionVal,
            clinicCommissionType: serviceCommissionType,
            paymentQrImage: rc.paymentQrImage || "", // ✅ DETAILS LEVEL FIELD
            pharmacyCommission: pharmacyCommissionVal,
            pharmacyCommissionType,
            labCommission: labCommissionVal,
            labCommissionType,
            feesCommission: feesCommissionVal,
            feesCommissionType,
            totalCommission: Number(rc.totalCommission) || 0,
          }
          : null,
      };
    };

    const transformed = bookings.map(transform);

    // ═══════════════════════════════════════════════════════
    // 6️⃣ REVENUE CATEGORY FILTER + SORT
    // ═══════════════════════════════════════════════════════
    let finalBookings = transformed;
    if (revenueCategory && revenueCategory !== "All") {
      finalBookings = transformed.filter((b) => {
        if (revenueCategory === "service" || revenueCategory === "clinic") return (b.serviceAmount || 0) > 0;
        if (revenueCategory === "lab") return (b.labAmount || 0) > 0;
        if (revenueCategory === "pharmacy") return (b.pharmacyAmount || 0) > 0;
        if (revenueCategory === "fees") return (b.feesAmount || 0) > 0;
        return true;
      });
    }

    finalBookings.sort((a, b) => {
      const dateA = new Date(a.createdAt || a.bookedAt || 0).getTime();
      const dateB = new Date(b.createdAt || b.bookedAt || 0).getTime();
      return dateB - dateA;
    });

    // ═══════════════════════════════════════════════════════
    // 7️⃣ STATS + BREAKDOWN (unchanged)
    // ═══════════════════════════════════════════════════════
    const stats = {
      totalPatients: finalBookings.length,
      active: 0, inactive: 0, paid: 0, partial: 0, pending: 0,
      totalRevenue: 0, totalReferralPayable: 0, totalPayable: 0,
      totalBookingAmount: 0, referralPayoutPct: 0,
      revenueBreakdown: {
        serviceRevenue: 0, clinicRevenue: 0, labRevenue: 0, pharmacyRevenue: 0, feesRevenue: 0,
        cashCollected: 0, onlineCollected: 0, walletCollected: 0,
        totalCollected: 0, pendingAmount: 0,
      },
    };

    const categoryBreakdown = {
      service: { total: 0, cash: 0, online: 0, wallet: 0, pending: 0, footFall: 0, referralPayable: 0 },
      lab: { total: 0, cash: 0, online: 0, wallet: 0, pending: 0, footFall: 0, referralPayable: 0 },
      pharmacy: { total: 0, cash: 0, online: 0, wallet: 0, pending: 0, footFall: 0, referralPayable: 0 },
      fees: { total: 0, cash: 0, online: 0, wallet: 0, pending: 0, footFall: 0, referralPayable: 0 },
    };

    finalBookings.forEach((b) => {
      if (b.isActive === false) stats.inactive++;
      else stats.active++;

      const ps = (b.paymentStatus || "Pending").toString().toLowerCase();
      if (ps === "paid") stats.paid++;
      else if (ps === "partial") stats.partial++;
      else stats.pending++;

      const service = Number(b.serviceAmount) || 0;
      const lab = Number(b.labAmount) || 0;
      const pharmacy = Number(b.pharmacyAmount) || 0;
      const fees = Number(b.feesAmount) || 0;

      stats.revenueBreakdown.serviceRevenue += service;
      stats.revenueBreakdown.clinicRevenue += service;
      stats.revenueBreakdown.labRevenue += lab;
      stats.revenueBreakdown.pharmacyRevenue += pharmacy;
      stats.revenueBreakdown.feesRevenue += fees;

      const paid = Number(b.amountPaid) || 0;
      const pendingAmt = Number(b.balanceAmount) || 0;
      const pt = (b.paymentType || "").toString().toLowerCase();

      if (pt === "cash") stats.revenueBreakdown.cashCollected += paid;
      else if (pt === "online") stats.revenueBreakdown.onlineCollected += paid;
      else if (pt === "wallet") stats.revenueBreakdown.walletCollected += paid;

      stats.revenueBreakdown.totalCollected += paid;
      stats.revenueBreakdown.pendingAmount += pendingAmt;
      stats.totalReferralPayable += Number(b.partnerPayable) || 0;
      stats.totalBookingAmount += Number(b.finalPayable) || 0;
      stats.totalPayable += Number(b.partnerPayable) || 0;

      const catTotal = service + lab + pharmacy + fees;
      if (catTotal <= 0) return;

      const sShare = service / catTotal;
      const lShare = lab / catTotal;
      const pShare = pharmacy / catTotal;
      const fShare = fees / catTotal;

      if (service > 0) categoryBreakdown.service.footFall += 1;
      if (lab > 0) categoryBreakdown.lab.footFall += 1;
      if (pharmacy > 0) categoryBreakdown.pharmacy.footFall += 1;
      if (fees > 0) categoryBreakdown.fees.footFall += 1;

      categoryBreakdown.service.total += service;
      categoryBreakdown.service.pending += pendingAmt * sShare;
      if (pt === "cash") categoryBreakdown.service.cash += paid * sShare;
      else if (pt === "online") categoryBreakdown.service.online += paid * sShare;
      else if (pt === "wallet") categoryBreakdown.service.wallet += paid * sShare;

      categoryBreakdown.lab.total += lab;
      categoryBreakdown.lab.pending += pendingAmt * lShare;
      if (pt === "cash") categoryBreakdown.lab.cash += paid * lShare;
      else if (pt === "online") categoryBreakdown.lab.online += paid * lShare;
      else if (pt === "wallet") categoryBreakdown.lab.wallet += paid * lShare;

      categoryBreakdown.pharmacy.total += pharmacy;
      categoryBreakdown.pharmacy.pending += pendingAmt * pShare;
      if (pt === "cash") categoryBreakdown.pharmacy.cash += paid * pShare;
      else if (pt === "online") categoryBreakdown.pharmacy.online += paid * pShare;
      else if (pt === "wallet") categoryBreakdown.pharmacy.wallet += paid * pShare;

      categoryBreakdown.fees.total += fees;
      categoryBreakdown.fees.pending += pendingAmt * fShare;
      if (pt === "cash") categoryBreakdown.fees.cash += paid * fShare;
      else if (pt === "online") categoryBreakdown.fees.online += paid * fShare;
      else if (pt === "wallet") categoryBreakdown.fees.wallet += paid * fShare;

      categoryBreakdown.service.referralPayable += Number(b.servicePayable) || 0;
      categoryBreakdown.lab.referralPayable += Number(b.labPayable) || 0;
      categoryBreakdown.pharmacy.referralPayable += Number(b.pharmacyPayable) || 0;
      categoryBreakdown.fees.referralPayable += Number(b.feesPayable) || 0;
    });

    stats.totalRevenue = stats.revenueBreakdown.totalCollected;
    stats.referralPayoutPct = stats.totalBookingAmount > 0
      ? Math.round((stats.totalReferralPayable / stats.totalBookingAmount) * 10000) / 100
      : 0;

    Object.keys(categoryBreakdown).forEach((cat) => {
      Object.keys(categoryBreakdown[cat]).forEach((k) => {
        if (k === "footFall") categoryBreakdown[cat][k] = Number(categoryBreakdown[cat][k]) || 0;
        else categoryBreakdown[cat][k] = Math.round(categoryBreakdown[cat][k]);
      });
    });

    console.log(`🟢 Fast fetch: ${bookings.length} bookings, ${refIds.size} ref contacts`);

    return res.status(200).json({
      success: true,
      count: finalBookings.length,
      stats,
      categoryBreakdown,
      timeFilter: timeFilter || "All",
      bookings: finalBookings,
    });
  } catch (error) {
    console.error("❌ Error fetching all referral bookings:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
});
// ============================================================
// PUT /appointment-slots/updatedoctorpayment/:bookingId
// ✅ Accepts: Due | Paid | Partial (+ legacy Pending → normalized to Due)
// ============================================================
router.put("/updatedoctorpayment/:id", async (req, res) => {
  try {
    const { id } = req.params;
    let { doctorPaymentStatus, doctorReferralPaidAmount, paymentType } = req.body;

    console.log("🟢 [updateDoctorPayment] Called with:", { id, doctorPaymentStatus, doctorReferralPaidAmount, paymentType });

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Valid booking ID is required" });
    }

    // ✅ Normalize: Due → Pending
    if (doctorPaymentStatus === "Due") doctorPaymentStatus = "Pending";

    const ALLOWED = ["Pending", "Paid", "Partial"];
    if (!doctorPaymentStatus || !ALLOWED.includes(doctorPaymentStatus)) {
      return res.status(400).json({
        success: false,
        message: `doctorPaymentStatus must be one of: ${ALLOWED.join(", ")}`,
      });
    }

    // ✅ Normalize payment mode → cash / online / wallet only
    const ALLOWED_MODES = ["cash", "online", "wallet"];
    if (paymentType !== undefined) {
      const pt = String(paymentType).toLowerCase();
      if (pt === "card" || pt === "insurance" || pt === "upi") paymentType = "online";
      else if (pt === "cash") paymentType = "cash";
      else if (pt === "wallet") paymentType = "wallet";
      else if (pt === "online") paymentType = "online";
      else paymentType = "cash"; // fallback
    }

    const updateFields = {
      doctorPaymentStatus,
      doctorPaymentUpdatedAt: new Date(),
    };

    if (doctorReferralPaidAmount !== undefined) {
      updateFields.doctorReferralPaidAmount = Number(doctorReferralPaidAmount) || 0;
    }
    if (paymentType !== undefined) {
      updateFields.paymentType = paymentType;
    }

    const booking = await Appointment.findByIdAndUpdate(
      id,
      { $set: updateFields },
      { new: true, runValidators: false }
    );

    if (!booking) {
      return res.status(404).json({ success: false, message: "Booking not found" });
    }

    console.log("✅ Doctor payment updated:", {
      _id: booking._id,
      doctorPaymentStatus: booking.doctorPaymentStatus,
      doctorReferralPaidAmount: booking.doctorReferralPaidAmount,
      paymentType: booking.paymentType,
      doctorPaymentUpdatedAt: booking.doctorPaymentUpdatedAt,
    });

    // ============================================================
    // 📤 SEND WHATSAPP TO REFERRAL DOCTOR ON PAYMENT UPDATE
    // ============================================================
    try {
      if (booking.referralDoctorId) {
        const referralDoctor = await ReferralContact.findById(booking.referralDoctorId);

        if (referralDoctor && referralDoctor.doctorPhone) {
          const targetPhone = referralDoctor.doctorPhone;
          const targetName = referralDoctor.doctorName || "Doctor";

          // Phone format
          let formattedPhone = targetPhone;
          if (!targetPhone.startsWith("+")) {
            formattedPhone = targetPhone.length === 10 ? `+91${targetPhone}` : `+${targetPhone}`;
          }
          const phoneWithoutPlus = formattedPhone.replace("+", "");

          // Variables
          const paidAmount = booking.doctorReferralPaidAmount || 0;
          const statusText = booking.doctorPaymentStatus === "Pending" ? "Due" : booking.doctorPaymentStatus;

          // MSG91 Config
          const msg91AuthKey = "565249AxLd3LEpU17G6aae8ee2P1";
          const integratedNumber = "919010480101";
          const namespace = "05d629cc_9685_4f7f_b57e_b6cbe3793879";
          const templateName = "referral_payment_confirmation";

          const msg91Payload = {
            integrated_number: integratedNumber,
            content_type: "template",
            payload: {
              messaging_product: "whatsapp",
              type: "template",
              template: {
                name: templateName,
                language: { code: "en", policy: "deterministic" },
                namespace: namespace,
                to_and_components: [{
                  to: [phoneWithoutPlus],
                  components: {
                    body_1: { type: "text", value: targetName },
                    body_2: { type: "text", value: String(paidAmount) },
                    body_3: { type: "text", value: statusText },
                  },
                }],
              },
            },
          };

          console.log(`📤 Sending Doctor Payment WhatsApp to: ${phoneWithoutPlus}`);
          const waResponse = await axios.post(
            "https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/",
            msg91Payload,
            { headers: { "Content-Type": "application/json", authkey: msg91AuthKey } }
          );
          console.log("✅ Doctor Payment WhatsApp sent:", waResponse.data);
        } else {
          console.log("⏭️ Referral doctor found but no phone — skipping WhatsApp");
        }
      } else {
        console.log("⏭️ No referralDoctorId — skipping WhatsApp");
      }
    } catch (waError) {
      console.error("❌ Doctor Payment WhatsApp Error (ignored):", waError.response?.data || waError.message);
    }

    return res.status(200).json({ success: true, data: booking });
  } catch (err) {
    console.error("❌ Error updating doctor payment:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});


// ============================================================
// PUT /appointment-slots/updatecustomerpayment/:id
// ✅ Accepts: Due | Paid | Partial (+ legacy Pending → normalized to Due)
// ============================================================
router.put("/updatecustomerpayment/:id", async (req, res) => {
  try {
    const { id } = req.params;
    let { customerPaymentStatus, customerReferralPaidAmount, paymentType } = req.body;

    console.log("🟢 [updateCustomerPayment] Called with:", { id, customerPaymentStatus, customerReferralPaidAmount, paymentType });

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Valid booking ID is required" });
    }

    // ✅ Normalize: Due → Pending
    if (customerPaymentStatus === "Due") customerPaymentStatus = "Pending";

    const ALLOWED = ["Pending", "Paid", "Partial"];
    if (!customerPaymentStatus || !ALLOWED.includes(customerPaymentStatus)) {
      return res.status(400).json({
        success: false,
        message: `customerPaymentStatus must be one of: ${ALLOWED.join(", ")}`,
      });
    }

    // ✅ Normalize payment mode
    if (paymentType !== undefined) {
      const pt = String(paymentType).toLowerCase();
      if (pt === "card" || pt === "insurance" || pt === "upi") paymentType = "online";
      else if (pt === "cash") paymentType = "cash";
      else if (pt === "wallet") paymentType = "wallet";
      else if (pt === "online") paymentType = "online";
      else paymentType = "cash";
    }

    const updateFields = {
      customerPaymentStatus,
      customerPaymentUpdatedAt: new Date(),
    };

    if (customerReferralPaidAmount !== undefined) {
      updateFields.customerReferralPaidAmount = Number(customerReferralPaidAmount) || 0;
    }
    if (paymentType !== undefined) {
      updateFields.paymentType = paymentType;
    }

    const booking = await Appointment.findByIdAndUpdate(
      id,
      { $set: updateFields },
      { new: true, runValidators: false }
    );

    if (!booking) {
      return res.status(404).json({ success: false, message: "Booking not found" });
    }

    console.log("✅ Customer payment updated:", {
      _id: booking._id,
      customerPaymentStatus: booking.customerPaymentStatus,
      customerReferralPaidAmount: booking.customerReferralPaidAmount,
      paymentType: booking.paymentType,
      customerPaymentUpdatedAt: booking.customerPaymentUpdatedAt,
    });

    // ============================================================
    // 📤 SEND WHATSAPP TO REFERRAL CUSTOMER ON PAYMENT UPDATE
    // ============================================================
    try {
      if (booking.referralCustomerId) {
        const referralCustomer = await ReferralContact.findById(booking.referralCustomerId);

        if (referralCustomer && referralCustomer.customerPhone) {
          const targetPhone = referralCustomer.customerPhone;
          const targetName = referralCustomer.customerName || "Partner";

          // Phone format
          let formattedPhone = targetPhone;
          if (!targetPhone.startsWith("+")) {
            formattedPhone = targetPhone.length === 10 ? `+91${targetPhone}` : `+${targetPhone}`;
          }
          const phoneWithoutPlus = formattedPhone.replace("+", "");

          // Variables
          const paidAmount = booking.customerReferralPaidAmount || 0;
          const statusText = booking.customerPaymentStatus === "Pending" ? "Due" : booking.customerPaymentStatus;

          // MSG91 Config
          const msg91AuthKey = "565249AxLd3LEpU17G6aae8ee2P1";
          const integratedNumber = "919010480101";
          const namespace = "05d629cc_9685_4f7f_b57e_b6cbe3793879";
          const templateName = "referral_payment_confirmation";

          const msg91Payload = {
            integrated_number: integratedNumber,
            content_type: "template",
            payload: {
              messaging_product: "whatsapp",
              type: "template",
              template: {
                name: templateName,
                language: { code: "en", policy: "deterministic" },
                namespace: namespace,
                to_and_components: [{
                  to: [phoneWithoutPlus],
                  components: {
                    body_1: { type: "text", value: targetName },
                    body_2: { type: "text", value: String(paidAmount) },
                    body_3: { type: "text", value: statusText },
                  },
                }],
              },
            },
          };

          console.log(`📤 Sending Customer Payment WhatsApp to: ${phoneWithoutPlus}`);
          const waResponse = await axios.post(
            "https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/",
            msg91Payload,
            { headers: { "Content-Type": "application/json", authkey: msg91AuthKey } }
          );
          console.log("✅ Customer Payment WhatsApp sent:", waResponse.data);
        } else {
          console.log("⏭️ Referral customer found but no phone — skipping WhatsApp");
        }
      } else {
        console.log("⏭️ No referralCustomerId — skipping WhatsApp");
      }
    } catch (waError) {
      console.error("❌ Customer Payment WhatsApp Error (ignored):", waError.response?.data || waError.message);
    }

    return res.status(200).json({ success: true, data: booking });
  } catch (err) {
    console.error("❌ Error updating customer payment:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});



router.put("/addmedicines/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { medicines, medicineTotal } = req.body;

    // ✅ Validation
    if (!Array.isArray(medicines)) {
      return res.status(400).json({
        success: false,
        message: "medicines must be an array",
      });
    }

    if (medicines.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one medicine is required",
      });
    }

    // ✅ Validate each medicine
    for (let i = 0; i < medicines.length; i++) {
      const med = medicines[i];
      if (!med.name || typeof med.name !== "string" || med.name.trim() === "") {
        return res.status(400).json({
          success: false,
          message: `Medicine at index ${i} must have a valid name`,
        });
      }
      if (med.price === undefined || med.price === null || isNaN(Number(med.price)) || Number(med.price) < 0) {
        return res.status(400).json({
          success: false,
          message: `Medicine "${med.name}" must have a valid non-negative price`,
        });
      }
    }

    // ✅ Clean/sanitize medicines
    const cleanMedicines = medicines.map((m) => ({
      name: String(m.name).trim(),
      price: Number(m.price) || 0,
    }));

    // ✅ Auto-calculate total if not provided
    const computedTotal =
      medicineTotal !== undefined && medicineTotal !== null
        ? Number(medicineTotal)
        : cleanMedicines.reduce((sum, m) => sum + m.price, 0);

    // ✅ Find and update
    const booking = await AppointmentSlot.findById(id);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found",
      });
    }

    booking.medicines = cleanMedicines;
    booking.medicineTotal = computedTotal;

    await booking.save();

    return res.status(200).json({
      success: true,
      message: `${cleanMedicines.length} medicine(s) added successfully`,
      data: {
        _id: booking._id,
        medicines: booking.medicines,
        medicineTotal: booking.medicineTotal,
      },
    });
  } catch (error) {
    console.error("❌ Error adding medicines:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to add medicines",
    });
  }
});



router.put("/updatemedicinetotal/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { medicineTotal } = req.body;

    // ✅ Validation
    if (medicineTotal === undefined || medicineTotal === null) {
      return res.status(400).json({
        success: false,
        message: "medicineTotal is required",
      });
    }

    const total = Number(medicineTotal);
    if (isNaN(total) || total < 0) {
      return res.status(400).json({
        success: false,
        message: "medicineTotal must be a valid non-negative number",
      });
    }

    // ✅ Find and update
    const booking = await Appointment.findByIdAndUpdate(
      id,
      { medicineTotal: total },
      { new: true, runValidators: true }
    );

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Medicine total updated to ₹${total}`,
      data: {
        _id: booking._id,
        medicineTotal: booking.medicineTotal,
        patientName: booking.patientName,
      },
    });
  } catch (error) {
    console.error("❌ Error updating medicine total:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to update medicine total",
    });
  }
});



router.put("/updatelabtotal/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { labTotal } = req.body;

    // ✅ Validation
    if (labTotal === undefined || labTotal === null) {
      return res.status(400).json({
        success: false,
        message: "labTotal is required",
      });
    }

    const total = Number(labTotal);
    if (isNaN(total) || total < 0) {
      return res.status(400).json({
        success: false,
        message: "labTotal must be a valid non-negative number",
      });
    }

    // ✅ Find and update
    const booking = await Appointment.findByIdAndUpdate(
      id,
      { labTotal: total },
      { new: true, runValidators: true }
    );

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Lab total updated to ₹${total}`,
      data: {
        _id: booking._id,
        labTotal: booking.labTotal,
        patientName: booking.patientName,
      },
    });
  } catch (error) {
    console.error("❌ Error updating lab total:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to update lab total",
    });
  }
});


// // ============================================================
// // POST /appointment-slots/book  — Book Appointment (FULLY FIXED)
// // Trusts frontend financials + Force-overrides after save
// // ============================================================
// router.post("/book", async (req, res) => {
//   try {
//     const {
//       slotId,
//       _id,
//       dayOfWeek,
//       date,
//       appointmentDate,
//       startTime,
//       endTime,
//       startTime24,
//       endTime24,
//       doctorId,
//       doctorName,
//       doctorSpecialization,
//       patientId,
//       patientName,
//       patientAge,
//       patientGender,
//       patientDob,
//       patientTitle,
//       patientAddress,
//       patientCity,
//       patientPincode,
//       patientPhone,
//       patientEmail,
//       purpose,
//       symptoms,
//       paymentType,
//       paymentStatus,
//       partialAmount,
//       appointmentType,
//       priority,

//       // ===== REFERRAL =====
//       referredByCustomer,
//       referredByDoctor,
//       referralCustomerId,
//       referralDoctorId,
//       referralContactId,
//       referredBy,
//       referralCommission,
//       referralCommissionType,

//       // ===== DISCOUNT =====
//       discount,
//       discountType,

//       // ===== FRONTEND-COMPUTED (TRUST THESE) =====
//       subtotal: clientSubtotal,
//       commissionAmount: clientCommissionAmount,
//       finalPayable: clientFinalPayable,
//       finalPayableAmount: clientFinalPayableAmount,
//       grandTotal: clientGrandTotal,
//       totalAmount: clientTotalAmount,
//       amountPaid: clientAmountPaid,
//       balanceAmount: clientBalanceAmount,

//       // ===== OTHER =====
//       insuranceProvider,
//       insurancePolicyNumber,
//       patientBloodGroup,
//       patientMedicalHistory,
//       patientAllergies,
//       patientMedications,
//       notes,
//       isOP,
//       serviceItems,
//       services
//     } = req.body;

//     console.log("📥 Booking request received");
//     console.log("🔍 Frontend financials:", {
//       clientSubtotal,
//       clientCommissionAmount,
//       discount,
//       clientFinalPayable,
//       clientAmountPaid,
//       clientBalanceAmount,
//       paymentStatus,
//     });

//     let slot = null;
//     const finalDate =
//       appointmentDate || date || new Date().toISOString().split("T")[0];

//     // ===== FIND SLOT =====
//     if (_id && mongoose.Types.ObjectId.isValid(_id)) {
//       slot = await AppointmentSlot.findById(_id);
//     }
//     if (!slot && slotId) {
//       if (mongoose.Types.ObjectId.isValid(slotId)) {
//         slot = await AppointmentSlot.findById(slotId);
//       } else {
//         slot = await AppointmentSlot.findOne({ slotId: slotId });
//       }
//     }
//     if (!slot && dayOfWeek && startTime && doctorId) {
//       slot = await AppointmentSlot.findOne({
//         doctorId: doctorId,
//         dayOfWeek: new RegExp(`^${dayOfWeek}$`, "i"),
//         startTime: startTime,
//         status: "available",
//       });
//     }
//     if (!slot && finalDate && startTime && doctorId) {
//       slot = await AppointmentSlot.findOne({
//         doctorId: doctorId,
//         date: finalDate,
//         startTime: startTime,
//         status: "available",
//       });
//     }
//     if (!slot && doctorId && startTime) {
//       slot = await AppointmentSlot.findOne({
//         doctorId: doctorId,
//         startTime: startTime,
//         status: "available",
//       });
//     }

//     if (!slot) {
//       return res.status(404).json({
//         success: false,
//         message: "Slot not found. Please select a valid available slot.",
//       });
//     }

//     if (slot.status !== "available") {
//       return res.status(400).json({
//         success: false,
//         message: `Slot is not available. Current status: ${slot.status}`,
//       });
//     }

//     // Update slot status
//     slot.status = "booked";
//     if (finalDate) slot.date = finalDate;
//     await slot.save();

//     // ===== NORMALIZE REFERRAL =====
//     let finalReferralContactId = null;
//     let finalReferralCustomerId = null;
//     let finalReferralDoctorId = null;
//     let finalReferredBy = "";

//     if (referralDoctorId && mongoose.Types.ObjectId.isValid(referralDoctorId)) {
//       finalReferralDoctorId = referralDoctorId;
//       finalReferralContactId = referralDoctorId;
//     }
//     if (referralCustomerId && mongoose.Types.ObjectId.isValid(referralCustomerId)) {
//       finalReferralCustomerId = referralCustomerId;
//       if (!finalReferralContactId) {
//         finalReferralContactId = referralCustomerId;
//       }
//     }
//     if (
//       !finalReferralContactId &&
//       referralContactId &&
//       mongoose.Types.ObjectId.isValid(referralContactId)
//     ) {
//       finalReferralContactId = referralContactId;
//     }
//     finalReferredBy = referredByDoctor || referredByCustomer || referredBy || "";

//     // ===== ✅ COMPUTE FINANCIALS — TRUST FRONTEND FIRST =====
//     const finalServices = serviceItems || services || [];
//     const servicesTotal = finalServices.reduce(
//       (sum, s) => sum + (Number(s.price) || 0),
//       0
//     );

//     // Server-side fallback calc
//     const commissionPercent = parseFloat(referralCommission) || 0;
//     const serverSubtotal = servicesTotal;
//     const serverCommissionAmount = (serverSubtotal * commissionPercent) / 100;
//     const serverDiscountAmount = Number(discount) || 0;
//     const serverFinalPayable =
//       serverSubtotal - serverCommissionAmount - serverDiscountAmount;

//     // ✅ Trust frontend if provided, else fallback
//     const subtotal =
//       Number.isFinite(Number(clientSubtotal)) && Number(clientSubtotal) > 0
//         ? Number(clientSubtotal)
//         : serverSubtotal;

//     const commissionAmount =
//       Number.isFinite(Number(clientCommissionAmount))
//         ? Number(clientCommissionAmount)
//         : serverCommissionAmount;

//     const discountAmount = Number(discount) || 0;

//     const finalPayableFromClient =
//       Number(clientFinalPayable) ||
//       Number(clientFinalPayableAmount) ||
//       Number(clientGrandTotal) ||
//       Number(clientTotalAmount) ||
//       0;

//     const finalPayable =
//       finalPayableFromClient > 0 ? finalPayableFromClient : serverFinalPayable;

//     // ✅ AMOUNT PAID / BALANCE — trust frontend explicitly
//     const parsedPartial = Number(partialAmount) || 0;
//     const clientSentAmountPaid = Number(clientAmountPaid);
//     const clientSentBalance = Number(clientBalanceAmount);
//     const frontendTrusted =
//       Number.isFinite(clientSentAmountPaid) &&
//       Number.isFinite(clientSentBalance) &&
//       (clientSentAmountPaid > 0 || clientSentBalance > 0);

//     let finalPaymentStatus = paymentStatus || "Pending";
//     let finalAmountPaid = 0;
//     let finalBalanceAmount = finalPayable;

//     if (frontendTrusted) {
//       // ✅ Trust frontend numbers
//       finalAmountPaid = Math.max(
//         0,
//         Math.min(clientSentAmountPaid, finalPayable)
//       );
//       finalBalanceAmount = Math.max(0, finalPayable - finalAmountPaid);

//       if (finalBalanceAmount <= 0 && finalAmountPaid > 0) {
//         finalPaymentStatus = "Paid";
//         finalAmountPaid = finalPayable;
//         finalBalanceAmount = 0;
//       } else if (finalAmountPaid > 0 && finalBalanceAmount > 0) {
//         finalPaymentStatus = "Partial";
//       } else if (finalAmountPaid <= 0) {
//         finalPaymentStatus = paymentStatus === "Due" ? "Due" : "Pending";
//       }
//     } else {
//       // Fallback logic
//       if (paymentStatus === "Paid") {
//         finalAmountPaid = finalPayable;
//         finalBalanceAmount = 0;
//         finalPaymentStatus = "Paid";
//       } else if (paymentStatus === "Partial" && parsedPartial > 0) {
//         finalAmountPaid = Math.min(parsedPartial, finalPayable);
//         finalBalanceAmount = Math.max(0, finalPayable - finalAmountPaid);
//         finalPaymentStatus = finalBalanceAmount === 0 ? "Paid" : "Partial";
//         if (finalPaymentStatus === "Paid") {
//           finalAmountPaid = finalPayable;
//           finalBalanceAmount = 0;
//         }
//       } else if (paymentStatus === "Due") {
//         finalAmountPaid = 0;
//         finalBalanceAmount = finalPayable;
//         finalPaymentStatus = "Due";
//       } else {
//         // Pending or unknown
//         if (parsedPartial > 0) {
//           if (parsedPartial >= finalPayable) {
//             finalPaymentStatus = "Paid";
//             finalAmountPaid = finalPayable;
//             finalBalanceAmount = 0;
//           } else {
//             finalPaymentStatus = "Partial";
//             finalAmountPaid = parsedPartial;
//             finalBalanceAmount = finalPayable - parsedPartial;
//           }
//         } else {
//           finalPaymentStatus = "Pending";
//           finalAmountPaid = 0;
//           finalBalanceAmount = finalPayable;
//         }
//       }
//     }

//     console.log("💰 Computed FINAL:", {
//       subtotal,
//       commissionAmount,
//       discountAmount,
//       finalPayable,
//       finalAmountPaid,
//       finalBalanceAmount,
//       finalPaymentStatus,
//     });

//     // ===== CREATE APPOINTMENT =====
//     const appointmentData = {
//       slotId: slot._id,
//       appointmentDate: finalDate,
//       slotDetails: {
//         dayOfWeek: slot.dayOfWeek || dayOfWeek,
//         date: finalDate,
//         startTime: slot.startTime || startTime,
//         endTime: slot.endTime || endTime,
//         startTime24: slot.startTime24 || startTime24,
//         endTime24: slot.endTime24 || endTime24,
//         doctorId: slot.doctorId || doctorId,
//         doctorName: slot.doctorName || doctorName,
//         doctorSpecialization:
//           slot.doctorSpecialization || doctorSpecialization,
//       },
//       patientId: patientId || undefined,
//       patientName,
//       patientTitle: patientTitle || "Mr.",
//       patientDob: patientDob || "",
//       patientAge,
//       patientGender,
//       patientPhone,
//       patientEmail: patientEmail || "",
//       patientAddress: patientAddress || "",
//       patientCity: patientCity || "",
//       patientPincode: patientPincode || "",
//       patientBloodGroup: patientBloodGroup || "",
//       patientMedicalHistory: patientMedicalHistory || "",
//       patientAllergies: patientAllergies || "",
//       patientMedications: patientMedications || "",
//       purpose: purpose || "",
//       symptoms: symptoms || "",

//       paymentType: paymentType || "cash",
//       paymentStatus: finalPaymentStatus,
//       partialAmount: finalAmountPaid,
//       amountPaid: finalAmountPaid,
//       balanceAmount: finalBalanceAmount,
//       appointmentType: appointmentType || "Consultation",
//       priority: priority || "Normal",

//       // Referral
//       referredBy: finalReferredBy,
//       referralContactId: finalReferralContactId,
//       referralCustomerId: finalReferralCustomerId,
//       referralDoctorId: finalReferralDoctorId,
//       referredByCustomer: referredByCustomer || "",
//       referredByDoctor: referredByDoctor || "",
//       referralCommission: referralCommission || "",
//       referralCommissionType: referralCommissionType || "",

//       // Services
//       services: finalServices.map((s) => ({
//         serviceId: s.serviceId || s._id,
//         name: s.name,
//         price: Number(s.price) || 0,
//         description: s.description || "",
//         paymentStatus: s.paymentStatus || "Pending",
//       })),

//       // ✅ Financials — all synced to same value
//       servicesTotal,
//       subtotal,
//       commissionAmount,
//       discount: discountAmount,
//       discountType: discountType || "₹",
//       finalPayable,
//       finalPayableAmount: finalPayable,
//       grandTotal: finalPayable,
//       totalAmount: finalPayable,
//       totalFee: finalPayable,

//       insuranceProvider: insuranceProvider || "",
//       insurancePolicyNumber: insurancePolicyNumber || "",
//       notes: notes || "",
//       status: "confirmed",
//       bookedAt: new Date(),
//       isOP: isOP || false,
//       partnerPaymentStatus: "Due",
//     };

//     const bookedAppointment = new Appointment(appointmentData);
//     await bookedAppointment.save();

//     // ============================================================
//     // ✅ CRITICAL FIX: FORCE OVERRIDE after save
//     // This bypasses any pre-save hook that recalculates finalPayable
//     // ============================================================
//     await Appointment.updateOne(
//       { _id: bookedAppointment._id },
//       {
//         $set: {
//           servicesTotal,
//           subtotal,
//           commissionAmount,
//           discount: discountAmount,
//           discountType: discountType || "₹",
//           finalPayable,
//           finalPayableAmount: finalPayable,
//           grandTotal: finalPayable,
//           totalAmount: finalPayable,
//           totalFee: finalPayable,
//           amountPaid: finalAmountPaid,
//           balanceAmount: finalBalanceAmount,
//           partialAmount: finalAmountPaid,
//           paymentStatus: finalPaymentStatus,
//         },
//       }
//     );

//     console.log("✅ Force override applied to DB");

//     // ===== FETCH FRESH DOCUMENT =====
//     const populatedAppointment = await Appointment.findById(
//       bookedAppointment._id
//     )
//       .populate("referralContactId")
//       .populate("referralCustomerId")
//       .populate("referralDoctorId");

//     console.log("🎯 Final DB values:", {
//       finalPayable: populatedAppointment.finalPayable,
//       amountPaid: populatedAppointment.amountPaid,
//       balanceAmount: populatedAppointment.balanceAmount,
//       paymentStatus: populatedAppointment.paymentStatus,
//     });

//     return res.status(200).json({
//       success: true,
//       message: `✅ Appointment booked successfully for ${patientName}!`,
//       appointment: populatedAppointment,
//       slot: slot,
//     });
//   } catch (error) {
//     console.error("❌ Error booking appointment:", error);
//     return res.status(500).json({
//       success: false,
//       message: error.message,
//     });
//   }
// });
// ═══════════════════════════════════════════════════════════
// ✅ DOCTOR CONSULTATION VALIDITY (revisit free within validity)
// ═══════════════════════════════════════════════════════════
const parseValidityDays = (v) => {
  const str = String(v || "").trim().toLowerCase();
  if (!str) return 0;
  const m = str.match(/(\d+(?:\.\d+)?)\s*(day|days|d|week|weeks|w|month|months|m)?/);
  if (!m) return 0;
  const n = Number(m[1]) || 0;
  const unit = m[2] || "day";
  if (unit.startsWith("w")) return Math.round(n * 7);
  if (unit.startsWith("m")) return Math.round(n * 30);
  return Math.round(n);
};
const isConsultSvc = (s) => /doctor\s*consultation/i.test(String(s?.name || ""));
const svcNetOf = (s) => {
  const p = Number(s?.price) || 0;
  const d = Number(s?.discount) || 0;
  const disc = s?.discountType === "%" ? (p * d) / 100 : d;
  return Math.max(0, p - disc);
};
const dayNum = (str) => {
  const m = String(str || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : NaN;
};
const dayStr = (n) => new Date(n * 86400000).toISOString().split("T")[0];

// Patient (phone) ki pehli PAID consultation (KOI BHI doctor) ki validity abhi active hai => free
const checkConsultationValidity = async ({ phone, date, validity }) => {
  const none = { free: false };
  const ph = String(phone || "").trim();
  const target = dayNum(date);
  if (!ph || Number.isNaN(target)) return none;

  const prev = await Appointment.find({
    patientPhone: ph,
    status: { $nin: ["cancelled", "Cancelled"] },
    appointmentDate: { $lte: String(date) },
  })
    .select("appointmentDate services validity createdAt slotDetails.doctorName")
    .sort({ appointmentDate: -1, createdAt: -1 })
    .lean();

  for (const p of prev) {
    const paidConsult = (p.services || []).some((s) => isConsultSvc(s) && svcNetOf(s) > 0);
    if (!paidConsult) continue; // free revisit validity ko aage extend nahi karta
    const days = parseValidityDays(p.validity) || parseValidityDays(validity);
    const start = dayNum(p.appointmentDate);
    if (!days || Number.isNaN(start)) return none;
    const diff = target - start;
    if (diff >= 0 && diff <= days) {
      return { free: true, paidOn: p.appointmentDate, validUntil: dayStr(start + days), validityDays: days, paidDoctor: p.slotDetails?.doctorName || "" };
    }
    return none; // sabse latest paid consultation hi count hota hai
  }
  return none;
};

// ✅ UI ke liye: validity check (frontend fee 0 dikhane ke liye)
router.get("/consultation-validity", async (req, res) => {
  try {
    const { phone, date, validity } = req.query;
    const result = await checkConsultationValidity({
      phone,
      date: date || new Date().toISOString().split("T")[0],
      validity,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error("❌ consultation-validity error:", error);
    return res.status(500).json({ success: false, free: false, message: error.message });
  }
});


router.post("/book", async (req, res) => {
  try {
    const {
      slotId,
      _id,
      dayOfWeek,
      date,
      appointmentDate,
      startTime,
      endTime,
      startTime24,
      endTime24,
      doctorId,
      doctorName,
      doctorSpecialization,
      patientId,
      patientName,
      patientAge,
      patientGender,
      patientDob,
      patientTitle,
      patientAddress,
      patientLandmark, // ✅ NEW
      patientCity,
      patientPincode,
      patientPhone,
      patientEmail,
      purpose,
      symptoms,
      paymentType,
      paymentMode, // ✅ frontend ab paymentMode bhejta hai
      paymentStatus,
      partialAmount,
      appointmentType,
      priority,

      // ===== REFERRAL =====
      referredByCustomer,
      referredByDoctor,
      referralCustomerId,
      referralDoctorId,
      referralContactId,
      referredBy,
      referralCommission,
      referralCommissionType,

      // ===== DISCOUNT =====
      discount,
      discountType,

      // ===== FRONTEND-COMPUTED (TRUST THESE) =====
      subtotal: clientSubtotal,
      commissionAmount: clientCommissionAmount,
      finalPayable: clientFinalPayable,
      finalPayableAmount: clientFinalPayableAmount,
      grandTotal: clientGrandTotal,
      totalAmount: clientTotalAmount,
      amountPaid: clientAmountPaid,
      balanceAmount: clientBalanceAmount,

      // ===== OTHER =====
      insuranceProvider,
      insurancePolicyNumber,
      patientBloodGroup,
      patientMedicalHistory,
      patientAllergies,
      patientMedications,
      notes,
      isOP,
      serviceItems,
      services,

      // ===== ✅ LAB / PHARMACY (Lab + / Pharmacy + popup jaisa same shape) =====
      labItems,
      medicineItems,
      labTotal,
      medicineTotal,
      categoryPayment,

      // ===== ✅ OFFER APPLIED =====
      offerApplied,
      validity, // ✅ NEW: doctor ki validity (e.g. "3 days")
      addedBy, // ✅ NEW FIELD ADD KIYA

      // ===== ✅ REGISTRATION DATE/TIME (backdate registration) =====
      createdAt: reqCreatedAt,
      bookedAt: reqBookedAt,
      registrationDate: reqRegistrationDate,
    } = req.body;

    // ✅ Frontend ne registration date bheji ho to wahi use hogi (galat / future date ignore => abhi ka time)
    const regDate = (() => {
      const raw = reqCreatedAt || reqBookedAt || reqRegistrationDate;
      if (!raw) return null;
      const d = new Date(raw);
      if (isNaN(d.getTime())) return null;
      if (d.getTime() > Date.now() + 5 * 60 * 1000) return null;
      return d;
    })();

    console.log("📥 Booking request received (NO VALIDATION MODE)");
    console.log("🔍 Frontend financials:", {
      clientSubtotal,
      clientCommissionAmount,
      discount,
      clientFinalPayable,
      clientAmountPaid,
      clientBalanceAmount,
      paymentStatus,
      offerApplied,
    });

    let slot = null;
    const finalDate =
      appointmentDate || date || new Date().toISOString().split("T")[0];

    // ===== FIND SLOT (BEST EFFORT — NO BLOCKING) =====
    if (_id && mongoose.Types.ObjectId.isValid(_id)) {
      slot = await AppointmentSlot.findById(_id);
    }
    if (!slot && slotId && mongoose.Types.ObjectId.isValid(slotId)) {
      slot = await AppointmentSlot.findById(slotId);
    }
    if (!slot && slotId) {
      slot = await AppointmentSlot.findOne({ slotId: slotId });
    }
    if (!slot && dayOfWeek && startTime && doctorId) {
      slot = await AppointmentSlot.findOne({
        doctorId: doctorId,
        dayOfWeek: new RegExp(`^${dayOfWeek}$`, "i"),
        startTime: startTime,
      });
    }
    if (!slot && finalDate && startTime && doctorId) {
      slot = await AppointmentSlot.findOne({
        doctorId: doctorId,
        date: finalDate,
        startTime: startTime,
      });
    }
    if (!slot && doctorId && startTime) {
      slot = await AppointmentSlot.findOne({
        doctorId: doctorId,
        startTime: startTime,
      });
    }

    if (!slot) {
      console.log("⚠️ No slot found — proceeding without slot linkage");
    } else {
      slot.status = "booked";
      if (finalDate) slot.date = finalDate;
      await slot.save();
    }

    // ===== NORMALIZE REFERRAL =====
    let finalReferralContactId = null;
    let finalReferralCustomerId = null;
    let finalReferralDoctorId = null;
    let finalReferredBy = "";

    if (referralDoctorId && mongoose.Types.ObjectId.isValid(referralDoctorId)) {
      finalReferralDoctorId = referralDoctorId;
      finalReferralContactId = referralDoctorId;
    }
    if (referralCustomerId && mongoose.Types.ObjectId.isValid(referralCustomerId)) {
      finalReferralCustomerId = referralCustomerId;
      if (!finalReferralContactId) {
        finalReferralContactId = referralCustomerId;
      }
    }
    if (
      !finalReferralContactId &&
      referralContactId &&
      mongoose.Types.ObjectId.isValid(referralContactId)
    ) {
      finalReferralContactId = referralContactId;
    }
    finalReferredBy = referredByDoctor || referredByCustomer || referredBy || "";

    // ═══════════════════════════════════════════════════════════
    // ✅ GENERATE CUSTOM PID + BOOKING TYPE
    // ═══════════════════════════════════════════════════════════
    // customPID:  THYYMM##        (e.g. TH261001) — hamesha clean
    // bookingType: "" | "N-Walkin" | "R-Walkin"
    //   - Online booking         → ""
    //   - Walk-In new patient    → "N-Walkin"
    //   - Walk-In returning      → "R-Walkin"
    // ═══════════════════════════════════════════════════════════
    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);          // "26"
    const mm = String(now.getMonth() + 1).padStart(2, "0");  // "10"
    const pidPrefix = `TH${yy}${mm}`;                        // "TH2610"

    // Count existing bookings with same month prefix → next sequence
    const lastPIDDoc = await Appointment.findOne(
      { customPID: { $regex: `^${pidPrefix}\\d{2}$` } },
      { customPID: 1 }
    ).sort({ customPID: -1 });

    let nextSeq = 1;
    if (lastPIDDoc?.customPID) {
      const match = lastPIDDoc.customPID.match(
        new RegExp(`^${pidPrefix}(\\d{2})$`)
      );
      if (match) nextSeq = parseInt(match[1], 10) + 1;
    }
    const seqStr = String(nextSeq).padStart(2, "0");
    const customPID = `${pidPrefix}${seqStr}`;               // "TH261001"

    // ── bookingType: Walk-In vs Online ──
    let bookingType = "";
    const isWalkIn = isOP === true;
    if (isWalkIn) {
      let existingPatient = null;
      if (patientPhone && patientPhone.trim()) {
        existingPatient = await Appointment.findOne({
          patientPhone: patientPhone.trim(),
        })
          .select("_id")
          .lean();
      }
      bookingType = existingPatient ? "R-Walkin" : "N-Walkin";
    }

    console.log("🆔 Generated Custom PID:", customPID, "| bookingType:", bookingType || "(online)");

    // ===== ✅ COMPUTE FINANCIALS — TRUST FRONTEND FIRST =====
    let finalServices = serviceItems || services || [];

    // ===== ✅ VALIDITY: R-Walkin + koi bhi doctor + validity active => Doctor Consultation fee 0 =====
    let consultFreedAmt = 0;
    try {
      if (isOP === true && patientPhone && finalServices.some((s) => isConsultSvc(s) && svcNetOf(s) > 0)) {
        const vc = await checkConsultationValidity({
          phone: patientPhone,
          date: finalDate,
          validity,
        });
        if (vc.free) {
          finalServices = finalServices.map((s) => {
            if (isConsultSvc(s) && svcNetOf(s) > 0) {
              consultFreedAmt += svcNetOf(s);
              return {
                ...s, price: 0, discount: 0, paidAmount: 0, paymentStatus: "Due", paymentMode: "",
                description: `Free revisit (valid till ${vc.validUntil})`,
              };
            }
            return s;
          });
          console.log("🆓 Consultation fee waived (validity):", vc);
        }
      }
    } catch (e) {
      console.error("⚠️ Validity check failed (ignored):", e.message);
    }
    const useClientFin = consultFreedAmt <= 0; // fee badli to frontend ke totals stale hain => server calc
    // ✅ per-service discount (₹ ya %) minus karke net total
    const servicesTotal = finalServices.reduce((sum, s) => {
      const p = Number(s.price) || 0;
      const d = Number(s.discount) || 0;
      const disc = s.discountType === "%" ? (p * d) / 100 : d;
      return sum + Math.max(0, p - disc);
    }, 0);

    // ===== ✅ LAB / PHARMACY ITEMS NORMALIZE =====
    const normalizeCatItems = (arr, category) =>
      (Array.isArray(arr) ? arr : []).map((s, idx) => {
        const price = Number(s.price) || 0;
        const discount = Number(s.discount) || 0;
        const dType = s.discountType === "%" ? "%" : "₹";
        const discountAmt = dType === "%" ? (price * discount) / 100 : discount;
        const net = Math.max(0, price - discountAmt);
        let paid = Number(s.paidAmount) || 0;
        if (s.paymentStatus === "Paid" && paid === 0) paid = net;
        const mode = s.paymentMode && s.paymentMode !== "N/A" ? s.paymentMode : "";
        let status = "Due";
        if (mode) {
          if (paid > 0 && paid >= net) status = "Paid";
          else if (paid > 0) status = "Partial";
        }
        return {
          serviceId: s.serviceId || "",
          name: s.name || (category === "lab" ? `Lab Test ${idx + 1}` : `Medicine ${idx + 1}`),
          price,
          discount,
          discountType: dType,
          paidAmount: paid,
          dueAmount: Math.max(0, net - paid),
          description: s.description || "",
          category,
          paymentMode: mode,
          paymentStatus: status,
          transactionId: s.transactionId || "",
        };
      });
    const finalLabItems = normalizeCatItems(labItems, "lab");
    const finalMedicineItems = normalizeCatItems(medicineItems, "pharmacy");
    const netOf = (it) => {
      const discountAmt = it.discountType === "%" ? (it.price * it.discount) / 100 : it.discount;
      return Math.max(0, it.price - discountAmt);
    };
    const finalLabTotal = finalLabItems.length
      ? finalLabItems.reduce((sum, it) => sum + netOf(it), 0)
      : Number(labTotal) || 0;
    const finalMedicineTotal = finalMedicineItems.length
      ? finalMedicineItems.reduce((sum, it) => sum + netOf(it), 0)
      : Number(medicineTotal) || 0;
    // ===== ✅ LAB ADD HUA + REFERRAL KHALI => CONSULT DOCTOR AUTO "REFERRED BY" =====
    let autoRef = null;
    if (
      finalLabItems.length > 0 &&
      isNoReferral({ contactId: finalReferralContactId, customer: "", doctor: finalReferredBy })
    ) {
      try {
        autoRef = await resolveConsultDoctor({
          phone: patientPhone,
          ownDoctorName: (slot && slot.doctorName) || doctorName,
          ownServices: finalServices,
        });
      } catch (e) {
        console.error("⚠️ Consult doctor auto-referral failed (ignored):", e.message);
      }
    }

    const finalCategoryPayment = categoryPayment
      ? {
        clinic: { paidAmount: Number(categoryPayment.clinic?.paidAmount) || 0 },
        lab: { paidAmount: Number(categoryPayment.lab?.paidAmount) || 0 },
        pharmacy: { paidAmount: Number(categoryPayment.pharmacy?.paidAmount) || 0 },
      }
      : undefined;

    const commissionPercent = parseFloat(referralCommission) || 0;
    const serverSubtotal = servicesTotal + finalLabTotal + finalMedicineTotal;
    const serverCommissionAmount = (serverSubtotal * commissionPercent) / 100;
    const serverDiscountAmount = Number(discount) || 0;

    const offerAmount = Number(offerApplied?.offerAmount) || 0;

    const serverFinalPayable =
      serverSubtotal - serverCommissionAmount - serverDiscountAmount - offerAmount;

    const subtotal =
      useClientFin && Number.isFinite(Number(clientSubtotal)) && Number(clientSubtotal) > 0
        ? Number(clientSubtotal)
        : serverSubtotal;

    const commissionAmount =
      useClientFin && Number.isFinite(Number(clientCommissionAmount))
        ? Number(clientCommissionAmount)
        : serverCommissionAmount;

    const discountAmount = Number(discount) || 0;
    const offerDeduction = offerAmount;

    const finalPayableFromClient = !useClientFin ? 0 : (
      Number(clientFinalPayable) ||
      Number(clientFinalPayableAmount) ||
      Number(clientGrandTotal) ||
      Number(clientTotalAmount) ||
      0);

    const finalPayable =
      finalPayableFromClient > 0 ? finalPayableFromClient : Math.max(0, serverFinalPayable);

    const parsedPartial = Number(partialAmount) || 0;
    const clientSentAmountPaid = Number(clientAmountPaid);
    const clientSentBalance = Number(clientBalanceAmount);
    const frontendTrusted =
      useClientFin &&
      Number.isFinite(clientSentAmountPaid) &&
      Number.isFinite(clientSentBalance) &&
      (clientSentAmountPaid > 0 || clientSentBalance > 0);

    let finalPaymentStatus =
      !paymentStatus || paymentStatus === "Pending" ? "Due" : paymentStatus;
    let finalAmountPaid = 0;
    let finalBalanceAmount = finalPayable;

    if (frontendTrusted) {
      finalAmountPaid = Math.max(0, Math.min(clientSentAmountPaid, finalPayable));
      finalBalanceAmount = Math.max(0, finalPayable - finalAmountPaid);

      if (finalBalanceAmount <= 0 && finalAmountPaid > 0) {
        finalPaymentStatus = "Paid";
        finalAmountPaid = finalPayable;
        finalBalanceAmount = 0;
      } else if (finalAmountPaid > 0 && finalBalanceAmount > 0) {
        finalPaymentStatus = "Partial";
      } else if (finalAmountPaid <= 0) {
        finalPaymentStatus = "Due";
      }
    } else {
      if (paymentStatus === "Paid") {
        finalAmountPaid = finalPayable;
        finalBalanceAmount = 0;
        finalPaymentStatus = "Paid";
      } else if (paymentStatus === "Partial" && parsedPartial > 0) {
        finalAmountPaid = Math.min(parsedPartial, finalPayable);
        finalBalanceAmount = Math.max(0, finalPayable - finalAmountPaid);
        finalPaymentStatus = finalBalanceAmount === 0 ? "Paid" : "Partial";
        if (finalPaymentStatus === "Paid") {
          finalAmountPaid = finalPayable;
          finalBalanceAmount = 0;
        }
      } else if (paymentStatus === "Due") {
        finalAmountPaid = 0;
        finalBalanceAmount = finalPayable;
        finalPaymentStatus = "Due";
      } else {
        if (parsedPartial > 0) {
          if (parsedPartial >= finalPayable) {
            finalPaymentStatus = "Paid";
            finalAmountPaid = finalPayable;
            finalBalanceAmount = 0;
          } else {
            finalPaymentStatus = "Partial";
            finalAmountPaid = parsedPartial;
            finalBalanceAmount = finalPayable - parsedPartial;
          }
        } else {
          finalPaymentStatus = "Due";
          finalAmountPaid = 0;
          finalBalanceAmount = finalPayable;
        }
      }
    }

    console.log("💰 Computed FINAL:", {
      customPID,
      bookingType,
      subtotal,
      commissionAmount,
      discountAmount,
      offerDeduction,
      finalPayable,
      finalAmountPaid,
      finalBalanceAmount,
      finalPaymentStatus,
    });

    // ===== ✅ PAYMENT MODE (frontend: paymentMode; purana paymentType bhi chalega) =====
    const finalPaymentMode = paymentMode || paymentType || "";
    const toModeDisplay = (m) => {
      const v = String(m || "").trim().toLowerCase();
      if (!v || v === "n/a") return "";
      if (v === "card") return "Credit Card";
      return v.charAt(0).toUpperCase() + v.slice(1);
    };

    // ===== CREATE APPOINTMENT =====
    const appointmentData = {
      customPID: customPID,           // ✅ clean PID
      bookingType: bookingType,       // ✅ "" | "N-Walkin" | "R-Walkin"
      slotId: slot ? slot._id : undefined,
      appointmentDate: finalDate,
      slotDetails: {
        dayOfWeek: (slot && slot.dayOfWeek) || dayOfWeek || "",
        date: finalDate,
        startTime: (slot && slot.startTime) || startTime || "",
        endTime: (slot && slot.endTime) || endTime || "",
        startTime24: (slot && slot.startTime24) || startTime24 || "",
        endTime24: (slot && slot.endTime24) || endTime24 || "",
        doctorId: (slot && slot.doctorId) || doctorId || "",
        doctorName: (slot && slot.doctorName) || doctorName || "",
        doctorSpecialization:
          (slot && slot.doctorSpecialization) || doctorSpecialization || "",
      },
      patientId: patientId || undefined,
      patientName: patientName || "Unknown Patient",
      patientTitle: patientTitle || "Mr.",
      patientDob: patientDob || "",
      patientAge: patientAge || "",
      patientGender: patientGender || "",
      patientPhone: patientPhone || "",
      patientEmail: patientEmail || "",
      patientAddress: patientAddress || "",
      patientLandmark: patientLandmark || "", // ✅ NEW
      patientCity: patientCity || "",
      patientPincode: patientPincode || "",
      patientBloodGroup: patientBloodGroup || "",
      patientMedicalHistory: patientMedicalHistory || "",
      patientAllergies: patientAllergies || "",
      patientMedications: patientMedications || "",
      validity: validity ? String(validity) : "", // ✅ NEW
      purpose: purpose || "",
      symptoms: symptoms || "",

      paymentType: finalPaymentMode, // booking-level (frontend isi ko padhta hai)
      paymentStatus: finalPaymentStatus,
      partialAmount: finalAmountPaid,
      amountPaid: finalAmountPaid,
      balanceAmount: finalBalanceAmount,
      appointmentType: appointmentType || "Consultation",
      priority: priority || "Normal",

      referredBy: autoRef ? autoRef.doctorName : finalReferredBy,
      referralContactId: autoRef ? autoRef.contactId : finalReferralContactId,
      referralCustomerId: finalReferralCustomerId,
      referralDoctorId: autoRef ? autoRef.contactId : finalReferralDoctorId,
      referredByCustomer: referredByCustomer || "",
      referredByDoctor: autoRef ? autoRef.doctorName : (referredByDoctor || ""),
      referralCommission: referralCommission || "",
      referralCommissionType: referralCommissionType || "",

      services: finalServices.map((s) => ({
        serviceId: s.serviceId || s._id || undefined,
        name: s.name || "Service",
        price: Number(s.price) || 0,
        discount: Number(s.discount) || 0,                 // ✅ NEW: per-service discount
        discountType: s.discountType === "%" ? "%" : "₹",  // ✅ NEW
        paidAmount: Number(s.paidAmount) || 0,             // ✅ NEW
        transactionId: s.transactionId || "",              // ✅ NEW
        description: s.description || "",
        category: s.category || "", // ✅ pehle drop ho raha tha
        paymentStatus:
          s.paymentStatus && s.paymentStatus !== "Pending" ? s.paymentStatus : "Due",
        // ✅ pehle drop ho raha tha — item paid/partial hai to uska mode, warna khali
        paymentMode:
          s.paymentMode && s.paymentMode !== "N/A"
            ? s.paymentMode
            : s.paymentStatus === "Paid" || s.paymentStatus === "Partial"
              ? toModeDisplay(finalPaymentMode)
              : "",
      })),

      labItems: finalLabItems,
      labTotal: finalLabTotal,
      medicineItems: finalMedicineItems,
      medicineTotal: finalMedicineTotal,
      ...(finalCategoryPayment ? { categoryPayment: finalCategoryPayment } : {}),

      servicesTotal,
      subtotal,
      commissionAmount,
      discount: discountAmount,
      discountType: discountType || "₹",

      offerApplied: offerApplied || null,
      offerDeduction: offerDeduction,

      finalPayable,
      finalPayableAmount: finalPayable,
      grandTotal: finalPayable,
      totalAmount: finalPayable,
      totalFee: finalPayable,

      insuranceProvider: insuranceProvider || "",
      insurancePolicyNumber: insurancePolicyNumber || "",
      notes: notes || "",
      addedBy: addedBy || { name: "N/A", empId: "" },
      status: "confirmed",
      bookedAt: regDate || new Date(),               // ✅ registration date
      ...(regDate ? { createdAt: regDate } : {}),     // ✅ createdAt bhi wahi
      isOP: isOP || false,
      partnerPaymentStatus: "Due",
      clientId: req.clientId || "SUPER_ADMIN",
    };

    const bookedAppointment = new Appointment(appointmentData);
    await bookedAppointment.save();

    // ============================================================
    // ✅ CRITICAL FIX: FORCE OVERRIDE after save
    // ============================================================
    await Appointment.updateOne(
      { _id: bookedAppointment._id },
      {
        $set: {
          customPID: customPID,       // ✅
          bookingType: bookingType,   // ✅
          labItems: finalLabItems,
          labTotal: finalLabTotal,
          medicineItems: finalMedicineItems,
          medicineTotal: finalMedicineTotal,
          ...(finalCategoryPayment ? { categoryPayment: finalCategoryPayment } : {}),
          servicesTotal,
          subtotal,
          commissionAmount,
          discount: discountAmount,
          discountType: discountType || "₹",
          offerApplied: offerApplied || null,
          offerDeduction: offerDeduction,
          finalPayable,
          finalPayableAmount: finalPayable,
          grandTotal: finalPayable,
          totalAmount: finalPayable,
          totalFee: finalPayable,
          amountPaid: finalAmountPaid,
          balanceAmount: finalBalanceAmount,
          partialAmount: finalAmountPaid,
          paymentStatus: finalPaymentStatus,
          addedBy: addedBy || { name: "N/A", empId: "" }, // ✅ YAHAN BHI ADD KAREIN
        },
      }
    );

    console.log("✅ Force override applied to DB | PID:", customPID, "| Type:", bookingType);

    // ===== FETCH FRESH DOCUMENT =====
    const populatedAppointment = await Appointment.findById(
      bookedAppointment._id
    )
      .populate("referralContactId")
      .populate("referralCustomerId")
      .populate("referralDoctorId");

    console.log("🎯 Final DB values:", {
      customPID: populatedAppointment.customPID,
      bookingType: populatedAppointment.bookingType,
      finalPayable: populatedAppointment.finalPayable,
      amountPaid: populatedAppointment.amountPaid,
      balanceAmount: populatedAppointment.balanceAmount,
      paymentStatus: populatedAppointment.paymentStatus,
      offerApplied: populatedAppointment.offerApplied,
      offerDeduction: populatedAppointment.offerDeduction,
    });

    // ============================================================
    // 📤 SEND WHATSAPP NOTIFICATION
    // ============================================================
    try {
      const patientPhone2 = appointmentData.patientPhone;
      const appointmentDateVal = appointmentData.appointmentDate || finalDate;

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const apptDate = new Date(appointmentDateVal);
      apptDate.setHours(0, 0, 0, 0);

      const isTodayOrFuture = apptDate >= today;

      if (!isTodayOrFuture) {
        console.log(`⏭️ Skipping WhatsApp — appointment date is in the past: ${appointmentDateVal}`);
      } else if (patientPhone2) {
        let formattedPhone = patientPhone2;
        if (!patientPhone2.startsWith("+")) {
          if (patientPhone2.length === 10) {
            formattedPhone = `+91${patientPhone2}`;
          } else {
            formattedPhone = `+${patientPhone2}`;
          }
        }
        const phoneWithoutPlus = formattedPhone.replace("+", "");

        const msg91AuthKey = "565249AxLd3LEpU17G6aae8ee2P1";
        const integratedNumber = "919010480303";
        const namespace = "dad418a7_c0d7_42c8_8f6e_1d6abee724f2";
        const templateName = "appointment_booked";

        const patientNameForMsg = appointmentData.patientName || "Patient";

        const formattedDate = new Date(appointmentDateVal).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "long",
          year: "numeric",
        });

        const msg91Payload = {
          integrated_number: integratedNumber,
          content_type: "template",
          payload: {
            messaging_product: "whatsapp",
            type: "template",
            template: {
              name: templateName,
              language: { code: "en", policy: "deterministic" },
              namespace: namespace,
              to_and_components: [
                {
                  to: [phoneWithoutPlus],
                  components: {
                    body_1: { type: "text", value: patientNameForMsg },
                    body_2: { type: "text", value: formattedDate },
                  },
                },
              ],
            },
          },
        };

        console.log("📤 Sending WhatsApp to:", phoneWithoutPlus);
        const waResponse = await axios.post(
          "https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/",
          msg91Payload,
          {
            headers: {
              "Content-Type": "application/json",
              authkey: msg91AuthKey,
            },
          }
        );
        console.log("✅ WhatsApp sent:", waResponse.data);
      }
    } catch (waError) {
      console.error("❌ WhatsApp Error (ignored):", waError.response?.data || waError.message);
    }

    // ============================================================
    // 📤 SEND WHATSAPP TO REFERRAL CUSTOMER (THANK YOU)
    // ============================================================
    try {
      // ✅ referralCustomerId ya referralContactId me se jo mile, use karo
      const refId = finalReferralCustomerId || finalReferralContactId;

      if (refId && mongoose.Types.ObjectId.isValid(refId)) {
        const referralContact = await ReferralContact.findById(refId);

        if (referralContact && referralContact.customerPhone) {
          const targetPhone = referralContact.customerPhone;
          const targetName = referralContact.customerName || "Partner";

          // Phone format
          let formattedPhone = targetPhone;
          if (!targetPhone.startsWith("+")) {
            formattedPhone =
              targetPhone.length === 10 ? `+91${targetPhone}` : `+${targetPhone}`;
          }
          const phoneWithoutPlus = formattedPhone.replace("+", "");

          // Date format
          const appointmentDateVal2 =
            appointmentData.appointmentDate || finalDate;
          const formattedDate2 = new Date(appointmentDateVal2).toLocaleDateString(
            "en-GB",
            { day: "2-digit", month: "long", year: "numeric" }
          );

          // ✅ NAYI authkey + integrated number (jo aapne diye)
          const msg91AuthKeyRef = "565249AxLd3LEpU17G6aae8ee2P1";
          const integratedNumberRef = "919010480101";
          const namespaceRef = "05d629cc_9685_4f7f_b57e_b6cbe3793879";
          const templateNameRef = "referral_thank_you";

          const msg91ReferralPayload = {
            integrated_number: integratedNumberRef,
            content_type: "template",
            payload: {
              messaging_product: "whatsapp",
              type: "template",
              template: {
                name: templateNameRef,
                language: { code: "en", policy: "deterministic" },
                namespace: namespaceRef,
                to_and_components: [
                  {
                    to: [phoneWithoutPlus],
                    components: {
                      body_1: {
                        type: "text",
                        value: appointmentData.patientName || "Patient",
                      },
                      body_2: {
                        type: "text",
                        value: String(appointmentData.patientAge || "N/A"),
                      },
                      body_3: {
                        type: "text",
                        value: formattedDate2,
                      },
                    },
                  },
                ],
              },
            },
          };

          console.log(
            `📤 Sending Referral Thank-You WhatsApp to: ${phoneWithoutPlus} (${targetName})`
          );
          const waRefResponse = await axios.post(
            "https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/",
            msg91ReferralPayload,
            {
              headers: {
                "Content-Type": "application/json",
                authkey: msg91AuthKeyRef,
              },
            }
          );
          console.log("✅ Referral Thank-You WhatsApp sent:", waRefResponse.data);
        } else {
          console.log(
            "⏭️ Referral contact found but no customerPhone — skipping referral WhatsApp"
          );
        }
      } else {
        console.log("⏭️ No valid referral contact ID — skipping referral WhatsApp");
      }
    } catch (refWaError) {
      console.error(
        "❌ Referral WhatsApp Error (ignored):",
        refWaError.response?.data || refWaError.message
      );
    }

    return res.status(200).json({
      success: true,
      message: `✅ Appointment booked successfully for ${patientName || "Unknown Patient"}!`,
      appointment: populatedAppointment,
      slot: slot || null,
      customPID: customPID,       // ✅
      bookingType: bookingType,   // ✅
    });
  } catch (error) {
    console.error("❌ Error booking appointment:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

router.delete("/delete-booking/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking ID",
      });
    }

    const booking = await Appointment.findById(id);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found (already deleted?)",
      });
    }

    // ── Step 1: Free up linked slot (best-effort, non-blocking) ──
    if (booking.slotId) {
      try {
        const linkedSlot = await AppointmentSlot.findById(booking.slotId);
        if (linkedSlot) {
          linkedSlot.status = "available";
          // slot.date ko clear karo taaki dobara book ho sake
          linkedSlot.date = undefined;
          await linkedSlot.save();
        }
      } catch (slotErr) {
        console.warn("⚠️ Slot free-up failed (ignored):", slotErr.message);
      }
    }

    // ── Step 2: Delete booking ──
    await Appointment.findByIdAndDelete(id);

    console.log(`🗑️ Booking deleted: ${id} | PID: ${booking.customPID || "N/A"}`);

    return res.status(200).json({
      success: true,
      message: "✅ Booking deleted successfully",
      deletedId: id,
      customPID: booking.customPID || null,
    });
  } catch (error) {
    console.error("❌ Error deleting booking:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to delete booking",
    });
  }
});




// ============================================================
// POST /appointment-slots/book-online — Online Booking + Razorpay + WhatsApp
// ============================================================

router.post("/book-online", onlineUploadFields, async (req, res) => {
  try {
    // ============ PARSE FORM-DATA ============
    const {
      slotId,
      _id,
      dayOfWeek,
      date,
      appointmentDate,
      startTime,
      endTime,
      startTime24,
      endTime24,
      doctorId,
      doctorName,
      doctorSpecialization,

      clinicId,
      clinicName,

      patientId,
      patientName,
      patientAge,
      patientGender,
      patientDob,
      patientTitle,
      patientAddress,
      patientCity,
      patientPincode,
      patientPhone,
      patientEmail,
      purpose,
      symptoms,

      paymentType,
      paymentStatus,
      partialAmount,
      appointmentType,
      priority,

      // ✅ Razorpay fields
      transactionId,
      razorpayOrderId,
      razorpaySignature,

      // Referral
      referredByCustomer,
      referredByDoctor,
      referralCustomerId,
      referralDoctorId,
      referralContactId,
      referredBy,
      referralCommission,
      referralCommissionType,

      // Discount
      discount,
      discountType,

      // Frontend-computed
      subtotal: clientSubtotal,
      commissionAmount: clientCommissionAmount,
      finalPayable: clientFinalPayable,
      finalPayableAmount: clientFinalPayableAmount,
      grandTotal: clientGrandTotal,
      totalAmount: clientTotalAmount,
      amountPaid: clientAmountPaid,
      balanceAmount: clientBalanceAmount,

      // Other
      insuranceProvider,
      insurancePolicyNumber,
      patientBloodGroup,
      patientMedicalHistory,
      patientAllergies,
      patientMedications,
      notes,
      isOP,
      clientId,
    } = req.body;

    // ---------- Parse JSON string fields safely ----------
    let serviceItems = [];
    let services = [];

    try {
      serviceItems = JSON.parse(req.body.serviceItems || "[]");
      if (!Array.isArray(serviceItems)) serviceItems = [];
    } catch (err) {
      console.warn("⚠️ Failed to parse serviceItems:", err.message);
      serviceItems = [];
    }

    try {
      services = JSON.parse(req.body.services || "[]");
      if (!Array.isArray(services)) services = [];
    } catch (err) {
      console.warn("⚠️ Failed to parse services:", err.message);
      services = [];
    }

    // ---------- Just file paths from Multer ----------
    const reports = (req.files?.reports || []).map(
      (f) => `/uploads/online-reports/${f.filename}`
    );
    const prescriptions = (req.files?.prescriptions || []).map(
      (f) => `/uploads/online-reports/${f.filename}`
    );

    console.log("📥 ONLINE Booking request received");
    console.log("📎 Files:", {
      reports: reports.length,
      prescriptions: prescriptions.length,
    });
    console.log("💳 Payment info:", {
      paymentType,
      paymentStatus,
      transactionId: transactionId ? "✅ present" : "❌ absent",
      razorpayOrderId: razorpayOrderId || "N/A",
    });

    // ============ FIND SLOT ============
    let slot = null;
    const finalDate =
      appointmentDate || date || new Date().toISOString().split("T")[0];

    if (_id && mongoose.Types.ObjectId.isValid(_id)) {
      slot = await AppointmentSlot.findById(_id);
    }
    if (!slot && slotId) {
      if (mongoose.Types.ObjectId.isValid(slotId)) {
        slot = await AppointmentSlot.findById(slotId);
      } else {
        slot = await AppointmentSlot.findOne({ slotId: slotId });
      }
    }
    if (!slot && dayOfWeek && startTime && doctorId) {
      slot = await AppointmentSlot.findOne({
        doctorId: doctorId,
        dayOfWeek: new RegExp(`^${dayOfWeek}$`, "i"),
        startTime: startTime,
        status: "available",
      });
    }
    if (!slot && finalDate && startTime && doctorId) {
      slot = await AppointmentSlot.findOne({
        doctorId: doctorId,
        date: finalDate,
        startTime: startTime,
        status: "available",
      });
    }
    if (!slot && doctorId && startTime) {
      slot = await AppointmentSlot.findOne({
        doctorId: doctorId,
        startTime: startTime,
        status: "available",
      });
    }

    if (!slot) {
      return res.status(404).json({
        success: false,
        message: "Slot not found. Please select a valid available slot.",
      });
    }

    if (slot.status !== "available") {
      return res.status(400).json({
        success: false,
        message: `Slot is not available. Current status: ${slot.status}`,
      });
    }

    // ============ NORMALIZE REFERRAL ============
    let finalReferralContactId = null;
    let finalReferralCustomerId = null;
    let finalReferralDoctorId = null;
    let finalReferredBy = "";

    if (referralDoctorId && mongoose.Types.ObjectId.isValid(referralDoctorId)) {
      finalReferralDoctorId = referralDoctorId;
      finalReferralContactId = referralDoctorId;
    }
    if (referralCustomerId && mongoose.Types.ObjectId.isValid(referralCustomerId)) {
      finalReferralCustomerId = referralCustomerId;
      if (!finalReferralContactId) {
        finalReferralContactId = referralCustomerId;
      }
    }
    if (
      !finalReferralContactId &&
      referralContactId &&
      mongoose.Types.ObjectId.isValid(referralContactId)
    ) {
      finalReferralContactId = referralContactId;
    }
    finalReferredBy = referredByDoctor || referredByCustomer || referredBy || "";

    // ============ COMPUTE FINANCIALS ============
    const finalServices = serviceItems.length ? serviceItems : services || [];

    const servicesTotal = finalServices.reduce(
      (sum, s) => sum + (Number(s.price) || 0),
      0
    );

    const commissionPercent = parseFloat(referralCommission) || 0;
    const serverSubtotal = servicesTotal;
    const serverCommissionAmount = (serverSubtotal * commissionPercent) / 100;
    const serverDiscountAmount = Number(discount) || 0;
    const serverFinalPayable =
      serverSubtotal - serverCommissionAmount - serverDiscountAmount;

    const subtotal =
      Number.isFinite(Number(clientSubtotal)) && Number(clientSubtotal) > 0
        ? Number(clientSubtotal)
        : serverSubtotal;

    const commissionAmount = Number.isFinite(Number(clientCommissionAmount))
      ? Number(clientCommissionAmount)
      : serverCommissionAmount;

    const discountAmount = Number(discount) || 0;

    const finalPayableFromClient =
      Number(clientFinalPayable) ||
      Number(clientFinalPayableAmount) ||
      Number(clientGrandTotal) ||
      Number(clientTotalAmount) ||
      0;

    const finalPayable =
      finalPayableFromClient > 0 ? finalPayableFromClient : serverFinalPayable;

    // ============================================================
    // ✅ RAZORPAY FLOW
    // ============================================================
    const isOnlinePayment =
      paymentType === "online" ||
      paymentType === "card" ||
      paymentType === "upi";

    // -------- Case A: Create Razorpay Order --------
    if (isOnlinePayment && !transactionId && finalPayable > 0) {
      try {
        const razorpayOrder = await razorpay.orders.create({
          amount: Math.round(finalPayable * 100),
          currency: "INR",
          receipt: `apt_${Date.now()}`,
          notes: {
            patientName: patientName || "",
            patientPhone: patientPhone || "",
            doctorName: doctorName || "",
            appointmentDate: finalDate || "",
            slotId: String(slot._id),
          },
        });

        console.log("🧾 Razorpay order created:", razorpayOrder.id);

        return res.status(200).json({
          success: true,
          requiresPayment: true,
          message: "Razorpay order created. Complete payment to confirm booking.",
          razorpayOrder: {
            id: razorpayOrder.id,
            amount: razorpayOrder.amount,
            currency: razorpayOrder.currency,
            keyId: process.env.RAZORPAY_KEY_ID || "rzp_test_TQkLWUaBkiSKBY",
          },
          amount: finalPayable,
        });
      } catch (razorpayErr) {
        console.error("❌ Razorpay order creation failed:", razorpayErr);
        return res.status(500).json({
          success: false,
          message: "Failed to create Razorpay order",
          error: razorpayErr.message,
        });
      }
    }

    // -------- Case B: Verify Razorpay Payment --------
    let verifiedPayment = null;
    let finalPaymentStatus = paymentStatus || "Pending";
    let finalAmountPaid = 0;
    let finalBalanceAmount = finalPayable;

    if (isOnlinePayment && transactionId) {
      try {
        const payment = await razorpay.payments.fetch(transactionId);

        if (
          payment.status === "captured" ||
          payment.status === "authorized"
        ) {
          verifiedPayment = payment;
          console.log("✅ Razorpay payment verified:", {
            id: payment.id,
            amount: payment.amount,
            status: payment.status,
          });
        } else {
          console.warn("⚠️ Razorpay payment not captured:", payment.status);
          return res.status(400).json({
            success: false,
            message: `Payment not successful. Status: ${payment.status}`,
          });
        }
      } catch (verifyErr) {
        console.error("❌ Razorpay payment verify failed:", verifyErr);
        return res.status(400).json({
          success: false,
          message: "Payment verification failed. Please try again.",
          error: verifyErr.message,
        });
      }
    }

    // ============ FINAL PAYMENT STATUS CALC ============
    if (verifiedPayment) {
      const paidInRupees = Number(verifiedPayment.amount) / 100;
      finalAmountPaid = Math.min(paidInRupees, finalPayable);
      finalBalanceAmount = Math.max(0, finalPayable - finalAmountPaid);

      if (finalBalanceAmount <= 0) {
        finalPaymentStatus = "Paid";
        finalAmountPaid = finalPayable;
        finalBalanceAmount = 0;
      } else if (finalAmountPaid > 0) {
        finalPaymentStatus = "Partial";
      }
    } else {
      const parsedPartial = Number(partialAmount) || 0;
      const clientSentAmountPaid = Number(clientAmountPaid);
      const clientSentBalance = Number(clientBalanceAmount);
      const frontendTrusted =
        Number.isFinite(clientSentAmountPaid) &&
        Number.isFinite(clientSentBalance) &&
        (clientSentAmountPaid > 0 || clientSentBalance > 0);

      if (frontendTrusted) {
        finalAmountPaid = Math.max(0, Math.min(clientSentAmountPaid, finalPayable));
        finalBalanceAmount = Math.max(0, finalPayable - finalAmountPaid);

        if (finalBalanceAmount <= 0 && finalAmountPaid > 0) {
          finalPaymentStatus = "Paid";
          finalAmountPaid = finalPayable;
          finalBalanceAmount = 0;
        } else if (finalAmountPaid > 0 && finalBalanceAmount > 0) {
          finalPaymentStatus = "Partial";
        } else if (finalAmountPaid <= 0) {
          finalPaymentStatus = paymentStatus === "Due" ? "Due" : "Pending";
        }
      } else {
        if (paymentStatus === "Paid") {
          finalAmountPaid = finalPayable;
          finalBalanceAmount = 0;
          finalPaymentStatus = "Paid";
        } else if (paymentStatus === "Partial" && parsedPartial > 0) {
          finalAmountPaid = Math.min(parsedPartial, finalPayable);
          finalBalanceAmount = Math.max(0, finalPayable - finalAmountPaid);
          finalPaymentStatus = finalBalanceAmount === 0 ? "Paid" : "Partial";
        } else if (paymentStatus === "Due") {
          finalAmountPaid = 0;
          finalBalanceAmount = finalPayable;
          finalPaymentStatus = "Due";
        } else {
          if (parsedPartial > 0) {
            if (parsedPartial >= finalPayable) {
              finalPaymentStatus = "Paid";
              finalAmountPaid = finalPayable;
              finalBalanceAmount = 0;
            } else {
              finalPaymentStatus = "Partial";
              finalAmountPaid = parsedPartial;
              finalBalanceAmount = finalPayable - parsedPartial;
            }
          } else {
            finalPaymentStatus = "Pending";
            finalAmountPaid = 0;
            finalBalanceAmount = finalPayable;
          }
        }
      }
    }

    console.log("💰 Computed FINAL:", {
      subtotal,
      commissionAmount,
      discountAmount,
      finalPayable,
      finalAmountPaid,
      finalBalanceAmount,
      finalPaymentStatus,
    });

    // ═══════════════════════════════════════════════════════════
    // ✅ GENERATE CUSTOM PID + BOOKING TYPE (same as /book)
    // ═══════════════════════════════════════════════════════════
    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const pidPrefix = `TH${yy}${mm}`;

    const lastPIDDoc = await Appointment.findOne(
      { customPID: { $regex: `^${pidPrefix}\\d{2}$` } },
      { customPID: 1 }
    ).sort({ customPID: -1 });

    let nextSeq = 1;
    if (lastPIDDoc?.customPID) {
      const match = lastPIDDoc.customPID.match(
        new RegExp(`^${pidPrefix}(\\d{2})$`)
      );
      if (match) nextSeq = parseInt(match[1], 10) + 1;
    }
    const seqStr = String(nextSeq).padStart(2, "0");
    const customPID = `${pidPrefix}${seqStr}`;

    const bookingType = "";

    console.log(
      "🆔 Generated Custom PID:",
      customPID,
      "| bookingType:",
      bookingType || "(online)"
    );

    // ============ BOOK SLOT ============
    slot.status = "booked";
    if (finalDate) slot.date = finalDate;
    await slot.save();

    // ============ CREATE APPOINTMENT ============
    const appointmentData = {
      customPID: customPID,
      bookingType: bookingType,
      slotId: slot._id,
      appointmentDate: finalDate,
      slotDetails: {
        dayOfWeek: slot.dayOfWeek || dayOfWeek,
        date: finalDate,
        startTime: slot.startTime || startTime,
        endTime: slot.endTime || endTime,
        startTime24: slot.startTime24 || startTime24,
        endTime24: slot.endTime24 || endTime24,
        doctorId: slot.doctorId || doctorId,
        doctorName: slot.doctorName || doctorName,
        doctorSpecialization:
          slot.doctorSpecialization || doctorSpecialization,
      },

      patientId: patientId || undefined,
      patientName,
      patientTitle: patientTitle || "Mr.",
      patientDob: patientDob || "",
      patientAge,
      patientGender,
      patientPhone,
      patientEmail: patientEmail || "",
      patientAddress: patientAddress || "",
      patientCity: patientCity || "",
      patientPincode: patientPincode || "",
      patientBloodGroup: patientBloodGroup || "",
      patientMedicalHistory: patientMedicalHistory || "",
      patientAllergies: patientAllergies || "",
      patientMedications: patientMedications || "",
      purpose: purpose || "Doctor Consultation",
      symptoms: symptoms || "",

      paymentType: paymentType || "cash",
      paymentStatus: finalPaymentStatus,
      partialAmount: finalAmountPaid,
      amountPaid: finalAmountPaid,
      balanceAmount: finalBalanceAmount,

      paymentTransactionId: transactionId || "",
      razorpayOrderId: razorpayOrderId || "",
      razorpayPaymentId: transactionId || "",

      appointmentType: appointmentType || "Online Consultation",
      priority: priority || "Normal",

      isOP: false,
      bookingType: bookingType || "Online",
      isOnline: true,
      clinicId: clinicId || "",
      clinicName: clinicName || "",

      reports: reports,
      prescriptions: prescriptions,

      referredBy: finalReferredBy,
      referralContactId: finalReferralContactId,
      referralCustomerId: finalReferralCustomerId,
      referralDoctorId: finalReferralDoctorId,
      referredByCustomer: referredByCustomer || "",
      referredByDoctor: referredByDoctor || "",
      referralCommission: referralCommission || "",
      referralCommissionType: referralCommissionType || "",

      services: finalServices.map((s) => ({
        serviceId: s.serviceId || s._id,
        name: s.name,
        price: Number(s.price) || 0,
        quantity: Number(s.quantity) || 1,
        description: s.description || "",
        paymentStatus: finalPaymentStatus || "Pending",
        paidAmount: finalAmountPaid || 0,
        paymentMode: isOnlinePayment ? "online" : (paymentType || ""),
        transactionId: transactionId || "",
      })),
      servicesTotal,
      subtotal,
      commissionAmount,
      discount: discountAmount,
      discountType: discountType || "₹",
      finalPayable,
      finalPayableAmount: finalPayable,
      grandTotal: finalPayable,
      totalAmount: finalPayable,
      totalFee: finalPayable,

      insuranceProvider: insuranceProvider || "",
      insurancePolicyNumber: insurancePolicyNumber || "",
      notes: notes || "",

      // ✅ ADDED BY — customer (patient) ka naam
      addedBy: {
        name: patientName || "N/A",
        empId: "",
      },

      status: "confirmed",
      bookedAt: new Date(),
      partnerPaymentStatus: "Due",
      clientId: req.clientId || clientId || "SUPER_ADMIN",
    };

    const bookedAppointment = new Appointment(appointmentData);
    await bookedAppointment.save();

    // ============ FORCE OVERRIDE ============
    await Appointment.updateOne(
      { _id: bookedAppointment._id },
      {
        $set: {
          customPID: customPID,
          servicesTotal,
          subtotal,
          commissionAmount,
          discount: discountAmount,
          discountType: discountType || "₹",
          finalPayable,
          finalPayableAmount: finalPayable,
          grandTotal: finalPayable,
          totalAmount: finalPayable,
          totalFee: finalPayable,
          amountPaid: finalAmountPaid,
          balanceAmount: finalBalanceAmount,
          partialAmount: finalAmountPaid,
          paymentStatus: finalPaymentStatus,
          paymentTransactionId: transactionId || "",
          razorpayOrderId: razorpayOrderId || "",
          razorpayPaymentId: transactionId || "",
          isOP: false,
          bookingType: bookingType || "Online",
          isOnline: true,
          // ✅ ADDED BY override
          addedBy: {
            name: patientName || "N/A",
            empId: "",
          },
        },
      }
    );

    console.log(
      "✅ Appointment saved | PID:",
      customPID,
      "| bookingType:",
      bookingType || "Online"
    );

    const populatedAppointment = await Appointment.findById(bookedAppointment._id)
      .populate("referralContactId")
      .populate("referralCustomerId")
      .populate("referralDoctorId");

    console.log("🎯 Final:", {
      customPID: populatedAppointment.customPID,
      finalPayable: populatedAppointment.finalPayable,
      paymentStatus: populatedAppointment.paymentStatus,
      transactionId: populatedAppointment.paymentTransactionId || "N/A",
      reports: populatedAppointment.reports?.length || 0,
      prescriptions: populatedAppointment.prescriptions?.length || 0,
      addedBy: populatedAppointment.addedBy,
    });

    // ============================================================
    // 📤 SEND WHATSAPP NOTIFICATION(S)
    // ============================================================
    try {
      const patientPhoneRaw = appointmentData.patientPhone;
      if (patientPhoneRaw) {
        let formattedPhone = patientPhoneRaw;
        if (!patientPhoneRaw.startsWith("+")) {
          if (patientPhoneRaw.length === 10) {
            formattedPhone = `+91${patientPhoneRaw}`;
          } else {
            formattedPhone = `+${patientPhoneRaw}`;
          }
        }
        const phoneWithoutPlus = formattedPhone.replace("+", "");

        const msg91AuthKey = "565249AxLd3LEpU17G6aae8ee2P1";
        const integratedNumber = "919010480303";

        // ---------- 1️⃣ Appointment Booked Template ----------
        try {
          const bookedNamespace = "dad418a7_c0d7_42c8_8f6e_1d6abee724f2";
          const bookedTemplateName = "appointment_booked";

          const patientNameForMsg = appointmentData.patientName || "Patient";
          const appointmentDate = appointmentData.appointmentDate || finalDate;

          const formattedDate = new Date(appointmentDate).toLocaleDateString(
            "en-GB",
            {
              day: "2-digit",
              month: "long",
              year: "numeric",
            }
          );

          const bookedPayload = {
            integrated_number: integratedNumber,
            content_type: "template",
            payload: {
              messaging_product: "whatsapp",
              type: "template",
              template: {
                name: bookedTemplateName,
                language: { code: "en", policy: "deterministic" },
                namespace: bookedNamespace,
                to_and_components: [
                  {
                    to: [phoneWithoutPlus],
                    components: {
                      body_1: { type: "text", value: patientNameForMsg },
                      body_2: { type: "text", value: formattedDate },
                    },
                  },
                ],
              },
            },
          };

          console.log("📤 Sending BOOKED WhatsApp to:", phoneWithoutPlus);
          const bookedResponse = await axios.post(
            "https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/",
            bookedPayload,
            {
              headers: {
                "Content-Type": "application/json",
                authkey: msg91AuthKey,
              },
            }
          );
          console.log("✅ Booked WhatsApp sent:", bookedResponse.data);
        } catch (bookedErr) {
          console.error(
            "❌ Booked WhatsApp Error (ignored):",
            bookedErr.response?.data || bookedErr.message
          );
        }

        // ---------- 2️⃣ Patient Login URL Template ----------
        try {
          const loginTemplateName = "patient_login_url";

          const patientLoginUrl = "https://www.timelyhealth.in/patientlogin";

          const loginPayload = {
            integrated_number: integratedNumber,
            content_type: "template",
            payload: {
              messaging_product: "whatsapp",
              type: "template",
              template: {
                name: loginTemplateName,
                language: { code: "en", policy: "deterministic" },
                namespace: null,
                to_and_components: [
                  {
                    to: [phoneWithoutPlus],
                    components: {
                      body_1: {
                        type: "text",
                        value: appointmentData.patientName || "Patient",
                      },
                      body_2: {
                        type: "text",
                        value: patientLoginUrl,
                      },
                    },
                  },
                ],
              },
            },
          };

          console.log("📤 Sending LOGIN URL WhatsApp to:", phoneWithoutPlus);
          const loginResponse = await axios.post(
            "https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/",
            loginPayload,
            {
              headers: {
                "Content-Type": "application/json",
                authkey: msg91AuthKey,
              },
            }
          );
          console.log("✅ Login URL WhatsApp sent:", loginResponse.data);
        } catch (loginErr) {
          console.error(
            "❌ Login URL WhatsApp Error (ignored):",
            loginErr.response?.data || loginErr.message
          );
        }
      }
    } catch (waError) {
      console.error(
        "❌ WhatsApp Outer Error (ignored):",
        waError.response?.data || waError.message
      );
    }

    return res.status(200).json({
      success: true,
      message: `✅ Online appointment booked successfully for ${patientName}!`,
      appointment: populatedAppointment,
      slot: slot,
      customPID: customPID,
      bookingType: bookingType,
      payment: {
        method: isOnlinePayment ? "razorpay" : paymentType || "cash",
        status: finalPaymentStatus,
        amountPaid: finalAmountPaid,
        balanceAmount: finalBalanceAmount,
        transactionId: transactionId || null,
        razorpayOrderId: razorpayOrderId || null,
      },
      files: {
        reports: reports.length,
        prescriptions: prescriptions.length,
      },
    });
  } catch (error) {
    console.error("❌ Error booking ONLINE appointment:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});



// ✅ item net amount — discount ₹ ya % (clinic / lab / pharmacy sab ke liye)
const itemNetAmount = (price, discount, discountType) => {
  const p = Number(price) || 0, d = Number(discount) || 0;
  const disc = discountType === "%" ? (p * d) / 100 : d;
  return Math.max(0, p - disc);
};


// router.put("/updateop/:bookingId", async (req, res) => {
//   try {
//     const { bookingId } = req.params;

//     if (!mongoose.Types.ObjectId.isValid(bookingId)) {
//       return res.status(400).json({ success: false, message: "Invalid booking ID" });
//     }

//     const existing = await Appointment.findById(bookingId);
//     if (!existing) {
//       return res.status(404).json({ success: false, message: "Booking not found" });
//     }

//     const {
//       slotId, appointmentDate, doctorId,
//       patientTitle, patientName, patientAge, patientDob, patientGender, patientPhone, patientEmail,
//       patientAddress, patientLandmark, patientCity, patientPincode, purpose, symptoms, paymentType, paymentStatus, partialAmount,
//       referredByCustomer, referredByDoctor, referralCustomerId, referralDoctorId, referralContactId, referredBy,
//       referralCommission, referralCommissionType, discount, discountType,
//       removeReferral, replaceReferral,
//       subtotal: clientSubtotal, commissionAmount: clientCommissionAmount, finalPayable: clientFinalPayable,
//       finalPayableAmount: clientFinalPayableAmount, grandTotal: clientGrandTotal, totalAmount: clientTotalAmount,
//       amountPaid: clientAmountPaid, balanceAmount: clientBalanceAmount,
//       serviceItems, services, status,
//       medicineTotal: reqMedicineTotal, labTotal: reqLabTotal,
//       labItems: reqLabItems, medicineItems: reqMedicineItems,
//     } = req.body;

//     // ===== NORMALIZE REFERRALS =====
//     // removeReferral=true  -> referral ke saare details DB se clean
//     // replaceReferral=true -> body ke referral fields hi final (purane ids/naam overwrite)
//     // dono nahi (payment-update jaise flows) -> existing referral untouched
//     const toObjId = (v) => {
//       const raw = v && typeof v === "object" && v._id ? v._id : v;
//       return raw && mongoose.Types.ObjectId.isValid(String(raw)) ? String(raw) : null;
//     };
//     const isRemove = removeReferral === true || removeReferral === "true";
//     const isReplace = isRemove || replaceReferral === true || replaceReferral === "true";

//     let finalReferralContactId = existing.referralContactId || null;
//     let finalReferralCustomerId = existing.referralCustomerId || null;
//     let finalReferralDoctorId = existing.referralDoctorId || null;
//     let finalReferredByCustomer = existing.referredByCustomer || "";
//     let finalReferredByDoctor = existing.referredByDoctor || "";
//     let finalReferredBy = existing.referredBy || "";
//     let finalReferralCommission = existing.referralCommission || "";
//     let finalReferralCommissionType = existing.referralCommissionType || "";

//     if (isRemove) {
//       finalReferralContactId = null; finalReferralCustomerId = null; finalReferralDoctorId = null;
//       finalReferredByCustomer = ""; finalReferredByDoctor = ""; finalReferredBy = "";
//       finalReferralCommission = ""; finalReferralCommissionType = "";
//     } else if (isReplace) {
//       finalReferralDoctorId = toObjId(referralDoctorId);
//       finalReferralCustomerId = toObjId(referralCustomerId);
//       finalReferralContactId = finalReferralDoctorId || finalReferralCustomerId || null;
//       finalReferredByCustomer = referredByCustomer || "";
//       finalReferredByDoctor = referredByDoctor || "";
//       finalReferredBy = finalReferredByDoctor || finalReferredByCustomer || "";
//       const hasAnyReferral = !!(finalReferralContactId || finalReferredByCustomer || finalReferredByDoctor);
//       finalReferralCommission = hasAnyReferral ? (referralCommission ?? "") : "";
//       finalReferralCommissionType = hasAnyReferral ? (referralCommissionType || "") : "";
//     } else {
//       const d = toObjId(referralDoctorId), cu = toObjId(referralCustomerId), ct = toObjId(referralContactId);
//       if (d) { finalReferralDoctorId = d; finalReferralContactId = d; }
//       if (cu) { finalReferralCustomerId = cu; if (!finalReferralContactId) finalReferralContactId = cu; }
//       if (!finalReferralContactId && ct) finalReferralContactId = ct;
//       if (referredByCustomer) finalReferredByCustomer = referredByCustomer;
//       if (referredByDoctor) finalReferredByDoctor = referredByDoctor;
//       finalReferredBy = referredByDoctor || referredByCustomer || referredBy || existing.referredBy || "";
//       if (referralCommission !== undefined) finalReferralCommission = referralCommission || "";
//       if (referralCommissionType !== undefined) finalReferralCommissionType = referralCommissionType || "";
//     }

//     // ===== NORMALIZE SERVICES =====
//     const finalServices = (Array.isArray(serviceItems) && serviceItems.length > 0 && serviceItems) || (Array.isArray(services) && services.length > 0 && services) || [];
//     // ✅ per-service net amount (discount: ₹ ya %) — Lab items jaisa hi
//     const svcNet = (s) => {
//       const price = Number(s.price) || 0;
//       const d = Number(s.discount) || 0;
//       const disc = s.discountType === "%" ? (price * d) / 100 : d;
//       return Math.max(0, price - disc);
//     };
//     const normalizedServices = finalServices.map((s) => ({
//       serviceId: s.serviceId || s._id || "",
//       name: s.name || "Service",
//       price: Number(s.price) || 0,
//       paidAmount: Number(s.paidAmount) || (s.paymentStatus === "Paid" ? svcNet(s) : 0),
//       discount: Number(s.discount) || 0,
//       discountType: s.discountType === "%" ? "%" : "₹",
//       transactionId: s.transactionId || "",
//       description: s.description || "",
//       category: s.category || s.serviceCategory || s.type || "",
//       paymentMode: s.paymentMode || "",
//       paymentStatus: s.paymentStatus && s.paymentStatus !== "Pending" ? s.paymentStatus : "Due",
//       addedAt: s.addedAt || new Date(),
//     }));

//     // ===== NORMALIZE LAB ITEMS =====
//     const normalizedLabItems = Array.isArray(reqLabItems)
//       ? reqLabItems.map((item) => {
//         const price = Number(item.price) || 0;
//         const discount = Number(item.discount) || 0;
//         const discountType = item.discountType === "%" ? "%" : "₹"; // 👈 NAYA
//         const paidAmount = Number(item.paidAmount) || 0;

//         // 👈 NAYA: % discount ko amount me convert karo
//         const discountAmt = discountType === "%" ? (price * discount) / 100 : discount;
//         const netAmount = Math.max(0, price - discountAmt);
//         const dueAmount = Math.max(0, netAmount - paidAmount);

//         return {
//           serviceId: item.serviceId || item._id || "",
//           name: item.name || "Lab Test",
//           price: price,
//           discount: discount,
//           discountType: discountType, // 👈 NAYA FIELD
//           paidAmount: paidAmount,
//           dueAmount: dueAmount,
//           transactionId: item.transactionId || "",
//           description: item.description || "",
//           category: "lab",
//           paymentMode: item.paymentMode || "",
//           paymentStatus: item.paymentStatus || "Due",
//         };
//       })
//       : [];
//     // ===== NORMALIZE MEDICINE ITEMS =====
//     const normalizedMedicineItems = Array.isArray(reqMedicineItems)
//       ? reqMedicineItems.map((item) => {
//         const price = Number(item.price) || 0;
//         const discount = Number(item.discount) || 0;
//         const discountType = item.discountType === "%" ? "%" : "₹";
//         const paidAmount = Number(item.paidAmount) || 0;
//         const netAmount = itemNetAmount(price, discount, discountType);
//         const dueAmount = Math.max(0, netAmount - paidAmount); // ✅ Calculate Due

//         return {
//           serviceId: item.serviceId || item._id || "",
//           name: item.name || "Medicine",
//           price: price,
//           discount: discount,
//           discountType: discountType,
//           paidAmount: paidAmount,
//           dueAmount: dueAmount, // ✅ Save Due
//           transactionId: item.transactionId || "",
//           description: item.description || "",
//           category: "pharmacy",
//           paymentMode: item.paymentMode || "",
//           paymentStatus: item.paymentStatus || "Due",
//         };
//       })
//       : [];
//     // ===== COMPUTE FINANCIALS =====
//     // Note: Total = Price - Discount
//     const servicesTotal = normalizedServices.reduce((sum, s) => sum + svcNet(s), 0);
//     // 👈 NAYA: discountType ke hisaab se total calculate karo
//     const computedLabFromItems = normalizedLabItems.reduce((sum, x) => {
//       const price = Number(x.price) || 0;
//       const discountVal = Number(x.discount) || 0;
//       const dType = x.discountType || "₹";
//       const discountAmt = dType === "%" ? (price * discountVal) / 100 : discountVal;
//       return sum + Math.max(0, price - discountAmt);
//     }, 0);
//     const computedMedFromItems = normalizedMedicineItems.reduce((sum, x) => sum + itemNetAmount(x.price, x.discount, x.discountType), 0);

//     const medicineTotal = normalizedMedicineItems.length > 0
//       ? computedMedFromItems
//       : (reqMedicineTotal !== undefined && reqMedicineTotal !== null ? Number(reqMedicineTotal) : Number(existing.medicineTotal) || 0);

//     const labTotal = normalizedLabItems.length > 0
//       ? computedLabFromItems
//       : (reqLabTotal !== undefined && reqLabTotal !== null ? Number(reqLabTotal) : Number(existing.labTotal) || 0);

//     // ===== ✅ LAB PEHLI BAAR ADD + REFERRAL KHALI => CONSULT DOCTOR AUTO "REFERRED BY" =====
//     // (edit form se explicit referral replace/remove ho to touch nahi karte)
//     if (
//       !isReplace &&
//       normalizedLabItems.length > 0 &&
//       !(Array.isArray(existing.labItems) && existing.labItems.length > 0) &&
//       isNoReferral({ contactId: finalReferralContactId, customer: finalReferredByCustomer || finalReferralCustomerId, doctor: finalReferredByDoctor || finalReferredBy })
//     ) {
//       try {
//         const auto = await resolveConsultDoctor({
//           phone: existing.patientPhone,
//           selfId: existing._id,
//           ownDoctorName: existing.slotDetails?.doctorName,
//           ownServices: normalizedServices,
//         });
//         if (auto) {
//           finalReferredByDoctor = auto.doctorName;
//           finalReferredBy = auto.doctorName;
//           finalReferralDoctorId = auto.contactId;
//           finalReferralContactId = auto.contactId;
//         }
//       } catch (e) {
//         console.error("⚠️ Consult doctor auto-referral failed (ignored):", e.message);
//       }
//     }

//     const commissionPercent = parseFloat(finalReferralCommission) || 0;
//     const serverSubtotal = servicesTotal + medicineTotal + labTotal;
//     const serverCommissionAmount = (serverSubtotal * commissionPercent) / 100;
//     const serverDiscountAmount = Number(discount) || 0;
//     const serverFinalPayable = Math.max(0, serverSubtotal - serverCommissionAmount - serverDiscountAmount);

//     const subtotal = Number.isFinite(Number(clientSubtotal)) && Number(clientSubtotal) > 0 ? Number(clientSubtotal) : serverSubtotal;
//     const commissionAmount = isRemove ? 0
//       : (isReplace && !(finalReferralContactId || finalReferredByCustomer || finalReferredByDoctor)) ? 0
//         : (Number.isFinite(Number(clientCommissionAmount)) ? Number(clientCommissionAmount) : serverCommissionAmount);
//     const discountAmount = Number(discount) || 0;

//     const finalPayableFromClient = Number(clientFinalPayable) || Number(clientFinalPayableAmount) || Number(clientGrandTotal) || Number(clientTotalAmount) || 0;
//     const finalPayable = finalPayableFromClient > 0 ? finalPayableFromClient : serverFinalPayable;

//     // ===== COMPUTE PAID AMOUNTS =====
//     const clinicPaidSum = normalizedServices.reduce((sum, s) => sum + (Number(s.paidAmount) || 0), 0);
//     const labPaidSum = normalizedLabItems.reduce((sum, s) => sum + (Number(s.paidAmount) || 0), 0);
//     const pharmacyPaidSum = normalizedMedicineItems.reduce((sum, s) => sum + (Number(s.paidAmount) || 0), 0);

//     const computedCategoryPayment = {
//       clinic: { paidAmount: clinicPaidSum },
//       lab: { paidAmount: labPaidSum },
//       pharmacy: { paidAmount: pharmacyPaidSum },
//     };

//     const totalPaidAll = clinicPaidSum + labPaidSum + pharmacyPaidSum;
//     let finalAmountPaid = Math.min(totalPaidAll, finalPayable);
//     let finalBalanceAmount = Math.max(0, finalPayable - finalAmountPaid);
//     let finalPaymentStatus = "Due";

//     if (finalAmountPaid > 0 && finalBalanceAmount <= 0.5) {
//       finalPaymentStatus = "Paid";
//       finalAmountPaid = finalPayable;
//       finalBalanceAmount = 0;
//     } else if (finalAmountPaid > 0) {
//       finalPaymentStatus = "Partial";
//     }

//     // ===== UPDATE DATA =====
//     const updateData = {
//       patientTitle: patientTitle || "Mr.", patientName: patientName || existing.patientName,
//       patientAge: patientAge ?? existing.patientAge, patientDob: patientDob || "",
//       patientGender: patientGender || existing.patientGender, patientPhone: patientPhone || existing.patientPhone,
//       patientEmail: patientEmail || "", patientAddress: patientAddress || "",
//       patientLandmark: patientLandmark ?? existing.patientLandmark ?? "",
//       patientCity: patientCity || existing.patientCity || "", patientPincode: patientPincode || existing.patientPincode || "",
//       purpose: purpose || "", symptoms: symptoms || "",
//       paymentType: paymentType || "cash", paymentStatus: finalPaymentStatus,
//       partialAmount: finalAmountPaid, amountPaid: finalAmountPaid, balanceAmount: finalBalanceAmount,
//       referredBy: finalReferredBy, referralContactId: finalReferralContactId,
//       referralCustomerId: finalReferralCustomerId, referralDoctorId: finalReferralDoctorId,
//       referredByCustomer: finalReferredByCustomer, referredByDoctor: finalReferredByDoctor,
//       referralCommission: finalReferralCommission, referralCommissionType: finalReferralCommissionType,
//       services: normalizedServices, serviceItems: normalizedServices,
//       labItems: normalizedLabItems, medicineItems: normalizedMedicineItems,
//       servicesTotal, medicineTotal, labTotal, subtotal, commissionAmount,
//       discount: discountAmount, discountType: discountType || "₹",
//       finalPayable, finalPayableAmount: finalPayable, grandTotal: finalPayable,
//       totalAmount: finalPayable, totalFee: finalPayable,
//       status: status || existing.status,
//       categoryPayment: computedCategoryPayment,
//     };

//     if (doctorId && mongoose.Types.ObjectId.isValid(doctorId)) updateData.doctorId = doctorId;
//     if (slotId && mongoose.Types.ObjectId.isValid(slotId)) updateData.slotId = slotId;
//     if (appointmentDate) updateData.appointmentDate = appointmentDate;

//     // ===== ✅ DOCTOR / SLOT CHANGE: slotDetails (doctorId, doctorName, time, date) bhi update karo =====
//     // Pehle sirf slotId badalta tha, slotDetails purana hi rehta tha => UI me doctor change nahi dikhta tha
//     let oldSlotToFree = null;
//     let newSlotDoc = null;
//     if (slotId && mongoose.Types.ObjectId.isValid(slotId)) {
//       try {
//         newSlotDoc = await AppointmentSlot.findById(slotId);
//       } catch (e) {
//         console.error("⚠️ Slot lookup failed (ignored):", e.message);
//       }
//       if (newSlotDoc) {
//         updateData["slotDetails.dayOfWeek"] = newSlotDoc.dayOfWeek || existing.slotDetails?.dayOfWeek || "";
//         updateData["slotDetails.date"] = newSlotDoc.date || appointmentDate || existing.slotDetails?.date || "";
//         updateData["slotDetails.startTime"] = newSlotDoc.startTime || "";
//         updateData["slotDetails.endTime"] = newSlotDoc.endTime || "";
//         updateData["slotDetails.startTime24"] = newSlotDoc.startTime24 || "";
//         updateData["slotDetails.endTime24"] = newSlotDoc.endTime24 || "";
//         updateData["slotDetails.doctorId"] = String(newSlotDoc.doctorId || doctorId || "");
//         updateData["slotDetails.doctorName"] = newSlotDoc.doctorName || "";
//         updateData["slotDetails.doctorSpecialization"] = newSlotDoc.doctorSpecialization || "";
//         if (!appointmentDate && newSlotDoc.date) updateData.appointmentDate = newSlotDoc.date;
//         if (existing.slotId && String(existing.slotId) !== String(newSlotDoc._id)) oldSlotToFree = existing.slotId;
//       }
//     }

//     await Appointment.findByIdAndUpdate(bookingId, updateData, { new: true, runValidators: false });

//     // ============================================================
//     // FORCE OVERRIDE (Bypass middleware)
//     // ============================================================
//     const forceSet = { ...updateData };
//     delete forceSet.patientTitle; delete forceSet.patientName; delete forceSet.patientAge;
//     delete forceSet.patientDob; delete forceSet.patientGender; delete forceSet.patientPhone;
//     delete forceSet.patientEmail; delete forceSet.patientAddress; delete forceSet.patientLandmark; delete forceSet.patientCity;
//     delete forceSet.patientPincode; delete forceSet.purpose; delete forceSet.symptoms;

//     await Appointment.updateOne({ _id: bookingId }, { $set: forceSet });

//     // ===== ✅ Slot status sync: naya slot booked, purana slot (agar koi aur booking nahi) available =====
//     try {
//       if (newSlotDoc) {
//         await AppointmentSlot.updateOne({ _id: newSlotDoc._id }, { $set: { status: "booked" } });
//       }
//       if (oldSlotToFree) {
//         const stillUsed = await Appointment.exists({
//           _id: { $ne: bookingId },
//           slotId: oldSlotToFree,
//           status: { $nin: ["cancelled", "Cancelled"] },
//         });
//         if (!stillUsed) await AppointmentSlot.updateOne({ _id: oldSlotToFree }, { $set: { status: "available" } });
//       }
//     } catch (e) {
//       console.error("⚠️ Slot status sync failed (ignored):", e.message);
//     }

//     const populatedAppointment = await Appointment.findById(bookingId)
//       .populate("referralContactId").populate("referralCustomerId")
//       .populate("referralDoctorId").populate("slotId")
//       .setOptions({ strictPopulate: false });

//     return res.status(200).json({
//       success: true,
//       message: "✅ Appointment updated successfully!",
//       appointment: populatedAppointment,
//     });
//   } catch (error) {
//     console.error("❌ Error updating appointment:", error);
//     return res.status(500).json({ success: false, message: error.message });
//   }
// });



// ===== ✅ PAYMENT HISTORY (har payment ka alag record: 50 Online + 50 Cash) =====
// DB ke purane item se history leta hai, aur sirf naya extra amount naye mode me jodta hai.
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const cleanMode = (m) => {
  const v = String(m || "").trim();
  return v.toLowerCase() === "n/a" ? "" : v;
};
const paidOf = (item) => {
  const paid = Number(item?.paidAmount) || 0;
  if (paid > 0 || item?.paymentStatus !== "Paid") return round2(paid);
  const price = Number(item.price) || 0;
  const d = Number(item.discount) || 0;
  return round2(Math.max(0, price - (item.discountType === "%" ? (price * d) / 100 : d)));
};

const attachPaymentHistory = (newItems, oldItems) => {
  const olds = (Array.isArray(oldItems) ? oldItems : []).map((o) => (o?.toObject ? o.toObject() : o));
  const used = new Set();
  const matches = new Array(newItems.length);
  const tests = [
    (o, n, i, j) => i === j && o.name === n.name,
    (o, n) => o.name === n.name && Number(o.price) === Number(n.price),
    (o, n) => o.name === n.name,
  ];
  tests.forEach((test) => {
    newItems.forEach((n, i) => {
      if (matches[i]) return;
      const j = olds.findIndex((o, idx) => !used.has(idx) && test(o, n, i, idx));
      if (j >= 0) { used.add(j); matches[i] = olds[j]; }
    });
  });

  newItems.forEach((item, i) => {
    const old = matches[i];
    let history = [];
    if (old?.payments?.length) {
      history = old.payments.map((p) => ({
        amount: round2(p.amount), mode: p.mode || "", transactionId: p.transactionId || "", paidAt: p.paidAt,
      }));
    } else if (old && paidOf(old) > 0) {
      // purana data (history nahi thi): jo paid tha wo apne purane mode me ek record
      history = [{
        amount: paidOf(old), mode: cleanMode(old.paymentMode),
        transactionId: old.transactionId || "", paidAt: old.addedAt || null,
      }];
    }

    const mode = cleanMode(item.paymentMode);
    const paid = paidOf(item);
    const total = round2(history.reduce((s, p) => s + p.amount, 0));

    if (paid > total) {
      history.push({ amount: round2(paid - total), mode, transactionId: item.transactionId || "", paidAt: new Date() });
    } else if (paid < total) {
      let extra = round2(total - paid);
      while (extra > 0 && history.length) {
        const last = history[history.length - 1];
        const cut = Math.min(last.amount, extra);
        last.amount = round2(last.amount - cut);
        extra = round2(extra - cut);
        if (last.amount <= 0) history.pop();
      }
    } else if (history.length === 1 && mode) {
      // sirf ek hi payment hai aur mode badla = galti sudhari gayi
      history[0].mode = mode;
      history[0].transactionId = /cash/i.test(mode) ? "" : (item.transactionId || history[0].transactionId);
    }

    item.payments = history;
    const last = history[history.length - 1];
    if (last?.mode) {
      item.paymentMode = last.mode;
      item.transactionId = last.transactionId;
    }
  });
};

router.put("/updateop/:bookingId", async (req, res) => {
  try {
    const { bookingId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ success: false, message: "Invalid booking ID" });
    }

    const existing = await Appointment.findById(bookingId);
    if (!existing) {
      return res.status(404).json({ success: false, message: "Booking not found" });
    }

    const {
      slotId, appointmentDate, doctorId,
      patientTitle, patientName, patientAge, patientDob, patientGender, patientPhone, patientEmail,
      patientAddress, patientLandmark, patientCity, patientPincode, purpose, symptoms, paymentType, paymentStatus, partialAmount,
      referredByCustomer, referredByDoctor, referralCustomerId, referralDoctorId, referralContactId, referredBy,
      referralCommission, referralCommissionType, discount, discountType,
      removeReferral, replaceReferral,
      subtotal: clientSubtotal, commissionAmount: clientCommissionAmount, finalPayable: clientFinalPayable,
      finalPayableAmount: clientFinalPayableAmount, grandTotal: clientGrandTotal, totalAmount: clientTotalAmount,
      amountPaid: clientAmountPaid, balanceAmount: clientBalanceAmount,
      serviceItems, services, status,
      medicineTotal: reqMedicineTotal, labTotal: reqLabTotal,
      labItems: reqLabItems, medicineItems: reqMedicineItems,
    } = req.body;

    // ===== NORMALIZE REFERRALS =====
    // removeReferral=true  -> referral ke saare details DB se clean
    // replaceReferral=true -> body ke referral fields hi final (purane ids/naam overwrite)
    // dono nahi (payment-update jaise flows) -> existing referral untouched
    const toObjId = (v) => {
      const raw = v && typeof v === "object" && v._id ? v._id : v;
      return raw && mongoose.Types.ObjectId.isValid(String(raw)) ? String(raw) : null;
    };
    const isRemove = removeReferral === true || removeReferral === "true";
    const isReplace = isRemove || replaceReferral === true || replaceReferral === "true";

    let finalReferralContactId = existing.referralContactId || null;
    let finalReferralCustomerId = existing.referralCustomerId || null;
    let finalReferralDoctorId = existing.referralDoctorId || null;
    let finalReferredByCustomer = existing.referredByCustomer || "";
    let finalReferredByDoctor = existing.referredByDoctor || "";
    let finalReferredBy = existing.referredBy || "";
    let finalReferralCommission = existing.referralCommission || "";
    let finalReferralCommissionType = existing.referralCommissionType || "";

    if (isRemove) {
      finalReferralContactId = null; finalReferralCustomerId = null; finalReferralDoctorId = null;
      finalReferredByCustomer = ""; finalReferredByDoctor = ""; finalReferredBy = "";
      finalReferralCommission = ""; finalReferralCommissionType = "";
    } else if (isReplace) {
      finalReferralDoctorId = toObjId(referralDoctorId);
      finalReferralCustomerId = toObjId(referralCustomerId);
      finalReferralContactId = finalReferralDoctorId || finalReferralCustomerId || null;
      finalReferredByCustomer = referredByCustomer || "";
      finalReferredByDoctor = referredByDoctor || "";
      finalReferredBy = finalReferredByDoctor || finalReferredByCustomer || "";
      const hasAnyReferral = !!(finalReferralContactId || finalReferredByCustomer || finalReferredByDoctor);
      finalReferralCommission = hasAnyReferral ? (referralCommission ?? "") : "";
      finalReferralCommissionType = hasAnyReferral ? (referralCommissionType || "") : "";
    } else {
      const d = toObjId(referralDoctorId), cu = toObjId(referralCustomerId), ct = toObjId(referralContactId);
      if (d) { finalReferralDoctorId = d; finalReferralContactId = d; }
      if (cu) { finalReferralCustomerId = cu; if (!finalReferralContactId) finalReferralContactId = cu; }
      if (!finalReferralContactId && ct) finalReferralContactId = ct;
      if (referredByCustomer) finalReferredByCustomer = referredByCustomer;
      if (referredByDoctor) finalReferredByDoctor = referredByDoctor;
      finalReferredBy = referredByDoctor || referredByCustomer || referredBy || existing.referredBy || "";
      if (referralCommission !== undefined) finalReferralCommission = referralCommission || "";
      if (referralCommissionType !== undefined) finalReferralCommissionType = referralCommissionType || "";
    }

    // ===== NORMALIZE SERVICES =====
    const finalServices = (Array.isArray(serviceItems) && serviceItems.length > 0 && serviceItems) || (Array.isArray(services) && services.length > 0 && services) || [];
    // ✅ per-service net amount (discount: ₹ ya %) — Lab items jaisa hi
    const svcNet = (s) => {
      const price = Number(s.price) || 0;
      const d = Number(s.discount) || 0;
      const disc = s.discountType === "%" ? (price * d) / 100 : d;
      return Math.max(0, price - disc);
    };
    const normalizedServices = finalServices.map((s) => ({
      serviceId: s.serviceId || s._id || "",
      name: s.name || "Service",
      price: Number(s.price) || 0,
      paidAmount: Number(s.paidAmount) || (s.paymentStatus === "Paid" ? svcNet(s) : 0),
      discount: Number(s.discount) || 0,
      discountType: s.discountType === "%" ? "%" : "₹",
      transactionId: s.transactionId || "",
      description: s.description || "",
      category: s.category || s.serviceCategory || s.type || "",
      paymentMode: s.paymentMode || "",
      paymentStatus: s.paymentStatus && s.paymentStatus !== "Pending" ? s.paymentStatus : "Due",
      addedAt: s.addedAt || new Date(),
    }));

    // ===== NORMALIZE LAB ITEMS =====
    const normalizedLabItems = Array.isArray(reqLabItems)
      ? reqLabItems.map((item) => {
        const price = Number(item.price) || 0;
        const discount = Number(item.discount) || 0;
        const discountType = item.discountType === "%" ? "%" : "₹"; // 👈 NAYA
        const paidAmount = Number(item.paidAmount) || 0;

        // 👈 NAYA: % discount ko amount me convert karo
        const discountAmt = discountType === "%" ? (price * discount) / 100 : discount;
        const netAmount = Math.max(0, price - discountAmt);
        const dueAmount = Math.max(0, netAmount - paidAmount);

        return {
          serviceId: item.serviceId || item._id || "",
          name: item.name || "Lab Test",
          price: price,
          discount: discount,
          discountType: discountType, // 👈 NAYA FIELD
          paidAmount: paidAmount,
          dueAmount: dueAmount,
          transactionId: item.transactionId || "",
          description: item.description || "",
          category: "lab",
          paymentMode: item.paymentMode || "",
          paymentStatus: item.paymentStatus || "Due",
        };
      })
      : [];
    // ===== NORMALIZE MEDICINE ITEMS =====
    const normalizedMedicineItems = Array.isArray(reqMedicineItems)
      ? reqMedicineItems.map((item) => {
        const price = Number(item.price) || 0;
        const discount = Number(item.discount) || 0;
        const discountType = item.discountType === "%" ? "%" : "₹";
        const paidAmount = Number(item.paidAmount) || 0;
        const netAmount = itemNetAmount(price, discount, discountType);
        const dueAmount = Math.max(0, netAmount - paidAmount); // ✅ Calculate Due

        return {
          serviceId: item.serviceId || item._id || "",
          name: item.name || "Medicine",
          price: price,
          discount: discount,
          discountType: discountType,
          paidAmount: paidAmount,
          dueAmount: dueAmount, // ✅ Save Due
          transactionId: item.transactionId || "",
          description: item.description || "",
          category: "pharmacy",
          paymentMode: item.paymentMode || "",
          paymentStatus: item.paymentStatus || "Due",
        };
      })
      : [];
    // ===== ✅ PAYMENT HISTORY ATTACH =====
    attachPaymentHistory(normalizedServices, existing.serviceItems?.length ? existing.serviceItems : existing.services);
    attachPaymentHistory(normalizedLabItems, existing.labItems);
    attachPaymentHistory(normalizedMedicineItems, existing.medicineItems);

    // ===== COMPUTE FINANCIALS =====
    // Note: Total = Price - Discount
    const servicesTotal = normalizedServices.reduce((sum, s) => sum + svcNet(s), 0);
    // 👈 NAYA: discountType ke hisaab se total calculate karo
    const computedLabFromItems = normalizedLabItems.reduce((sum, x) => {
      const price = Number(x.price) || 0;
      const discountVal = Number(x.discount) || 0;
      const dType = x.discountType || "₹";
      const discountAmt = dType === "%" ? (price * discountVal) / 100 : discountVal;
      return sum + Math.max(0, price - discountAmt);
    }, 0);
    const computedMedFromItems = normalizedMedicineItems.reduce((sum, x) => sum + itemNetAmount(x.price, x.discount, x.discountType), 0);

    const medicineTotal = normalizedMedicineItems.length > 0
      ? computedMedFromItems
      : (reqMedicineTotal !== undefined && reqMedicineTotal !== null ? Number(reqMedicineTotal) : Number(existing.medicineTotal) || 0);

    const labTotal = normalizedLabItems.length > 0
      ? computedLabFromItems
      : (reqLabTotal !== undefined && reqLabTotal !== null ? Number(reqLabTotal) : Number(existing.labTotal) || 0);

    // ===== ✅ LAB PEHLI BAAR ADD + REFERRAL KHALI => CONSULT DOCTOR AUTO "REFERRED BY" =====
    // (edit form se explicit referral replace/remove ho to touch nahi karte)
    if (
      !isReplace &&
      normalizedLabItems.length > 0 &&
      !(Array.isArray(existing.labItems) && existing.labItems.length > 0) &&
      isNoReferral({ contactId: finalReferralContactId, customer: finalReferredByCustomer || finalReferralCustomerId, doctor: finalReferredByDoctor || finalReferredBy })
    ) {
      try {
        const auto = await resolveConsultDoctor({
          phone: existing.patientPhone,
          selfId: existing._id,
          ownDoctorName: existing.slotDetails?.doctorName,
          ownServices: normalizedServices,
        });
        if (auto) {
          finalReferredByDoctor = auto.doctorName;
          finalReferredBy = auto.doctorName;
          finalReferralDoctorId = auto.contactId;
          finalReferralContactId = auto.contactId;
        }
      } catch (e) {
        console.error("⚠️ Consult doctor auto-referral failed (ignored):", e.message);
      }
    }

    const commissionPercent = parseFloat(finalReferralCommission) || 0;
    const serverSubtotal = servicesTotal + medicineTotal + labTotal;
    const serverCommissionAmount = (serverSubtotal * commissionPercent) / 100;
    const serverDiscountAmount = Number(discount) || 0;
    const serverFinalPayable = Math.max(0, serverSubtotal - serverCommissionAmount - serverDiscountAmount);

    const subtotal = Number.isFinite(Number(clientSubtotal)) && Number(clientSubtotal) > 0 ? Number(clientSubtotal) : serverSubtotal;
    const commissionAmount = isRemove ? 0
      : (isReplace && !(finalReferralContactId || finalReferredByCustomer || finalReferredByDoctor)) ? 0
        : (Number.isFinite(Number(clientCommissionAmount)) ? Number(clientCommissionAmount) : serverCommissionAmount);
    const discountAmount = Number(discount) || 0;

    const finalPayableFromClient = Number(clientFinalPayable) || Number(clientFinalPayableAmount) || Number(clientGrandTotal) || Number(clientTotalAmount) || 0;
    const finalPayable = finalPayableFromClient > 0 ? finalPayableFromClient : serverFinalPayable;

    // ===== COMPUTE PAID AMOUNTS =====
    const clinicPaidSum = normalizedServices.reduce((sum, s) => sum + (Number(s.paidAmount) || 0), 0);
    const labPaidSum = normalizedLabItems.reduce((sum, s) => sum + (Number(s.paidAmount) || 0), 0);
    const pharmacyPaidSum = normalizedMedicineItems.reduce((sum, s) => sum + (Number(s.paidAmount) || 0), 0);

    const computedCategoryPayment = {
      clinic: { paidAmount: clinicPaidSum },
      lab: { paidAmount: labPaidSum },
      pharmacy: { paidAmount: pharmacyPaidSum },
    };

    const totalPaidAll = clinicPaidSum + labPaidSum + pharmacyPaidSum;
    let finalAmountPaid = Math.min(totalPaidAll, finalPayable);
    let finalBalanceAmount = Math.max(0, finalPayable - finalAmountPaid);
    let finalPaymentStatus = "Due";

    if (finalAmountPaid > 0 && finalBalanceAmount <= 0.5) {
      finalPaymentStatus = "Paid";
      finalAmountPaid = finalPayable;
      finalBalanceAmount = 0;
    } else if (finalAmountPaid > 0) {
      finalPaymentStatus = "Partial";
    }

    // ===== UPDATE DATA =====
    const updateData = {
      patientTitle: patientTitle || "Mr.", patientName: patientName || existing.patientName,
      patientAge: patientAge ?? existing.patientAge, patientDob: patientDob || "",
      patientGender: patientGender || existing.patientGender, patientPhone: patientPhone || existing.patientPhone,
      patientEmail: patientEmail || "", patientAddress: patientAddress || "",
      patientLandmark: patientLandmark ?? existing.patientLandmark ?? "",
      patientCity: patientCity || existing.patientCity || "", patientPincode: patientPincode || existing.patientPincode || "",
      purpose: purpose || "", symptoms: symptoms || "",
      paymentType: paymentType || "cash", paymentStatus: finalPaymentStatus,
      partialAmount: finalAmountPaid, amountPaid: finalAmountPaid, balanceAmount: finalBalanceAmount,
      referredBy: finalReferredBy, referralContactId: finalReferralContactId,
      referralCustomerId: finalReferralCustomerId, referralDoctorId: finalReferralDoctorId,
      referredByCustomer: finalReferredByCustomer, referredByDoctor: finalReferredByDoctor,
      referralCommission: finalReferralCommission, referralCommissionType: finalReferralCommissionType,
      services: normalizedServices, serviceItems: normalizedServices,
      labItems: normalizedLabItems, medicineItems: normalizedMedicineItems,
      servicesTotal, medicineTotal, labTotal, subtotal, commissionAmount,
      discount: discountAmount, discountType: discountType || "₹",
      finalPayable, finalPayableAmount: finalPayable, grandTotal: finalPayable,
      totalAmount: finalPayable, totalFee: finalPayable,
      status: status || existing.status,
      categoryPayment: computedCategoryPayment,
    };

    if (doctorId && mongoose.Types.ObjectId.isValid(doctorId)) updateData.doctorId = doctorId;
    if (slotId && mongoose.Types.ObjectId.isValid(slotId)) updateData.slotId = slotId;
    if (appointmentDate) updateData.appointmentDate = appointmentDate;

    // ===== ✅ DOCTOR / SLOT CHANGE: slotDetails (doctorId, doctorName, time, date) bhi update karo =====
    // Pehle sirf slotId badalta tha, slotDetails purana hi rehta tha => UI me doctor change nahi dikhta tha
    let oldSlotToFree = null;
    let newSlotDoc = null;
    if (slotId && mongoose.Types.ObjectId.isValid(slotId)) {
      try {
        newSlotDoc = await AppointmentSlot.findById(slotId);
      } catch (e) {
        console.error("⚠️ Slot lookup failed (ignored):", e.message);
      }
      if (newSlotDoc) {
        updateData["slotDetails.dayOfWeek"] = newSlotDoc.dayOfWeek || existing.slotDetails?.dayOfWeek || "";
        updateData["slotDetails.date"] = newSlotDoc.date || appointmentDate || existing.slotDetails?.date || "";
        updateData["slotDetails.startTime"] = newSlotDoc.startTime || "";
        updateData["slotDetails.endTime"] = newSlotDoc.endTime || "";
        updateData["slotDetails.startTime24"] = newSlotDoc.startTime24 || "";
        updateData["slotDetails.endTime24"] = newSlotDoc.endTime24 || "";
        updateData["slotDetails.doctorId"] = String(newSlotDoc.doctorId || doctorId || "");
        updateData["slotDetails.doctorName"] = newSlotDoc.doctorName || "";
        updateData["slotDetails.doctorSpecialization"] = newSlotDoc.doctorSpecialization || "";
        if (!appointmentDate && newSlotDoc.date) updateData.appointmentDate = newSlotDoc.date;
        if (existing.slotId && String(existing.slotId) !== String(newSlotDoc._id)) oldSlotToFree = existing.slotId;
      }
    }

    await Appointment.findByIdAndUpdate(bookingId, updateData, { new: true, runValidators: false });

    // ============================================================
    // FORCE OVERRIDE (Bypass middleware)
    // ============================================================
    const forceSet = { ...updateData };
    delete forceSet.patientTitle; delete forceSet.patientName; delete forceSet.patientAge;
    delete forceSet.patientDob; delete forceSet.patientGender; delete forceSet.patientPhone;
    delete forceSet.patientEmail; delete forceSet.patientAddress; delete forceSet.patientLandmark; delete forceSet.patientCity;
    delete forceSet.patientPincode; delete forceSet.purpose; delete forceSet.symptoms;

    await Appointment.updateOne({ _id: bookingId }, { $set: forceSet });

    // ===== ✅ Slot status sync: naya slot booked, purana slot (agar koi aur booking nahi) available =====
    try {
      if (newSlotDoc) {
        await AppointmentSlot.updateOne({ _id: newSlotDoc._id }, { $set: { status: "booked" } });
      }
      if (oldSlotToFree) {
        const stillUsed = await Appointment.exists({
          _id: { $ne: bookingId },
          slotId: oldSlotToFree,
          status: { $nin: ["cancelled", "Cancelled"] },
        });
        if (!stillUsed) await AppointmentSlot.updateOne({ _id: oldSlotToFree }, { $set: { status: "available" } });
      }
    } catch (e) {
      console.error("⚠️ Slot status sync failed (ignored):", e.message);
    }

    const populatedAppointment = await Appointment.findById(bookingId)
      .populate("referralContactId").populate("referralCustomerId")
      .populate("referralDoctorId").populate("slotId")
      .setOptions({ strictPopulate: false });

    return res.status(200).json({
      success: true,
      message: "✅ Appointment updated successfully!",
      appointment: populatedAppointment,
    });
  } catch (error) {
    console.error("❌ Error updating appointment:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
});



router.put("/updatecharges/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { medicineTotal, labTotal, labItems, medicineItems } = req.body;

    if (medicineTotal === undefined && labTotal === undefined && labItems === undefined && medicineItems === undefined) {
      return res.status(400).json({ success: false, message: "At least one of medicineTotal, labTotal, labItems, or medicineItems is required" });
    }

    const booking = await Appointment.findById(id);
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });

    // NORMALIZE LAB ITEMS
    // NORMALIZE LAB ITEMS
    let normalizedLabItems = null;
    let computedLabFromItems = 0;
    let labPaidSum = 0;
    if (Array.isArray(labItems)) {
      normalizedLabItems = labItems.map((item) => {
        const price = Number(item.price) || 0;
        const discount = Number(item.discount) || 0;
        const discountType = item.discountType === "%" ? "%" : "₹";
        const paidAmount = Number(item.paidAmount) || 0;
        const netAmount = itemNetAmount(price, discount, discountType);
        const dueAmount = Math.max(0, netAmount - paidAmount); // ✅ Calculate Due

        return {
          serviceId: item.serviceId || item._id || "",
          name: item.name || "Lab Test",
          price: price,
          discount: discount,
          discountType: discountType,
          paidAmount: paidAmount,
          dueAmount: dueAmount, // ✅ Save Due
          transactionId: item.transactionId || "",
          description: item.description || "",
          category: "lab",
          paymentMode: item.paymentMode || "",
          paymentStatus: item.paymentStatus || "Due",
        };
      });
      computedLabFromItems = normalizedLabItems.reduce((sum, x) => sum + itemNetAmount(x.price, x.discount, x.discountType), 0);
      labPaidSum = normalizedLabItems.reduce((sum, x) => sum + (Number(x.paidAmount) || 0), 0);
    }

    // NORMALIZE MEDICINE ITEMS
    let normalizedMedicineItems = null;
    let computedMedFromItems = 0;
    let pharmacyPaidSum = 0;
    if (Array.isArray(medicineItems)) {
      normalizedMedicineItems = medicineItems.map((item) => {
        const price = Number(item.price) || 0;
        const discount = Number(item.discount) || 0;
        const discountType = item.discountType === "%" ? "%" : "₹";
        const paidAmount = Number(item.paidAmount) || 0;
        const netAmount = itemNetAmount(price, discount, discountType);
        const dueAmount = Math.max(0, netAmount - paidAmount); // ✅ Calculate Due

        return {
          serviceId: item.serviceId || item._id || "",
          name: item.name || "Medicine",
          price: price,
          discount: discount,
          discountType: discountType,
          paidAmount: paidAmount,
          dueAmount: dueAmount, // ✅ Save Due
          transactionId: item.transactionId || "",
          description: item.description || "",
          category: "pharmacy",
          paymentMode: item.paymentMode || "",
          paymentStatus: item.paymentStatus || "Due",
        };
      });
      computedMedFromItems = normalizedMedicineItems.reduce((sum, x) => sum + itemNetAmount(x.price, x.discount, x.discountType), 0);
      pharmacyPaidSum = normalizedMedicineItems.reduce((sum, x) => sum + (Number(x.paidAmount) || 0), 0);
    }
    // FINAL TOTALS
    const finalMedicineTotal = normalizedMedicineItems !== null ? computedMedFromItems : (medicineTotal !== undefined ? Number(medicineTotal) || 0 : Number(booking.medicineTotal) || 0);
    const finalLabTotal = normalizedLabItems !== null ? computedLabFromItems : (labTotal !== undefined ? Number(labTotal) || 0 : Number(booking.labTotal) || 0);

    // CALCULATE FINANCIALS
    const servicesTotal = Array.isArray(booking.services)
      ? booking.services.reduce((sum, s) => sum + itemNetAmount(s.price, s.discount, s.discountType), 0)
      : 0;

    const subtotal = servicesTotal + finalLabTotal + finalMedicineTotal;
    const commissionPercent = parseFloat(booking.referralCommission) || 0;
    const commissionAmount = (subtotal * commissionPercent) / 100;
    const discountAmount = Number(booking.discount) || 0;
    const finalPayable = Math.max(0, subtotal - commissionAmount - discountAmount);

    // PAID AMOUNTS
    let clinicPaidSum = 0;
    if (Array.isArray(booking.services)) {
      clinicPaidSum = booking.services.reduce((sum, s) => sum + (Number(s.paidAmount) || (s.paymentStatus === "Paid" ? itemNetAmount(s.price, s.discount, s.discountType) : 0)), 0);
    }

    const finalLabPaid = normalizedLabItems !== null ? labPaidSum : (Number(booking.categoryPayment?.lab?.paidAmount) || 0);
    const finalPharmacyPaid = normalizedMedicineItems !== null ? pharmacyPaidSum : (Number(booking.categoryPayment?.pharmacy?.paidAmount) || 0);

    const computedCategoryPayment = {
      clinic: { paidAmount: clinicPaidSum },
      lab: { paidAmount: finalLabPaid },
      pharmacy: { paidAmount: finalPharmacyPaid },
    };

    const totalPaidAll = clinicPaidSum + finalLabPaid + finalPharmacyPaid;
    let finalAmountPaid = Math.min(totalPaidAll, finalPayable);
    let finalBalanceAmount = Math.max(0, finalPayable - finalAmountPaid);
    let finalPaymentStatus = "Due";

    if (finalAmountPaid > 0 && finalBalanceAmount <= 0.5) {
      finalPaymentStatus = "Paid";
      finalAmountPaid = finalPayable;
      finalBalanceAmount = 0;
    } else if (finalAmountPaid > 0) {
      finalPaymentStatus = "Partial";
    }

    const setData = {
      medicineTotal: finalMedicineTotal,
      labTotal: finalLabTotal,
      servicesTotal,
      subtotal,
      commissionAmount,
      discount: discountAmount,
      finalPayable,
      finalPayableAmount: finalPayable,
      grandTotal: finalPayable,
      totalAmount: finalPayable,
      totalFee: finalPayable,
      amountPaid: finalAmountPaid,
      balanceAmount: finalBalanceAmount,
      partialAmount: finalAmountPaid,
      paymentStatus: finalPaymentStatus,
      categoryPayment: computedCategoryPayment,
    };

    if (normalizedLabItems !== null) setData.labItems = normalizedLabItems;

    // ===== ✅ LAB PEHLI BAAR ADD + REFERRAL KHALI => CONSULT DOCTOR AUTO "REFERRED BY" =====
    if (
      normalizedLabItems !== null &&
      normalizedLabItems.length > 0 &&
      !(Array.isArray(booking.labItems) && booking.labItems.length > 0) &&
      isNoReferral({ contactId: booking.referralContactId, customer: booking.referredByCustomer || booking.referralCustomerId, doctor: booking.referredByDoctor || booking.referredBy })
    ) {
      try {
        const auto = await resolveConsultDoctor({
          phone: booking.patientPhone,
          selfId: booking._id,
          ownDoctorName: booking.slotDetails?.doctorName,
          ownServices: booking.services,
        });
        if (auto) {
          setData.referredByDoctor = auto.doctorName;
          setData.referredBy = auto.doctorName;
          setData.referralDoctorId = auto.contactId;
          setData.referralContactId = auto.contactId;
        }
      } catch (e) {
        console.error("⚠️ Consult doctor auto-referral failed (ignored):", e.message);
      }
    }
    if (normalizedMedicineItems !== null) setData.medicineItems = normalizedMedicineItems;

    await Appointment.updateOne({ _id: id }, { $set: setData });

    const updated = await Appointment.findById(id);

    return res.status(200).json({
      success: true,
      message: `Charges updated. New total: ₹${updated.grandTotal}`,
      data: updated,
    });
  } catch (error) {
    console.error("❌ Error updating charges:", error);
    return res.status(500).json({ success: false, message: error.message || "Failed to update charges" });
  }
});


router.put("/updatecharges/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { medicineTotal, labTotal, labItems, medicineItems } = req.body;

    if (medicineTotal === undefined && labTotal === undefined && labItems === undefined && medicineItems === undefined) {
      return res.status(400).json({ success: false, message: "At least one of medicineTotal, labTotal, labItems, or medicineItems is required" });
    }

    const booking = await Appointment.findById(id);
    if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });

    // NORMALIZE LAB ITEMS
    // NORMALIZE LAB ITEMS
    let normalizedLabItems = null;
    let computedLabFromItems = 0;
    let labPaidSum = 0;
    if (Array.isArray(labItems)) {
      normalizedLabItems = labItems.map((item) => {
        const price = Number(item.price) || 0;
        const discount = Number(item.discount) || 0;
        const paidAmount = Number(item.paidAmount) || 0;
        const netAmount = Math.max(0, price - discount);
        const dueAmount = Math.max(0, netAmount - paidAmount); // ✅ Calculate Due

        return {
          serviceId: item.serviceId || item._id || "",
          name: item.name || "Lab Test",
          price: price,
          discount: discount,
          paidAmount: paidAmount,
          dueAmount: dueAmount, // ✅ Save Due
          transactionId: item.transactionId || "",
          description: item.description || "",
          category: "lab",
          paymentMode: item.paymentMode || "",
          paymentStatus: item.paymentStatus || "Due",
        };
      });
      computedLabFromItems = normalizedLabItems.reduce((sum, x) => sum + Math.max(0, (x.price || 0) - (x.discount || 0)), 0);
      labPaidSum = normalizedLabItems.reduce((sum, x) => sum + (Number(x.paidAmount) || 0), 0);
    }

    // NORMALIZE MEDICINE ITEMS
    let normalizedMedicineItems = null;
    let computedMedFromItems = 0;
    let pharmacyPaidSum = 0;
    if (Array.isArray(medicineItems)) {
      normalizedMedicineItems = medicineItems.map((item) => {
        const price = Number(item.price) || 0;
        const discount = Number(item.discount) || 0;
        const paidAmount = Number(item.paidAmount) || 0;
        const netAmount = Math.max(0, price - discount);
        const dueAmount = Math.max(0, netAmount - paidAmount); // ✅ Calculate Due

        return {
          serviceId: item.serviceId || item._id || "",
          name: item.name || "Medicine",
          price: price,
          discount: discount,
          paidAmount: paidAmount,
          dueAmount: dueAmount, // ✅ Save Due
          transactionId: item.transactionId || "",
          description: item.description || "",
          category: "pharmacy",
          paymentMode: item.paymentMode || "",
          paymentStatus: item.paymentStatus || "Due",
        };
      });
      computedMedFromItems = normalizedMedicineItems.reduce((sum, x) => sum + Math.max(0, (x.price || 0) - (x.discount || 0)), 0);
      pharmacyPaidSum = normalizedMedicineItems.reduce((sum, x) => sum + (Number(x.paidAmount) || 0), 0);
    }
    // FINAL TOTALS
    const finalMedicineTotal = normalizedMedicineItems !== null ? computedMedFromItems : (medicineTotal !== undefined ? Number(medicineTotal) || 0 : Number(booking.medicineTotal) || 0);
    const finalLabTotal = normalizedLabItems !== null ? computedLabFromItems : (labTotal !== undefined ? Number(labTotal) || 0 : Number(booking.labTotal) || 0);

    // CALCULATE FINANCIALS
    const servicesTotal = Array.isArray(booking.services)
      ? booking.services.reduce((sum, s) => sum + Math.max(0, (Number(s.price) || 0) - (Number(s.discount) || 0)), 0)
      : 0;

    const subtotal = servicesTotal + finalLabTotal + finalMedicineTotal;
    const commissionPercent = parseFloat(booking.referralCommission) || 0;
    const commissionAmount = (subtotal * commissionPercent) / 100;
    const discountAmount = Number(booking.discount) || 0;
    const finalPayable = Math.max(0, subtotal - commissionAmount - discountAmount);

    // PAID AMOUNTS
    let clinicPaidSum = 0;
    if (Array.isArray(booking.services)) {
      clinicPaidSum = booking.services.reduce((sum, s) => sum + (Number(s.paidAmount) || (s.paymentStatus === "Paid" ? Number(s.price) || 0 : 0)), 0);
    }

    const finalLabPaid = normalizedLabItems !== null ? labPaidSum : (Number(booking.categoryPayment?.lab?.paidAmount) || 0);
    const finalPharmacyPaid = normalizedMedicineItems !== null ? pharmacyPaidSum : (Number(booking.categoryPayment?.pharmacy?.paidAmount) || 0);

    const computedCategoryPayment = {
      clinic: { paidAmount: clinicPaidSum },
      lab: { paidAmount: finalLabPaid },
      pharmacy: { paidAmount: finalPharmacyPaid },
    };

    const totalPaidAll = clinicPaidSum + finalLabPaid + finalPharmacyPaid;
    let finalAmountPaid = Math.min(totalPaidAll, finalPayable);
    let finalBalanceAmount = Math.max(0, finalPayable - finalAmountPaid);
    let finalPaymentStatus = "Due";

    if (finalAmountPaid > 0 && finalBalanceAmount <= 0.5) {
      finalPaymentStatus = "Paid";
      finalAmountPaid = finalPayable;
      finalBalanceAmount = 0;
    } else if (finalAmountPaid > 0) {
      finalPaymentStatus = "Partial";
    }

    const setData = {
      medicineTotal: finalMedicineTotal,
      labTotal: finalLabTotal,
      servicesTotal,
      subtotal,
      commissionAmount,
      discount: discountAmount,
      finalPayable,
      finalPayableAmount: finalPayable,
      grandTotal: finalPayable,
      totalAmount: finalPayable,
      totalFee: finalPayable,
      amountPaid: finalAmountPaid,
      balanceAmount: finalBalanceAmount,
      partialAmount: finalAmountPaid,
      paymentStatus: finalPaymentStatus,
      categoryPayment: computedCategoryPayment,
    };

    if (normalizedLabItems !== null) setData.labItems = normalizedLabItems;
    if (normalizedMedicineItems !== null) setData.medicineItems = normalizedMedicineItems;

    await Appointment.updateOne({ _id: id }, { $set: setData });

    const updated = await Appointment.findById(id);

    return res.status(200).json({
      success: true,
      message: `Charges updated. New total: ₹${updated.grandTotal}`,
      data: updated,
    });
  } catch (error) {
    console.error("❌ Error updating charges:", error);
    return res.status(500).json({ success: false, message: error.message || "Failed to update charges" });
  }
});

// ✅ NEW: Vitals update API (with Glucose support)
router.put("/vitals/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const {
      vitalsTemp,
      vitalsBp,
      vitalsPr,
      vitalsWeight,
      vitalsGlucose,   // 👈 NEW
    } = req.body;

    if (
      vitalsTemp === undefined &&
      vitalsBp === undefined &&
      vitalsPr === undefined &&
      vitalsWeight === undefined &&
      vitalsGlucose === undefined   // 👈 NEW
    ) {
      return res.status(400).json({
        success: false,
        message: "At least one vital field is required",
      });
    }

    const booking = await Appointment.findById(id);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found",
      });
    }

    if (vitalsTemp !== undefined && vitalsTemp !== null) booking.vitalsTemp = String(vitalsTemp).trim();
    if (vitalsBp !== undefined && vitalsBp !== null) booking.vitalsBp = String(vitalsBp).trim();
    if (vitalsPr !== undefined && vitalsPr !== null) booking.vitalsPr = String(vitalsPr).trim();
    if (vitalsWeight !== undefined && vitalsWeight !== null) booking.vitalsWeight = String(vitalsWeight).trim();
    if (vitalsGlucose !== undefined && vitalsGlucose !== null) booking.vitalsGlucose = String(vitalsGlucose).trim();   // 👈 NEW

    await booking.save();

    return res.status(200).json({
      success: true,
      message: "Vitals updated successfully",
      data: {
        _id: booking._id,
        vitalsTemp: booking.vitalsTemp,
        vitalsBp: booking.vitalsBp,
        vitalsPr: booking.vitalsPr,
        vitalsWeight: booking.vitalsWeight,
        vitalsGlucose: booking.vitalsGlucose,   // 👈 NEW
        patientName: booking.patientName,
      },
    });
  } catch (error) {
    console.error("❌ Error updating vitals:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to update vitals",
    });
  }
});

// ✅ Toggle Active Status
router.put("/toggle-active/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be a boolean value",
      });
    }

    const booking = await Appointment.findByIdAndUpdate(
      id,
      { isActive },
      { new: true }
    );

    if (!booking) {
      return res.status(404).json({ success: false, message: "Booking not found" });
    }

    return res.status(200).json({
      success: true,
      message: `Booking marked as ${isActive ? "Active" : "Inactive"}`,
      data: { _id: booking._id, isActive: booking.isActive },
    });
  } catch (error) {
    console.error("Error toggling active status:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
});



router.put("/review/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { isReviewed, reviewDate, reviews, reviewServicesTotal } = req.body;

    // Find the booking
    const booking = await Appointment.findById(id);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found",
      });
    }

    // Update fields — no validation, direct save
    booking.isReviewed = isReviewed;
    booking.reviewDate = isReviewed
      ? reviewDate
        ? new Date(reviewDate)
        : new Date()
      : null;

    // Save reviews array
    if (isReviewed === true) {
      booking.reviews = Array.isArray(reviews)
        ? reviews.map((r) => ({
          serviceId: r?.serviceId || "",
          name: r?.name || "",
          price: Number(r?.price) || 0,
          category: r?.category || "",
          description: r?.description || "",
          addedAt: r?.addedAt ? new Date(r.addedAt) : new Date(),
        }))
        : [];

      booking.reviewServicesTotal =
        reviewServicesTotal !== undefined
          ? Number(reviewServicesTotal) || 0
          : booking.reviews.reduce((sum, r) => sum + (Number(r.price) || 0), 0);
    } else {
      booking.reviews = [];
      booking.reviewServicesTotal = 0;
    }

    booking.updatedAt = new Date();

    await booking.save();

    return res.status(200).json({
      success: true,
      message: isReviewed
        ? "Booking marked as reviewed successfully"
        : "Review status cleared successfully",
      data: {
        _id: booking._id,
        isReviewed: booking.isReviewed,
        reviewDate: booking.reviewDate,
        reviews: booking.reviews,
        reviewServicesTotal: booking.reviewServicesTotal,
        patientName: booking.patientName,
      },
    });
  } catch (error) {
    console.error("❌ Error updating review:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update review",
      error: error.message,
    });
  }
});




router.put("/reschedule/:appointmentId", async (req, res) => {
  try {
    const { appointmentId } = req.params;

    const {
      appointmentDate,
      date,
      startTime,
      endTime,
      startTime24,
      endTime24,
      slotId,
      _id: newSlotObjectId,
      dayOfWeek,
      shift,
      doctorId,
      patientEmail,
    } = req.body;

    console.log("🔄 Reschedule request received");
    console.log("📋 Appointment ID:", appointmentId);
    console.log("📅 New details:", {
      appointmentDate,
      startTime,
      endTime,
      slotId,
      dayOfWeek,
    });

    // ===== 1. VALIDATE APPOINTMENT ID =====
    if (!appointmentId || !mongoose.Types.ObjectId.isValid(appointmentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment ID.",
      });
    }

    // ===== 2. FIND EXISTING APPOINTMENT =====
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found.",
      });
    }

    // ===== 3. CHECK STATUS — only cancelled cannot be rescheduled =====
    const currentStatus = (appointment.status || "").toLowerCase();
    if (currentStatus === "cancelled") {
      return res.status(400).json({
        success: false,
        message: "Cancelled appointments cannot be rescheduled.",
      });
    }

    // ❌ REMOVED: past datetime check
    // ❌ REMOVED: completed status check
    // ❌ REMOVED: new date past check

    // ===== 4. VERIFY PATIENT (optional, if email sent) =====
    if (
      patientEmail &&
      appointment.patientEmail &&
      appointment.patientEmail.toLowerCase() !== patientEmail.toLowerCase()
    ) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to reschedule this appointment.",
      });
    }

    // ===== 5. VALIDATE NEW DATE/TIME =====
    const finalDate =
      appointmentDate || date || new Date().toISOString().split("T")[0];

    if (!startTime || !endTime) {
      return res.status(400).json({
        success: false,
        message: "New start time and end time are required.",
      });
    }

    // ===== 6. FIND NEW SLOT =====
    let newSlot = null;

    if (newSlotObjectId && mongoose.Types.ObjectId.isValid(newSlotObjectId)) {
      newSlot = await AppointmentSlot.findById(newSlotObjectId);
    }

    if (!newSlot && slotId) {
      if (mongoose.Types.ObjectId.isValid(slotId)) {
        newSlot = await AppointmentSlot.findById(slotId);
      } else {
        newSlot = await AppointmentSlot.findOne({ slotId: slotId });
      }
    }

    const doctorIdToUse =
      doctorId || appointment.slotDetails?.doctorId || appointment.doctorId;

    if (!newSlot && doctorIdToUse && dayOfWeek && startTime) {
      newSlot = await AppointmentSlot.findOne({
        doctorId: doctorIdToUse,
        dayOfWeek: new RegExp(`^${dayOfWeek}$`, "i"),
        startTime: startTime,
      });
    }

    if (!newSlot && doctorIdToUse && finalDate && startTime) {
      newSlot = await AppointmentSlot.findOne({
        doctorId: doctorIdToUse,
        date: finalDate,
        startTime: startTime,
      });
    }

    if (!newSlot && doctorIdToUse && startTime) {
      newSlot = await AppointmentSlot.findOne({
        doctorId: doctorIdToUse,
        startTime: startTime,
      });
    }

    if (!newSlot) {
      return res.status(404).json({
        success: false,
        message: "New slot not found. Please select a valid available slot.",
      });
    }

    // ===== 7. CHECK IF NEW SLOT IS SAME AS OLD =====
    if (newSlot._id.toString() === String(appointment.slotId || "")) {
      return res.status(400).json({
        success: false,
        message:
          "You selected the same slot. Please choose a different slot to reschedule.",
      });
    }

    // ===== 8. CHECK IF NEW SLOT IS BOOKED/BREAK =====
    if (newSlot.status === "booked") {
      return res.status(400).json({
        success: false,
        message: "This slot is already booked. Please choose another slot.",
      });
    }

    if (newSlot.status === "break") {
      return res.status(400).json({
        success: false,
        message: "This is a break slot and cannot be booked.",
      });
    }

    // ❌ REMOVED: new slot datetime past check

    // ===== 9. FREE THE OLD SLOT =====
    const oldSlotId = appointment.slotId;
    if (oldSlotId && mongoose.Types.ObjectId.isValid(oldSlotId)) {
      const oldSlot = await AppointmentSlot.findById(oldSlotId);
      if (oldSlot) {
        oldSlot.status = "available";
        oldSlot.patientName = "";
        oldSlot.patientId = undefined;
        oldSlot.paymentStatus = "Pending";
        oldSlot.bookedAt = undefined;
        oldSlot.appointmentId = undefined;
        await oldSlot.save();
        console.log("✅ Old slot freed:", oldSlot._id);
      }
    }

    // ===== 10. BOOK THE NEW SLOT =====
    newSlot.status = "booked";
    newSlot.date = finalDate;
    newSlot.patientName = appointment.patientName || "";
    newSlot.patientId = appointment.patientId;
    newSlot.paymentStatus = appointment.paymentStatus || "Pending";
    newSlot.bookedAt = new Date();
    newSlot.appointmentId = appointment._id;
    await newSlot.save();
    console.log("✅ New slot booked:", newSlot._id);

    // ===== 11. UPDATE APPOINTMENT =====
    const previousDate = appointment.appointmentDate;
    const previousStartTime = appointment.slotDetails?.startTime;
    const previousEndTime = appointment.slotDetails?.endTime;
    const previousSlotId = appointment.slotId;

    appointment.appointmentDate = finalDate;
    appointment.slotId = newSlot._id;
    appointment.startTime = newSlot.startTime || startTime;
    appointment.endTime = newSlot.endTime || endTime;

    if (!appointment.slotDetails) appointment.slotDetails = {};
    appointment.slotDetails.dayOfWeek =
      newSlot.dayOfWeek || dayOfWeek || appointment.slotDetails.dayOfWeek;
    appointment.slotDetails.date = finalDate;
    appointment.slotDetails.startTime = newSlot.startTime || startTime;
    appointment.slotDetails.endTime = newSlot.endTime || endTime;
    appointment.slotDetails.startTime24 =
      newSlot.startTime24 || startTime24 || appointment.slotDetails.startTime24;
    appointment.slotDetails.endTime24 =
      newSlot.endTime24 || endTime24 || appointment.slotDetails.endTime24;
    appointment.slotDetails.doctorId =
      newSlot.doctorId || doctorIdToUse || appointment.slotDetails.doctorId;
    appointment.slotDetails.doctorName =
      newSlot.doctorName || appointment.slotDetails.doctorName;
    appointment.slotDetails.doctorSpecialization =
      newSlot.doctorSpecialization ||
      appointment.slotDetails.doctorSpecialization;

    // Track reschedule history
    if (!appointment.rescheduleHistory) appointment.rescheduleHistory = [];
    appointment.rescheduleHistory.push({
      previousDate,
      previousStartTime,
      previousEndTime,
      previousSlotId,
      newDate: finalDate,
      newStartTime: newSlot.startTime || startTime,
      newEndTime: newSlot.endTime || endTime,
      newSlotId: newSlot._id,
      rescheduledAt: new Date(),
      rescheduledBy: patientEmail || "patient",
    });

    appointment.rescheduledAt = new Date();
    appointment.rescheduleCount = (appointment.rescheduleCount || 0) + 1;

    // ✅ Auto-fix status if it was completed/old — bring back to confirmed
    if (currentStatus !== "confirmed") {
      appointment.status = "confirmed";
    }

    await appointment.save();

    // ===== 12. FETCH FRESH DOCUMENT =====
    const updatedAppointment = await Appointment.findById(appointment._id)
      .populate("referralContactId")
      .populate("referralCustomerId")
      .populate("referralDoctorId");

    console.log("🎯 Reschedule completed:", {
      appointmentId: updatedAppointment._id,
      newDate: updatedAppointment.appointmentDate,
      newStartTime: updatedAppointment.slotDetails?.startTime,
      newEndTime: updatedAppointment.slotDetails?.endTime,
      rescheduleCount: updatedAppointment.rescheduleCount,
    });

    return res.status(200).json({
      success: true,
      message: `✅ Appointment rescheduled successfully to ${finalDate} at ${newSlot.startTime} – ${newSlot.endTime}`,
      appointment: updatedAppointment,
      oldSlot: oldSlotId,
      newSlot: newSlot,
    });
  } catch (error) {
    console.error("❌ Error rescheduling appointment:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});




// =============================================
// RESET BOOKED SLOTS FOR A PARTICULAR DATE
// =============================================
router.patch("/reset-booked-slots", async (req, res) => {
  try {
    const { date } = req.body;

    // Validate date
    if (!date) {
      return res.status(400).json({
        success: false,
        message: "Date is required in request body."
      });
    }

    const result = await AppointmentSlot.updateMany(
      {
        date: date,
        status: "booked"
      },
      {
        $set: {
          status: "available"
        }
      }
    );

    return res.status(200).json({
      success: true,
      message: `All booked slots for ${date} have been changed to available.`,
      date: date,
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount
    });

  } catch (error) {
    console.error("Error resetting booked slots:", error);

    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
});




router.post("/save-invoice", async (req, res) => {
  try {
    const { bookingId, html } = req.body;

    if (!bookingId) {
      return res.status(400).json({
        success: false,
        message: "bookingId is required",
      });
    }

    if (!html) {
      return res.status(400).json({
        success: false,
        message: "html is required",
      });
    }

    const booking = await Appointment.findById(bookingId);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found",
      });
    }

    // ✅ Agar invoice already exist karti hai toh skip karo
    if (booking.invoiceUrl && booking.invoiceUrl.trim() !== "") {
      console.log(`ℹ️ Invoice already exists for booking ${bookingId}: ${booking.invoiceUrl}`);
      return res.status(200).json({
        success: true,
        message: "Invoice already exists — skipping regeneration",
        invoiceUrl: booking.invoiceUrl,
        alreadyExists: true,
      });
    }

    // Ensure uploads directory exists
    const uploadsDir = path.join(__dirname, "..", "uploads");
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const fileName = `invoice-${bookingId}.pdf`;
    const filePath = path.join(uploadsDir, fileName);

    console.log(`🖨️ Generating PDF for booking ${bookingId}...`);

    // ===== Convert HTML to PDF using puppeteer =====
    const browser = await puppeteer.launch({
      headless: "new",
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });

    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });

    // 🔧 Paper size A4 (210mm x 297mm). HTML ka @page { size: A4 } bhi yehi hai
    await page.pdf({
      path: filePath,
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });

    await browser.close();

    console.log(`✅ PDF generated: ${filePath}`);

    // Save URL to DB
    const invoiceUrl = `/uploads/${fileName}`;
    booking.invoiceUrl = invoiceUrl;
    booking.invoiceGeneratedAt = new Date();
    await booking.save();

    console.log(`✅ Invoice URL saved to DB: ${invoiceUrl}`);

    return res.status(200).json({
      success: true,
      message: "Invoice saved successfully",
      invoiceUrl,
      alreadyExists: false,
    });
  } catch (error) {
    console.error("❌ Error saving invoice:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});



// ===== SEND INVOICE ON WHATSAPP =====
router.post("/send-invoice", async (req, res) => {
  console.log("\n========== 📤 SEND INVOICE REQUEST START ==========");
  console.log("📥 Request Body:", JSON.stringify(req.body, null, 2));

  try {
    const { bookingId } = req.body;

    if (!bookingId) {
      console.log("❌ ERROR: Booking ID missing");
      return res.status(400).json({ success: false, message: "Booking ID is required" });
    }

    // ===== Fetch Booking =====
    console.log("🔍 Fetching booking from DB with ID:", bookingId);
    const booking = await Appointment.findById(bookingId);

    if (!booking) {
      console.log("❌ ERROR: Booking not found in DB");
      return res.status(404).json({ success: false, message: "Booking not found in database" });
    }

    console.log("✅ Booking found:");
    console.log("   - Patient Name:", booking.patientName);
    console.log("   - Patient Title:", booking.patientTitle);
    console.log("   - Patient Phone:", booking.patientPhone);
    console.log("   - Invoice URL:", booking.invoiceUrl);
    console.log("   - Invoice Generated At:", booking.invoiceGeneratedAt);

    // ===== Invoice URL Check =====
    if (!booking.invoiceUrl || booking.invoiceUrl.trim() === "") {
      console.log("❌ ERROR: Invoice URL is empty");
      return res.status(400).json({
        success: false,
        message: "Invoice not generated yet. Please generate invoice first.",
      });
    }

    // ===== Patient Phone Check =====
    const patientPhone = booking.patientPhone;
    if (!patientPhone) {
      console.log("❌ ERROR: Patient phone missing");
      return res.status(400).json({ success: false, message: "Patient phone number not found" });
    }

    console.log("📞 RAW Patient Phone:", JSON.stringify(patientPhone));
    console.log("📞 Phone Type:", typeof patientPhone);
    console.log("📞 Phone Length:", patientPhone.length);

    // ===== Phone Format =====
    let formattedPhone = patientPhone;
    if (!patientPhone.startsWith("+")) {
      if (patientPhone.length === 10) {
        formattedPhone = `+91${patientPhone}`;
      } else {
        formattedPhone = `+${patientPhone}`;
      }
    }
    const phoneWithoutPlus = formattedPhone.replace("+", "");

    console.log("📞 Formatted Phone:", JSON.stringify(formattedPhone));
    console.log("📞 Phone Without Plus:", JSON.stringify(phoneWithoutPlus));

    // ===== MSG91 Config =====
    const msg91AuthKey = "565249AxLd3LEpU17G6aae8ee2P1";
    const integratedNumber = "919010480303";
    const namespace = "dad418a7_c0d7_42c8_8f6e_1d6abee724f2";
    const templateName = "invoice_link";

    console.log("\n🔧 MSG91 CONFIG:");
    console.log("   - Authkey:", msg91AuthKey);
    console.log("   - Integrated Number:", JSON.stringify(integratedNumber));
    console.log("   - Namespace:", JSON.stringify(namespace));
    console.log("   - Template Name:", JSON.stringify(templateName));

    // ===== Patient Name =====
    const patientName =
      `${booking.patientTitle || ""} ${booking.patientName || ""}`.trim() || "Patient";

    console.log("👤 Patient Name:", JSON.stringify(patientName));

    // ===== Full Invoice URL =====
    const BASE_URL = "https://api.timelyhealth.in";
    const invoiceFullUrl = booking.invoiceUrl.startsWith("http")
      ? booking.invoiceUrl
      : `${BASE_URL}${booking.invoiceUrl}`;

    console.log("📄 Invoice Full URL:", JSON.stringify(invoiceFullUrl));

    // ===== MSG91 Payload =====
    const msg91Payload = {
      integrated_number: integratedNumber,
      content_type: "template",
      payload: {
        messaging_product: "whatsapp",
        type: "template",
        template: {
          name: templateName,
          language: {
            code: "en",
            policy: "deterministic",
          },
          namespace: namespace,
          to_and_components: [
            {
              to: [phoneWithoutPlus],
              components: {
                body_1: { type: "text", value: patientName },
                body_2: { type: "text", value: invoiceFullUrl },
              },
            },
          ],
        },
      },
    };

    console.log("\n========== 📤 FINAL MSG91 PAYLOAD ==========");
    console.log(JSON.stringify(msg91Payload, null, 2));
    console.log("=============================================\n");

    // ===== Call MSG91 API =====
    console.log("🚀 Calling MSG91 API...");
    const response = await axios.post(
      "https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/",
      msg91Payload,
      {
        headers: {
          "Content-Type": "application/json",
          authkey: msg91AuthKey,
        },
      }
    );

    console.log("✅ MSG91 API Response:");
    console.log(JSON.stringify(response.data, null, 2));

    // ===== Save sent status =====
    booking.invoiceSentAt = new Date();
    booking.invoiceSentTo = phoneWithoutPlus;
    await booking.save();

    console.log("💾 Booking updated with invoiceSentAt:", booking.invoiceSentAt);
    console.log("========== ✅ SEND INVOICE SUCCESS ==========\n");

    return res.status(200).json({
      success: true,
      message: "Invoice sent successfully on WhatsApp!",
      phone: phoneWithoutPlus,
      invoiceUrl: invoiceFullUrl,
      msg91Response: response.data,
    });
  } catch (error) {
    console.log("\n========== ❌ SEND INVOICE ERROR ==========");
    console.log("❌ Error Message:", error.message);
    console.log("❌ Error Response Data:", JSON.stringify(error.response?.data, null, 2));
    console.log("❌ Error Status:", error.response?.status);
    console.log("❌ Error Headers:", JSON.stringify(error.response?.headers, null, 2));
    console.log("===========================================\n");

    return res.status(500).json({
      success: false,
      message: error.response?.data?.message || error.message || "Failed to send invoice",
      error: error.response?.data || null,
    });
  }
});

router.post(
  "/upload-prescription/:id",
  uploadPrescription.single("prescription"),
  async (req, res) => {
    try {
      // ✅ AppointmentSlot ki jagah Appointment
      const booking = await Appointment.findById(req.params.id);

      if (!booking) return res.status(404).json({ success: false, message: "Booking not found" });
      if (!req.file) return res.status(400).json({ success: false, message: "No file uploaded" });

      const fileUrl = `/uploads/prescriptions/${req.file.filename}`;
      booking.prescriptionUrl = fileUrl;
      booking.prescriptionRemarks = req.body.prescriptionRemarks || "";
      booking.prescriptionUploadedAt = new Date();
      await booking.save();

      res.json({ success: true, data: booking, url: fileUrl });
    } catch (err) {
      console.error("Upload prescription error:", err);
      res.status(500).json({ success: false, message: err.message });
    }
  }
);



router.put("/booking-status/:bookingId", async (req, res) => {
  try {
    const { bookingId } = req.params;
    const status = String(req.body?.status || "").trim().toLowerCase();

    const ALLOWED = ["walkin", "waiting", "show", "noshow", "postponed", "rescheduled", "cancelled"];
    if (!ALLOWED.includes(status)) {
      return res.status(400).json({ success: false, message: `Invalid status. Allowed: ${ALLOWED.join(", ")}` });
    }

    const appt = await Appointment.findById(bookingId);
    if (!appt) {
      return res.status(404).json({ success: false, message: "Booking not found" });
    }

    const $set = { status, updatedAt: new Date() };

    // cancelled flag status ke saath sync rahe
    if (status === "cancelled") $set.cancelled = true;
    else if (appt.cancelled) $set.cancelled = false;

    // Walkin / Show => OP me aa jaye
    if (status === "walkin" || status === "show") {
      $set.isOP = true;

      // bookingType pehle se N-Walkin / R-Walkin hai to wahi rehne do, warna patient (phone) ke hisaab se
      if (appt.bookingType !== "N-Walkin" && appt.bookingType !== "R-Walkin") {
        let cameBefore = null;
        const phone = String(appt.patientPhone || "").trim();
        if (phone) {
          cameBefore = await Appointment.findOne({
            patientPhone: phone,
            _id: { $ne: appt._id },
            createdAt: { $lt: appt.createdAt || new Date() },
          }).select("_id").lean();
        }
        $set.bookingType = cameBefore ? "R-Walkin" : "N-Walkin";
      }
    }

    const updated = await Appointment.findByIdAndUpdate(
      bookingId,
      { $set },
      { new: true, runValidators: true }
    );

    return res.json({
      success: true,
      message: "Booking status updated",
      data: {
        _id: updated._id,
        status: updated.status,
        isOP: updated.isOP,
        bookingType: updated.bookingType,
        cancelled: updated.cancelled,
      },
    });
  } catch (err) {
    console.error("❌ booking-status error:", err);
    return res.status(500).json({ success: false, message: err.message || "Failed to update status" });
  }
});


module.exports = router;