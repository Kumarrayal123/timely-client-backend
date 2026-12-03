const express = require("express");
const router = express.Router();
const TimelyUser = require("../models/TimelyUser");
const Appointment = require("../models/Appointment");

const extractLast10 = (raw) => {
  const digits = (raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
};

const buildPhoneRegex = (raw) => {
  const clean = (raw || "").trim();
  const last10 = extractLast10(clean);
  if (last10) {
    const pattern = last10.split("").join("[\\s\\-()]*") + "\\s*$";
    return new RegExp(pattern);
  }
  if (!clean) return null;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(escaped, "i");
};

const findBookingsByMobile = async (mobile) => {
  const regex = buildPhoneRegex(mobile);
  if (!regex) return [];
  return Appointment.find({ patientPhone: regex })
    .sort({ createdAt: -1 })
    .limit(50);
};

// POST /api/timely-users/register (and POST /api/timely-users) — Create or update Timely User account
const registerTimelyUser = async (req, res) => {
  try {
    const { fullName, mobile, address } = req.body;

    if (!fullName || !fullName.trim()) {
      return res.status(400).json({ success: false, message: "Full Name is required" });
    }
    if (!mobile || !mobile.trim()) {
      return res.status(400).json({ success: false, message: "Mobile number is required" });
    }
    if (!address || !address.trim()) {
      return res.status(400).json({ success: false, message: "Address is required" });
    }

    const cleanMobile = mobile.trim();
    const cleanName = fullName.trim();
    const cleanAddress = address.trim();
    const phoneRegex = buildPhoneRegex(cleanMobile);

    let user = await TimelyUser.findOne(
      phoneRegex
        ? { $or: [{ mobile: cleanMobile }, { mobile: phoneRegex }] }
        : { mobile: cleanMobile }
    );

    if (user) {
      user.fullName = cleanName;
      user.address = cleanAddress;
      user.mobile = cleanMobile;
      await user.save();

      const bookings = await findBookingsByMobile(user.mobile);

      return res.status(200).json({
        success: true,
        message: "Timely User account updated",
        user,
        bookings,
      });
    }

    user = await TimelyUser.create({
      fullName: cleanName,
      mobile: cleanMobile,
      address: cleanAddress,
      role: "timely_user",
    });

    const bookings = await findBookingsByMobile(user.mobile);

    return res.status(201).json({
      success: true,
      message: "Timely User account created successfully",
      user,
      bookings,
    });
  } catch (error) {
    console.error("Error registering Timely User:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create Timely User account",
      error: error.message,
    });
  }
};

router.post("/register", registerTimelyUser);
router.post("/", registerTimelyUser);

// POST /api/timely-users/login — Login existing Timely User using only Mobile number
router.post("/login", async (req, res) => {
  try {
    const { mobile } = req.body;
    const cleanMobile = (mobile || "").trim();

    if (!cleanMobile) {
      return res.status(400).json({ success: false, message: "Mobile number is required" });
    }

    const phoneRegex = buildPhoneRegex(cleanMobile);

    const user = await TimelyUser.findOne(
      phoneRegex
        ? { $or: [{ mobile: cleanMobile }, { mobile: phoneRegex }] }
        : { mobile: cleanMobile }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No Timely User found with this mobile number. Please create an account.",
      });
    }

    const bookings = await findBookingsByMobile(user.mobile);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      user,
      bookings,
    });
  } catch (error) {
    console.error("Error logging in Timely User:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to login",
      error: error.message,
    });
  }
});

// GET /api/timely-users/bookings/:mobile — Fetch appointments for a Timely User by mobile
router.get("/bookings/:mobile", async (req, res) => {
  try {
    const cleanMobile = (req.params.mobile || "").trim();
    if (!cleanMobile) {
      return res.status(400).json({ success: false, message: "Mobile number is required" });
    }

    const bookings = await findBookingsByMobile(cleanMobile);

    return res.status(200).json({ success: true, bookings });
  } catch (error) {
    console.error("Error fetching Timely User bookings:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch bookings",
      error: error.message,
    });
  }
});

// PUT /api/timely-users/update/:id — Update Timely User personal info
router.put("/update/:id", async (req, res) => {
  try {
    const { fullName, mobile, address } = req.body;
    const user = await TimelyUser.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: "Timely User not found" });
    }
    if (fullName && fullName.trim()) user.fullName = fullName.trim();
    if (mobile && mobile.trim()) user.mobile = mobile.trim();
    if (address && address.trim()) user.address = address.trim();
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user,
    });
  } catch (error) {
    console.error("Error updating Timely User:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update profile",
      error: error.message,
    });
  }
});

// POST /api/timely-users/book — Save a booking to local Appointment model for Timely User
router.post("/book", async (req, res) => {
  try {
    const mongoose = require("mongoose");
    const {
      patientName,
      patientPhone,
      doctorName,
      doctorSpecialization,
      appointmentDate,
      appointmentTime,
      endTime,
      slotId,
      doctorId,
      reason,
      notes,
      consultationFee,
    } = req.body;

    if (!patientPhone || !patientPhone.trim()) {
      return res.status(400).json({ success: false, message: "patientPhone is required" });
    }

    const validSlotId =
      slotId && mongoose.Types.ObjectId.isValid(slotId) ? slotId : undefined;

    const normalizedPhone = extractLast10(patientPhone) || patientPhone.trim();

    const appointmentData = {
      patientName: (patientName || "").trim(),
      patientPhone: normalizedPhone,
      appointmentDate: appointmentDate || "",
      appointmentTime: appointmentTime || "",
      slotDetails: {
        date: appointmentDate || "",
        startTime: appointmentTime || "",
        endTime: endTime || "",
        doctorId: doctorId || "",
        doctorName: doctorName || "",
        doctorSpecialization: doctorSpecialization || "",
      },
      purpose: reason || "",
      notes: notes || "",
      bookingType: "Online",
      isOnline: true,
      status: "pending",
    };

    if (consultationFee !== undefined && consultationFee !== null && consultationFee !== "") {
      const feeNum = Number(consultationFee);
      if (!Number.isNaN(feeNum)) {
        appointmentData.consultationFee = feeNum;
      }
    }

    if (validSlotId) {
      appointmentData.slotId = validSlotId;
    }

    const appointment = await Appointment.create(appointmentData);

    return res.status(201).json({
      success: true,
      message: "Booking saved to Timely Health records",
      appointment,
    });
  } catch (error) {
    console.error("Error saving Timely User booking:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to save booking",
      error: error.message,
    });
  }
});

// GET /api/timely-users — List Timely Users
router.get("/", async (req, res) => {
  try {
    const users = await TimelyUser.find().sort({ createdAt: -1 });
    return res.status(200).json({ success: true, users });
  } catch (error) {
    console.error("Error fetching Timely Users:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch Timely Users",
      error: error.message,
    });
  }
});

module.exports = router;
