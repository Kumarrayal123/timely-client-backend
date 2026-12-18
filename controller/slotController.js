// const Slot = require("../models/Slot");




// // 1. Add Slot - Add new slot(s) with date, day and time slots (Single or Bulk)
// const addSlot = async (req, res) => {
//   try {
//     const { slots } = req.body;

//     // Check if it's bulk or single
//     if (!slots || !Array.isArray(slots) || slots.length === 0) {
//       return res.status(400).json({
//         success: false,
//         message: "Please provide slots array"
//       });
//     }

//     const addedSlots = [];
//     const errors = [];

//     // Process each slot
//     for (const slotData of slots) {
//       const { day, date, time_slots } = slotData;

//       // Validate required fields
//       if (!day || !date || !time_slots || !Array.isArray(time_slots) || time_slots.length === 0) {
//         errors.push({
//           date,
//           message: "Missing required fields: day, date, or time_slots"
//         });
//         continue;
//       }

//       try {
//         // Check if slot already exists for this date
//         const existingSlot = await Slot.findOne({ "slots.date": date });

//         if (existingSlot) {
//           // Add new slot to existing document
//           const updatedSlot = await Slot.findOneAndUpdate(
//             { "slots.date": date },
//             {
//               $push: {
//                 slots: {
//                   day,
//                   date,
//                   time_slots: time_slots.map(t => ({ 
//                     time: t.time, 
//                     isBooked: t.isBooked || false 
//                   }))
//                 }
//               }
//             },
//             { new: true }
//           );
//           addedSlots.push({
//             date,
//             success: true,
//             data: updatedSlot
//           });
//         } else {
//           // Create new slot document
//           const newSlot = new Slot({
//             slots: [
//               {
//                 day,
//                 date,
//                 time_slots: time_slots.map(t => ({ 
//                   time: t.time, 
//                   isBooked: t.isBooked || false 
//                 }))
//               }
//             ]
//           });

//           await newSlot.save();
//           addedSlots.push({
//             date,
//             success: true,
//             data: newSlot
//           });
//         }
//       } catch (err) {
//         errors.push({
//           date,
//           message: err.message
//         });
//       }
//     }

//     // Response
//     if (addedSlots.length === 0 && errors.length > 0) {
//       return res.status(400).json({
//         success: false,
//         message: "Failed to add any slots",
//         errors
//       });
//     }

//     res.status(201).json({
//       success: true,
//       message: `${addedSlots.length} slot(s) added successfully`,
//       data: {
//         added: addedSlots,
//         errors: errors.length > 0 ? errors : undefined
//       }
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };




// // 2. Get All Slots
// const getAllSlots = async (req, res) => {
//   try {
//     const slots = await Slot.find();
    
//     res.status(200).json({
//       success: true,
//       data: slots
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };

// // 3. Update Slot - Update specific time slot
// const updateSlot = async (req, res) => {
//   try {
//     const { slotId, day, date, time_slots } = req.body;

//     // Find and update the specific slot
//     const updatedSlot = await Slot.findOneAndUpdate(
//       { "slots._id": slotId },
//       {
//         $set: {
//           "slots.$.day": day,
//           "slots.$.date": date,
//           "slots.$.time_slots": time_slots
//         }
//       },
//       { new: true }
//     );

//     if (!updatedSlot) {
//       return res.status(404).json({
//         success: false,
//         message: "Slot not found"
//       });
//     }

//     res.status(200).json({
//       success: true,
//       message: "Slot updated successfully",
//       data: updatedSlot
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };

// // 4. Delete Slot - Delete specific slot
// const deleteSlot = async (req, res) => {
//   try {
//     const { slotId } = req.params;

//     // Remove the specific slot from array
//     const updatedSlot = await Slot.findOneAndUpdate(
//       { "slots._id": slotId },
//       {
//         $pull: {
//           slots: { _id: slotId }
//         }
//       },
//       { new: true }
//     );

//     if (!updatedSlot) {
//       return res.status(404).json({
//         success: false,
//         message: "Slot not found"
//       });
//     }

//     res.status(200).json({
//       success: true,
//       message: "Slot deleted successfully",
//       data: updatedSlot
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };

// module.exports = {
//   addSlot,
//   getAllSlots,
//   updateSlot,
//   deleteSlot
// };









// const Slot = require("../models/Slot");




