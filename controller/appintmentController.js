
// const Appointment = require("../models/Appointment");
// const Slot = require("../models/Slot")


// // Book Appointment
// const bookAppointment = async (req, res) => {
//   try {
//     const {
//       patientName,
//       patientAge,
//       patientGender,
//       patientPhone,
//       patientEmail,
//       patientAddress,
//       symptoms,
//       slotId,
//       appointmentDate,
//       appointmentTime
//     } = req.body;

//     // Check if slot is available
//     if (slotId) {
//       const slotDoc = await Slot.findOne({ "slots._id": slotId });
//       if (!slotDoc) {
//         return res.status(404).json({
//           success: false,
//           message: "Slot not found"
//         });
//       }

//       // Find the specific slot
//       const slot = slotDoc.slots.id(slotId);
//       if (!slot) {
//         return res.status(404).json({
//           success: false,
//           message: "Slot not found"
//         });
//       }

//       // Check if slot is already booked
//       const timeSlot = slot.time_slots.find(t => t.time === appointmentTime);
//       if (timeSlot && timeSlot.isBooked) {
//         return res.status(400).json({
//           success: false,
//           message: "This time slot is already booked"
//         });
//       }

//       // Mark the specific time slot as booked
//       if (timeSlot) {
//         timeSlot.isBooked = true;
//         await slotDoc.save();
//       }
//     }

//     // Create appointment
//     const appointment = new Appointment({
//       patientName,
//       patientAge,
//       patientGender,
//       patientPhone,
//       patientEmail,
//       patientAddress,
//       symptoms,
//       slotId: slotId || null,
//       appointmentDate,
//       appointmentTime,
//       status: "confirmed"
//     });

//     await appointment.save();

//     res.status(201).json({
//       success: true,
//       message: "Appointment booked successfully",
//       data: appointment
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };

// // Get All Appointments
// const getAllAppointments = async (req, res) => {
//   try {
//     const appointments = await Appointment.find().sort({ createdAt: -1 });
    
//     res.status(200).json({
//       success: true,
//       data: appointments
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };

// // Get Appointment by ID
// const getAppointmentById = async (req, res) => {
//   try {
//     const { id } = req.params;
    
//     const appointment = await Appointment.findById(id);
//     if (!appointment) {
//       return res.status(404).json({
//         success: false,
//         message: "Appointment not found"
//       });
//     }

//     res.status(200).json({
//       success: true,
//       data: appointment
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };




// // Update Appointment Status
// const updateAppointmentStatus = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const { status } = req.body;

//     const validStatuses = ["pending", "confirmed", "completed", "cancelled"];
//     if (!validStatuses.includes(status)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid status"
//       });
//     }

//     const appointment = await Appointment.findByIdAndUpdate(
//       id,
//       { status },
//       { new: true }
//     );

//     if (!appointment) {
//       return res.status(404).json({
//         success: false,
//         message: "Appointment not found"
//       });
//     }

//     // If cancelled, free up the slot
//     if (status === "cancelled" && appointment.slotId) {
//       const slotDoc = await Slot.findOne({ "slots._id": appointment.slotId });
//       if (slotDoc) {
//         const slot = slotDoc.slots.id(appointment.slotId);
//         if (slot) {
//           const timeSlot = slot.time_slots.find(t => t.time === appointment.appointmentTime);
//           if (timeSlot) {
//             timeSlot.isBooked = false;
//             await slotDoc.save();
//           }
//         }
//       }
//     }

//     res.status(200).json({
//       success: true,
//       message: "Appointment status updated successfully",
//       data: appointment
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };




// // Delete Appointment
// const deleteAppointment = async (req, res) => {
//   try {
//     const { id } = req.params;

//     const appointment = await Appointment.findByIdAndDelete(id);
//     if (!appointment) {
//       return res.status(404).json({
//         success: false,
//         message: "Appointment not found"
//       });
//     }