// // 1. Add Slot - Add new slot(s) with date, day and time slots (Single or Bulk)
// const addSlot = async (req, res) => {
//   try {
//     const { slots } = req.body;

//     // Check if it's bulk or single
//     if (!slots || !Array.isArray(slots) || slots.length === 0) {
//       return res.status(400).json({
//         success: false,
//         message: "Please provide slots array"
//       });
//     }

//     const addedSlots = [];
//     const errors = [];

//     // Process each slot
//     for (const slotData of slots) {
//       const { day, date, time_slots } = slotData;

//       // Validate required fields
//       if (!day || !date || !time_slots || !Array.isArray(time_slots) || time_slots.length === 0) {
//         errors.push({
//           date,
//           message: "Missing required fields: day, date, or time_slots"
//         });
//         continue;
//       }

//       try {
//         // Check if slot already exists for this date
//         const existingSlot = await Slot.findOne({ "slots.date": date });

//         if (existingSlot) {
//           // Add new slot to existing document
//           const updatedSlot = await Slot.findOneAndUpdate(
//             { "slots.date": date },
//             {
//               $push: {
//                 slots: {
//                   day,
//                   date,
//                   time_slots: time_slots.map(t => ({ 
//                     time: t.time, 
//                     isBooked: t.isBooked || false 
//                   }))
//                 }
//               }
//             },
//             { new: true }
//           );
//           addedSlots.push({
//             date,
//             success: true,
//             data: updatedSlot
//           });
//         } else {
//           // Create new slot document
//           const newSlot = new Slot({
//             slots: [
//               {
//                 day,
//                 date,
//                 time_slots: time_slots.map(t => ({ 
//                   time: t.time, 
//                   isBooked: t.isBooked || false 
//                 }))
//               }
//             ]
//           });

//           await newSlot.save();
//           addedSlots.push({
//             date,
//             success: true,
//             data: newSlot
//           });
//         }
//       } catch (err) {
//         errors.push({
//           date,
//           message: err.message
//         });
//       }
//     }

//     // Response
//     if (addedSlots.length === 0 && errors.length > 0) {
//       return res.status(400).json({
//         success: false,
//         message: "Failed to add any slots",
//         errors
//       });
//     }

//     res.status(201).json({
//       success: true,
//       message: `${addedSlots.length} slot(s) added successfully`,
//       data: {
//         added: addedSlots,
//         errors: errors.length > 0 ? errors : undefined
//       }
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };




// // 2. Get All Slots
// const getAllSlots = async (req, res) => {
//   try {
//     const slots = await Slot.find();
    
//     res.status(200).json({
//       success: true,
//       data: slots
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };

// // 3. Update Slot - Update specific time slot
// const updateSlot = async (req, res) => {
//   try {
//     const { slotId, day, date, time_slots } = req.body;

//     // Find and update the specific slot
//     const updatedSlot = await Slot.findOneAndUpdate(
//       { "slots._id": slotId },
//       {
//         $set: {
//           "slots.$.day": day,
//           "slots.$.date": date,
//           "slots.$.time_slots": time_slots
//         }
//       },
//       { new: true }
//     );

//     if (!updatedSlot) {
//       return res.status(404).json({
//         success: false,
//         message: "Slot not found"
//       });
//     }

//     res.status(200).json({
//       success: true,
//       message: "Slot updated successfully",
//       data: updatedSlot
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };

// // 4. Delete Slot - Delete specific slot
// const deleteSlot = async (req, res) => {
//   try {
//     const { slotId } = req.params;

//     // Remove the specific slot from array
//     const updatedSlot = await Slot.findOneAndUpdate(
//       { "slots._id": slotId },
//       {
//         $pull: {
//           slots: { _id: slotId }
//         }
//       },
//       { new: true }
//     );

//     if (!updatedSlot) {
//       return res.status(404).json({
//         success: false,
//         message: "Slot not found"
//       });
//     }

//     res.status(200).json({
//       success: true,
//       message: "Slot deleted successfully",
//       data: updatedSlot
//     });

//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };

// module.exports = {
//   addSlot,
//   getAllSlots,
//   updateSlot,
//   deleteSlot
// };





const Slot = require("../models/AppointmentSlot");   // ✅ correct model

// =============================================
// 1. GET ALL SLOTS (with client scoping)
// GET /api/appointment-slots
// =============================================
const getAllSlots = async (req, res) => {
  try {
    const { date, today, dayOfWeek, doctorId, status, shift } = req.query;

    // 🔍 DEBUG (remove in production)
    console.log("🔍 [getAllSlots] clientId =", req.clientId);
    console.log("🔍 [getAllSlots] query =", req.query);

    // 🆕 Base filter — client-scoped
    const filter = {};
    if (req.clientId) {
      filter.clientId = req.clientId;
    }

    // Today filter
    if (today === "true") {
      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      filter.date = todayStr;
    } else if (date) {
      filter.date = date;
    }

    if (dayOfWeek) filter.dayOfWeek = dayOfWeek;
    if (doctorId) filter.doctorId = doctorId;
    if (status) filter.status = status;
    if (shift) filter.shift = shift;
    filter.isActive = { $ne: false };

    console.log("🔍 [getAllSlots] final filter =", filter);

    const slots = await Slot.find(filter).sort({ startTime24: 1 }).lean();

    console.log(`✅ [getAllSlots] Returning ${slots.length} slots`);

    res.status(200).json({
      success: true,
      count: slots.length,
      slots,
    });
  } catch (error) {
    console.error("Error in getAllSlots:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch slots",
      error: error.message,
    });
  }
};

// =============================================
// 2. ADD SLOTS (bulk, client-scoped)
// POST /api/appointment-slots
// =============================================
const addSlot = async (req, res) => {
  try {
    const { slots } = req.body;

    if (!slots || !Array.isArray(slots) || slots.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide slots array",
      });
    }

    const created = [];
    const skipped = [];

    for (const slotData of slots) {
      try {
        // 🆕 Dedupe: same date + startTime + doctor + client
        const dupFilter = {
          date: slotData.date || "",
          startTime24: slotData.startTime24 || "",
          doctorId: slotData.doctorId || "",
          type: slotData.type || "op",
        };
        if (req.clientId) dupFilter.clientId = req.clientId;

        const existing = await Slot.findOne(dupFilter);
        if (existing) {
          skipped.push({ ...slotData, reason: "duplicate" });
          continue;
        }

        const newSlot = new Slot({
          ...slotData,
          clientId: req.clientId || "SUPER_ADMIN",   // 🆕 auto-tag
        });
        await newSlot.save();
        created.push(newSlot);
      } catch (err) {
        skipped.push({ ...slotData, reason: err.message });
      }
    }

    res.status(201).json({
      success: true,
      message: `${created.length} slot(s) created${skipped.length ? `, ${skipped.length} skipped` : ""}`,
      created,
      skipped,
      createdCount: created.length,
      skippedCount: skipped.length,
    });
  } catch (error) {
    console.error("Error in addSlot:", error);
    res.status(500).json({
      success: false,
      message: "Failed to add slots",
      error: error.message,
    });
  }
};

// =============================================
// 3. UPDATE SLOT
// PUT /api/appointment-slots/:id
// =============================================
const updateSlot = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    // 🆕 Client-scoped
    const filter = { _id: id };
    if (req.clientId) filter.clientId = req.clientId;

    // Never allow clientId to change
    delete updates.clientId;

    const slot = await Slot.findOneAndUpdate(filter, { $set: updates }, {
      new: true,
      runValidators: true,
    });

    if (!slot) {
      return res.status(404).json({
        success: false,
        message: "Slot not found or you do not have access",
      });
    }

    res.status(200).json({
      success: true,
      message: "Slot updated successfully",
      data: slot,
    });
  } catch (error) {
    console.error("Error in updateSlot:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update slot",
      error: error.message,
    });
  }
};

// =============================================
// 4. DELETE SLOT
// DELETE /api/appointment-slots/:id
// =============================================
const deleteSlot = async (req, res) => {
  try {
    const { id } = req.params;

    // 🆕 Client-scoped
    const filter = { _id: id };
    if (req.clientId) filter.clientId = req.clientId;

    const slot = await Slot.findOneAndDelete(filter);

    if (!slot) {
      return res.status(404).json({
        success: false,
        message: "Slot not found or you do not have access",
      });
    }

    res.status(200).json({
      success: true,
      message: "Slot deleted successfully",
      deletedId: id,
    });
  } catch (error) {
    console.error("Error in deleteSlot:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete slot",
      error: error.message,
    });
  }
};

module.exports = {
  getAllSlots,
  addSlot,
  updateSlot,
  deleteSlot,
};