//     // Free up the slot
//     if (appointment.slotId) {
//       const slotDoc = await Slot.findOne({ "slots._id": appointment.slotId });
//       if (slotDoc) {
//         const slot = slotDoc.slots.id(appointment.slotId);
//         if (slot) {
//           const timeSlot = slot.time_slots.find(t => t.time === appointment.appointmentTime);
//           if (timeSlot) {
//             timeSlot.isBooked = false;
//             await slotDoc.save();
//           }
//         }
//       }
//     }

//     res.status(200).json({
//       success: true,
//       message: "Appointment deleted successfully"
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };

// module.exports = {
//   bookAppointment,
//   getAllAppointments,
//   getAppointmentById,
//   updateAppointmentStatus,
//   deleteAppointment
// };









// const Appointment = require("../models/Appointment");
// const Slot = require("../models/Slot")


// // Book Appointment
// const bookAppointment = async (req, res) => {
//   try {
//     const {
//       patientName,
//       patientAge,
//       patientGender,
//       patientPhone,
//       patientEmail,
//       patientAddress,
//       symptoms,
//       slotId,
//       appointmentDate,
//       appointmentTime
//     } = req.body;

//     // Check if slot is available
//     if (slotId) {
//       const slotDoc = await Slot.findOne({ "slots._id": slotId });
//       if (!slotDoc) {
//         return res.status(404).json({
//           success: false,
//           message: "Slot not found"
//         });
//       }

//       // Find the specific slot
//       const slot = slotDoc.slots.id(slotId);
//       if (!slot) {
//         return res.status(404).json({
//           success: false,
//           message: "Slot not found"
//         });
//       }

//       // Check if slot is already booked
//       const timeSlot = slot.time_slots.find(t => t.time === appointmentTime);
//       if (timeSlot && timeSlot.isBooked) {
//         return res.status(400).json({
//           success: false,
//           message: "This time slot is already booked"
//         });
//       }

//       // Mark the specific time slot as booked
//       if (timeSlot) {
//         timeSlot.isBooked = true;
//         await slotDoc.save();
//       }
//     }

//     // Create appointment
//     const appointment = new Appointment({
//       patientName,
//       patientAge,
//       patientGender,
//       patientPhone,
//       patientEmail,
//       patientAddress,
//       symptoms,
//       slotId: slotId || null,
//       appointmentDate,
//       appointmentTime,
//       status: "confirmed"
//     });

//     await appointment.save();

//     res.status(201).json({
//       success: true,
//       message: "Appointment booked successfully",
//       data: appointment
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };

// // Get All Appointments
// const getAllAppointments = async (req, res) => {
//   try {
//     const appointments = await Appointment.find().sort({ createdAt: -1 });
    
//     res.status(200).json({
//       success: true,
//       data: appointments
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };

// // Get Appointment by ID
// const getAppointmentById = async (req, res) => {
//   try {
//     const { id } = req.params;
    
//     const appointment = await Appointment.findById(id);
//     if (!appointment) {
//       return res.status(404).json({
//         success: false,
//         message: "Appointment not found"
//       });
//     }

//     res.status(200).json({
//       success: true,
//       data: appointment
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };




// // Update Appointment Status
// const updateAppointmentStatus = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const { status } = req.body;

//     const validStatuses = ["pending", "confirmed", "completed", "cancelled"];
//     if (!validStatuses.includes(status)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid status"
//       });
//     }

//     const appointment = await Appointment.findByIdAndUpdate(
//       id,
//       { status },
//       { new: true }
//     );

//     if (!appointment) {
//       return res.status(404).json({
//         success: false,
//         message: "Appointment not found"
//       });
//     }

//     // If cancelled, free up the slot
//     if (status === "cancelled" && appointment.slotId) {
//       const slotDoc = await Slot.findOne({ "slots._id": appointment.slotId });
//       if (slotDoc) {
//         const slot = slotDoc.slots.id(appointment.slotId);
//         if (slot) {
//           const timeSlot = slot.time_slots.find(t => t.time === appointment.appointmentTime);
//           if (timeSlot) {
//             timeSlot.isBooked = false;
//             await slotDoc.save();
//           }
//         }
//       }
//     }

//     res.status(200).json({
//       success: true,
//       message: "Appointment status updated successfully",
//       data: appointment
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };




// // Delete Appointment
// const deleteAppointment = async (req, res) => {
//   try {
//     const { id } = req.params;

//     const appointment = await Appointment.findByIdAndDelete(id);
//     if (!appointment) {
//       return res.status(404).json({
//         success: false,
//         message: "Appointment not found"
//       });
//     }

//     // Free up the slot
//     if (appointment.slotId) {
//       const slotDoc = await Slot.findOne({ "slots._id": appointment.slotId });
//       if (slotDoc) {
//         const slot = slotDoc.slots.id(appointment.slotId);
//         if (slot) {
//           const timeSlot = slot.time_slots.find(t => t.time === appointment.appointmentTime);
//           if (timeSlot) {
//             timeSlot.isBooked = false;
//             await slotDoc.save();
//           }
//         }
//       }
//     }

//     res.status(200).json({
//       success: true,
//       message: "Appointment deleted successfully"
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };

// module.exports = {
//   bookAppointment,
//   getAllAppointments,
//   getAppointmentById,
//   updateAppointmentStatus,
//   deleteAppointment
// };



const Appointment = require("../models/Appointment");
const Slot = require("../models/Slot");

// ═══════════════════════════════════════════════════════════════════
// Book Appointment (client-scoped)
// ═══════════════════════════════════════════════════════════════════


const bookAppointment = async (req, res) => {
  try {
    // ✅ SAFETY: must have a client
    if (!req.clientId) {
      return res.status(401).json({
        success: false,
        message: "Client ID is required. Please login as a client.",
      });
    }

    const {
      patientName, patientAge, patientGender, patientPhone, patientEmail,
      patientAddress, symptoms, slotId, appointmentDate, appointmentTime,
      // ... plus all other fields your form sends
      serviceItems, services, doctorId, purpose, patientTitle, patientDob,
      patientLandmark, patientCity, patientPincode, isOP, status,
      paymentType, paymentStatus, amountPaid, finalPayable, subtotal, ...
    } = req.body;

    // 🆕 Check slot availability — client-scoped
    if (slotId) {
      const slotFilter = { _id: slotId };
      if (req.clientId) slotFilter.clientId = req.clientId;

      const slot = await AppointmentSlot.findOne(slotFilter);
      if (!slot) {
        return res.status(404).json({
          success: false,
          message: "Slot not found or does not belong to your account",
        });
      }

      if (slot.status === "booked") {
        return res.status(400).json({
          success: false,
          message: "This slot is already booked",
        });
      }

      // Mark slot as booked
      slot.status = "booked";
      await slot.save();
    }

    // 🆕 Create appointment with clientId
    const appointment = new Appointment({
      patientName,
      patientAge,
      patientGender,
      patientPhone,
      patientEmail,
      patientAddress,
      patientLandmark,
      patientCity,
      patientPincode,
      patientTitle,
      patientDob,
      purpose,
      symptoms,
      slotId: slotId || null,
      appointmentDate,
      appointmentTime,
      isOP: isOP !== undefined ? isOP : true,
      status: status || "confirmed",
      paymentType: paymentType || "",
      paymentStatus: paymentStatus || "Due",
      amountPaid: Number(amountPaid) || 0,
      finalPayable: Number(finalPayable) || 0,
      finalPayableAmount: Number(finalPayable) || 0,
      grandTotal: Number(finalPayable) || 0,
      totalAmount: Number(finalPayable) || 0,
      subtotal: Number(subtotal) || 0,
      serviceItems: serviceItems || [],
      services: services || serviceItems || [],
      doctorId: doctorId || "",
      clientId: req.clientId, // 🆕 auto-tag
    });

    await appointment.save();

    res.status(201).json({
      success: true,
      message: "Appointment booked successfully",
      data: appointment,
    });
  } catch (error) {
    console.error("❌ Error in bookAppointment:", error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ═══════════════════════════════════════════════════════════════════
// Get All Appointments (client-scoped)
// ═══════════════════════════════════════════════════════════════════
const getAllAppointments = async (req, res) => {
  try {
    // 🆕 Client-scoped filter
    const filter = {};
    if (req.clientId) {
      filter.clientId = req.clientId;
    }

    const appointments = await Appointment.find(filter).sort({
      createdAt: -1,
    });

    res.status(200).json({
      success: true,
      data: appointments,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const getAllBookings = async (req, res) => {
  try {
    if (!req.clientId) {
      return res.status(401).json({
        success: false,
        message: "Client ID is required.",
        bookings: [],
      });
    }

    // 🆕 STRICT filter — no fallback to {}
    const filter = { clientId: req.clientId };

    const bookings = await Appointment.find(filter).sort({ createdAt: -1 });

    console.log(`🔍 [getAllBookings] clientId=${req.clientId}, ${bookings.length} bookings`);

    res.status(200).json({
      success: true,
      count: bookings.length,
      bookings,
    });
  } catch (error) {
    console.error("❌ Error in getAllBookings:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch bookings",
      error: error.message,
      bookings: [],
    });
  }
};

// ═══════════════════════════════════════════════════════════════════
// Get Appointment by ID (client-scoped)
// ═══════════════════════════════════════════════════════════════════
const getAppointmentById = async (req, res) => {
  try {
    const { id } = req.params;

    // 🆕 Client-scoped
    const filter = { _id: id };
    if (req.clientId) filter.clientId = req.clientId;

    const appointment = await Appointment.findOne(filter);
    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found or you do not have access",
      });
    }

    res.status(200).json({
      success: true,
      data: appointment,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ═══════════════════════════════════════════════════════════════════
// Update Appointment Status (client-scoped)
// ═══════════════════════════════════════════════════════════════════
const updateAppointmentStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ["pending", "confirmed", "completed", "cancelled"];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid status",
      });
    }

    // 🆕 Client-scoped filter
    const filter = { _id: id };
    if (req.clientId) filter.clientId = req.clientId;

    const appointment = await Appointment.findOneAndUpdate(
      filter,
      { status },
      { new: true }
    );

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found or you do not have access",
      });
    }

    // If cancelled, free up the slot (also client-scoped)
    if (status === "cancelled" && appointment.slotId) {
      const slotFilter = { "slots._id": appointment.slotId };
      if (req.clientId) slotFilter.clientId = req.clientId;

      const slotDoc = await Slot.findOne(slotFilter);
      if (slotDoc) {
        const slot = slotDoc.slots.id(appointment.slotId);
        if (slot) {
          const timeSlot = slot.time_slots.find(
            (t) => t.time === appointment.appointmentTime
          );
          if (timeSlot) {
            timeSlot.isBooked = false;
            await slotDoc.save();
          }
        }
      }
    }

    res.status(200).json({
      success: true,
      message: "Appointment status updated successfully",
      data: appointment,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ═══════════════════════════════════════════════════════════════════
// Delete Appointment (client-scoped)
// ═══════════════════════════════════════════════════════════════════
const deleteAppointment = async (req, res) => {
  try {
    const { id } = req.params;

    // 🆕 Client-scoped delete
    const filter = { _id: id };
    if (req.clientId) filter.clientId = req.clientId;

    const appointment = await Appointment.findOneAndDelete(filter);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found or you do not have access",
      });
    }

    // Free up the slot (client-scoped)
    if (appointment.slotId) {
      const slotFilter = { "slots._id": appointment.slotId };
      if (req.clientId) slotFilter.clientId = req.clientId;

      const slotDoc = await Slot.findOne(slotFilter);
      if (slotDoc) {
        const slot = slotDoc.slots.id(appointment.slotId);
        if (slot) {
          const timeSlot = slot.time_slots.find(
            (t) => t.time === appointment.appointmentTime
          );
          if (timeSlot) {
            timeSlot.isBooked = false;
            await slotDoc.save();
          }
        }
      }
    }

    res.status(200).json({
      success: true,
      message: "Appointment deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  bookAppointment,
  getAllAppointments,
  getAppointmentById,
  updateAppointmentStatus,
  deleteAppointment,
};