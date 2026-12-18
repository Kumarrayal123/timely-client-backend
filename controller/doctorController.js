// const Doctor = require('../models/Doctor');
// const Appointment = require("../models/Appointment");

// // =============================================
// // Add Doctor
// // =============================================
// const addDoctor = async (req, res) => {
//   try {
//     const {
//       name,
//       email,
//       phone,
//       password,
//       specialization,
//       qualification,
//       experience,
//       address,
//       consultationFee,
//       validity,          // ✅ only new field
//       availableDays,
//       availableTime,
//       status
//     } = req.body;

//     // Validation
//     if (!name || !phone || !specialization || !password) {
//       return res.status(400).json({
//         success: false,
//         message: 'Missing required fields: name, phone, specialization, password'
//       });
//     }

//     const existingDoctor = await Doctor.findOne({ phone });
//     if (existingDoctor) {
//       return res.status(409).json({
//         success: false,
//         message: 'A doctor with this phone number already exists'
//       });
//     }

//     if (email) {
//       const existingEmail = await Doctor.findOne({ email });
//       if (existingEmail) {
//         return res.status(409).json({
//           success: false,
//           message: 'A doctor with this email already exists'
//         });
//       }
//     }

//     const doctor = new Doctor({
//       name,
//       email,
//       phone,
//       password,
//       specialization,
//       qualification: qualification || '',
//       experience: experience || 0,
//       address: address || '',
//       consultationFee: consultationFee || 0,
//       validity: (validity || '').trim(),     // ✅ saved
//       availableDays: availableDays || [],
//       availableTime: availableTime || '',
//       status: status || 'active',
//       createdBy: req.user?._id || null
//     });

//     await doctor.save();

//     const doctorResponse = doctor.toObject();
//     delete doctorResponse.password;

//     res.status(201).json({
//       success: true,
//       message: 'Doctor added successfully',
//       data: doctorResponse
//     });

//   } catch (error) {
//     console.error('Error adding doctor:', error);

//     if (error.name === 'ValidationError') {
//       const errors = Object.values(error.errors).map(err => err.message);
//       return res.status(400).json({ success: false, message: 'Validation error', errors });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Failed to add doctor',
//       error: error.message
//     });
//   }
// };

// // =============================================
// // Get All Doctors
// // =============================================
// const getAllDoctors = async (req, res) => {
//   try {
//     const { 
//       specialization, 
//       status, 
//       search,
//       sortBy = 'createdAt',
//       sortOrder = 'desc',
//       limit = 100,
//       page = 1
//     } = req.query;

//     // Build filter
//     const filter = {};
//     if (specialization) filter.specialization = specialization;
//     if (status) filter.status = status;

//     // Search filter (name, phone, email, specialization)
//     if (search) {
//       filter.$or = [
//         { name: { $regex: search, $options: 'i' } },
//         { phone: { $regex: search, $options: 'i' } },
//         { email: { $regex: search, $options: 'i' } },
//         { specialization: { $regex: search, $options: 'i' } }
//       ];
//     }

//     // Sort options
//     const sort = {};
//     sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

//     // Pagination
//     const skip = (parseInt(page) - 1) * parseInt(limit);

//     // Execute query
//     const doctors = await Doctor.find(filter)
//       .sort(sort)
//       .skip(skip)
//       .limit(parseInt(limit))

//     // Get total count for pagination
//     const totalCount = await Doctor.countDocuments(filter);

//     res.status(200).json({
//       success: true,
//       message: 'Doctors fetched successfully',
//       data: doctors,
//       pagination: {
//         total: totalCount,
//         page: parseInt(page),
//         limit: parseInt(limit),
//         totalPages: Math.ceil(totalCount / parseInt(limit))
//       }
//     });

//   } catch (error) {
//     console.error('Error fetching doctors:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Failed to fetch doctors',
//       error: error.message
//     });
//   }
// };



// const normalizeDoctorNameForCount = (n) =>
//   String(n || "")
//     .toLowerCase()
//     .replace(/\bdr\b\.?/g, " ")
//     .replace(/[^a-z\s]/g, " ")
//     .split(/\s+/)
//     .filter(Boolean)
//     .map((w) => w.replace(/h/g, "").replace(/y/g, "i").replace(/(.)\1+/g, "$1"))
//     .sort()
//     .join(" ");



// const getAllDoctorsForOp = async (req, res) => {
//   try {
//     // ── 1) Build maps: doctorId → count, normalizedName → count ──
//     const countByIdMap = new Map();
//     const countByNameMap = new Map();
//     let aggWarning = null;

//     try {
//       const rows = await Appointment.aggregate([
//         { $match: { isActive: { $ne: false } } },
//         {
//           $project: {
//             doctorId: "$slotDetails.doctorId",
//             doctorName: {
//               $ifNull: [
//                 "$slotDetails.doctorName",
//                 { $ifNull: ["$doctorName", ""] },
//               ],
//             },
//           },
//         },
//         {
//           $group: {
//             _id: { doctorId: "$doctorId", doctorName: "$doctorName" },
//             count: { $sum: 1 },
//           },
//         },
//       ]);

//       for (const row of rows) {
//         const { doctorId, doctorName } = row._id || {};
//         const cnt = row.count || 0;
//         const idStr = doctorId ? String(doctorId).trim() : "";

//         if (idStr) {
//           // Primary: match by doctorId (JSON.stringify type-safe)
//           countByIdMap.set(idStr, (countByIdMap.get(idStr) || 0) + cnt);
//         } else {
//           // Fallback: old records jinke paas doctorId nahi, sirf naam
//           const norm = normalizeDoctorNameForCount(doctorName);
//           if (norm) {
//             countByNameMap.set(norm, (countByNameMap.get(norm) || 0) + cnt);
//           }
//         }
//       }
//     } catch (aggErr) {
//       aggWarning = aggErr.message;
//       console.error(
//         "[getAllDoctorsForOp] ❌ Appointment aggregation FAILED — check that Appointment model is imported:",
//         aggErr
//       );
//     }

//     // ── 2) Fetch ALL doctors ──
//     const allDoctors = await Doctor.find({}).select("-password").lean();

//     // ── 3) Attach bookingCount ──
//     const enriched = allDoctors.map((d) => {
//       const idStr = String(d._id);
//       let count = countByIdMap.get(idStr);
//       if (count === undefined) {
//         const norm = normalizeDoctorNameForCount(d.name);
//         count = countByNameMap.get(norm) || 0;
//       }
//       return { ...d, bookingCount: count };
//     });

//     // ── 4) Sort: most bookings on top (tie → newer doctor first) ──
//     enriched.sort((a, b) => {
//       if (b.bookingCount !== a.bookingCount) {
//         return b.bookingCount - a.bookingCount;
//       }
//       return new Date(b.createdAt) - new Date(a.createdAt);
//     });

//     // ── 5) Response ──
//     return res.status(200).json({
//       success: true,
//       message: "Doctors fetched successfully (sorted by booking count)",
//       data: enriched,
//       total: enriched.length,
//       ...(aggWarning
//         ? { warning: `Appointment aggregation failed: ${aggWarning}` }
//         : {}),
//     });
//   } catch (error) {
//     console.error("Error fetching doctors:", error);
//     res.status(500).json({
//       success: false,
//       message: "Failed to fetch doctors",
//       error: error.message,
//     });
//   }
// };



// // =============================================
// // Get Single Doctor by ID
// // =============================================
// const getDoctorById = async (req, res) => {
//   try {
//     const { id } = req.params;

//     const doctor = await Doctor.findById(id).select('-password');

//     if (!doctor) {
//       return res.status(404).json({
//         success: false,
//         message: 'Doctor not found'
//       });
//     }

//     res.status(200).json({
//       success: true,
//       message: 'Doctor fetched successfully',
//       data: doctor
//     });

//   } catch (error) {
//     console.error('Error fetching doctor:', error);
    
//     if (error.name === 'CastError') {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid doctor ID format'
//       });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Failed to fetch doctor',
//       error: error.message
//     });
//   }
// };

// // =============================================
// // Update Doctor
// // =============================================
// const updateDoctor = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const updates = req.body;

//     const existingDoctor = await Doctor.findById(id);
//     if (!existingDoctor) {
//       return res.status(404).json({
//         success: false,
//         message: 'Doctor not found'
//       });
//     }

//     // Password is never updated here
//     delete updates.password;

//     // ✅ Normalize validity if present
//     if (updates.validity !== undefined) {
//       updates.validity = String(updates.validity || '').trim();
//     }

//     if (updates.phone && updates.phone !== existingDoctor.phone) {
//       const phoneExists = await Doctor.findOne({ phone: updates.phone, _id: { $ne: id } });
//       if (phoneExists) {
//         return res.status(409).json({
//           success: false,
//           message: 'Another doctor with this phone number already exists'
//         });
//       }
//     }

//     if (updates.email && updates.email !== existingDoctor.email) {
//       const emailExists = await Doctor.findOne({ email: updates.email, _id: { $ne: id } });
//       if (emailExists) {
//         return res.status(409).json({
//           success: false,
//           message: 'Another doctor with this email already exists'
//         });
//       }
//     }

//     const updatedDoctor = await Doctor.findByIdAndUpdate(
//       id,
//       { $set: updates },
//       { new: true, runValidators: true }
//     ).select('-password');

//     res.status(200).json({
//       success: true,
//       message: 'Doctor updated successfully',
//       data: updatedDoctor
//     });

//   } catch (error) {
//     console.error('Error updating doctor:', error);

//     if (error.name === 'ValidationError') {
//       const errors = Object.values(error.errors).map(err => err.message);
//       return res.status(400).json({ success: false, message: 'Validation error', errors });
//     }

//     if (error.name === 'CastError') {
//       return res.status(400).json({ success: false, message: 'Invalid doctor ID format' });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Failed to update doctor',
//       error: error.message
//     });
//   }
// };
// // =============================================
// // Delete Doctor
// // =============================================
// const deleteDoctor = async (req, res) => {
//   try {
//     const { id } = req.params;

//     const doctor = await Doctor.findById(id);
//     if (!doctor) {
//       return res.status(404).json({
//         success: false,
//         message: 'Doctor not found'
//       });
//     }

//     // Soft delete alternative: just mark as inactive instead of hard delete
//     // Uncomment the following lines if you prefer soft delete
//     // await Doctor.findByIdAndUpdate(id, { status: 'inactive' });
//     // return res.status(200).json({
//     //   success: true,
//     //   message: 'Doctor deactivated successfully'
//     // });

//     // Hard delete
//     await Doctor.findByIdAndDelete(id);

//     res.status(200).json({
//       success: true,
//       message: 'Doctor deleted successfully'
//     });

//   } catch (error) {
//     console.error('Error deleting doctor:', error);
    
//     if (error.name === 'CastError') {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid doctor ID format'
//       });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Failed to delete doctor',
//       error: error.message
//     });
//   }
// };

// // =============================================
// // Update Doctor Password (Bonus)
// // =============================================
// const updateDoctorPassword = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const { password } = req.body;

//     if (!password) {
//       return res.status(400).json({
//         success: false,
//         message: 'Password is required'
//       });
//     }

//     if (password.length < 6) {
//       return res.status(400).json({
//         success: false,
//         message: 'Password must be at least 6 characters long'
//       });
//     }

//     const doctor = await Doctor.findById(id);
//     if (!doctor) {
//       return res.status(404).json({
//         success: false,
//         message: 'Doctor not found'
//       });
//     }

//     doctor.password = password; // In production, hash the password
//     await doctor.save();

//     res.status(200).json({
//       success: true,
//       message: 'Password updated successfully'
//     });

//   } catch (error) {
//     console.error('Error updating password:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Failed to update password',
//       error: error.message
//     });
//   }
// };

// // =============================================
// // Get Doctor Statistics
// // =============================================
// const getDoctorStats = async (req, res) => {
//   try {
//     const totalDoctors = await Doctor.countDocuments();
//     const activeDoctors = await Doctor.countDocuments({ status: 'active' });
//     const inactiveDoctors = await Doctor.countDocuments({ status: 'inactive' });

//     // Get specialization distribution
//     const specializationStats = await Doctor.aggregate([
//       { $group: { _id: '$specialization', count: { $sum: 1 } } },
//       { $sort: { count: -1 } }
//     ]);

//     res.status(200).json({
//       success: true,
//       message: 'Doctor statistics fetched successfully',
//       data: {
//         total: totalDoctors,
//         active: activeDoctors,
//         inactive: inactiveDoctors,
//         bySpecialization: specializationStats
//       }
//     });

//   } catch (error) {
//     console.error('Error fetching doctor stats:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Failed to fetch doctor statistics',
//       error: error.message
//     });
//   }
// };



// // =============================================
// // Doctor Login
// // =============================================
// const doctorLogin = async (req, res) => {
//   try {
//     const { email, password } = req.body;

//     // Validation
//     if (!email || !password) {
//       return res.status(400).json({
//         success: false,
//         message: 'Email and password are required'
//       });
//     }

//     // Find doctor by email
//     const doctor = await Doctor.findOne({ email });
//     if (!doctor) {
//       return res.status(401).json({
//         success: false,
//         message: 'Invalid email or password'
//       });
//     }

//     // Check if doctor is active
//     if (doctor.status !== 'active') {
//       return res.status(403).json({
//         success: false,
//         message: 'Your account is not active. Please contact admin.'
//       });
//     }

//     // Compare password (assuming plain text for now, but should use bcrypt in production)
//     if (doctor.password !== password) {
//       return res.status(401).json({
//         success: false,
//         message: 'Invalid email or password'
//       });
//     }

//     // Remove password from response
//     const doctorResponse = doctor.toObject();
//     delete doctorResponse.password;

//     // Generate JWT token (optional - if you're using JWT)
//     // const token = jwt.sign(
//     //   { id: doctor._id, email: doctor.email, role: 'doctor' },
//     //   process.env.JWT_SECRET,
//     //   { expiresIn: '7d' }
//     // );

//     res.status(200).json({
//       success: true,
//       message: 'Login successful',
//       data: doctorResponse,
//       // token: token // Uncomment if using JWT
//     });

//   } catch (error) {
//     console.error('Error during doctor login:', error);
    
//     res.status(500).json({
//       success: false,
//       message: 'Failed to login',
//       error: error.message
//     });
//   }
// };


// module.exports = {
//   addDoctor,
//   getAllDoctors,
//   getDoctorById,
//   updateDoctor,
//   deleteDoctor,
//   updateDoctorPassword,
//   getDoctorStats,
//   doctorLogin,
//   getAllDoctorsForOp
// };




// const Doctor = require('../models/Doctor');
// const Appointment = require("../models/Appointment");

// // =============================================
// // Add Doctor
// // =============================================
// const addDoctor = async (req, res) => {
//   try {
//     const {
//       name,
//       email,
//       phone,
//       password,
//       specialization,
//       qualification,
//       experience,
//       address,
//       consultationFee,
//       validity,          // ✅ only new field
//       availableDays,
//       availableTime,
//       status
//     } = req.body;

//     // Validation
//     if (!name || !phone || !specialization || !password) {
//       return res.status(400).json({
//         success: false,
//         message: 'Missing required fields: name, phone, specialization, password'
//       });
//     }

//     const existingDoctor = await Doctor.findOne({ phone });
//     if (existingDoctor) {
//       return res.status(409).json({
//         success: false,
//         message: 'A doctor with this phone number already exists'
//       });
//     }

//     if (email) {
//       const existingEmail = await Doctor.findOne({ email });
//       if (existingEmail) {
//         return res.status(409).json({
//           success: false,
//           message: 'A doctor with this email already exists'
//         });
//       }
//     }

//     const doctor = new Doctor({
//       name,
//       email,
//       phone,
//       password,
//       specialization,
//       qualification: qualification || '',
//       experience: experience || 0,
//       address: address || '',
//       consultationFee: consultationFee || 0,
//       validity: (validity || '').trim(),     // ✅ saved
//       availableDays: availableDays || [],
//       availableTime: availableTime || '',
//       status: status || 'active',
//       createdBy: req.user?._id || null
//     });

//     await doctor.save();

//     const doctorResponse = doctor.toObject();
//     delete doctorResponse.password;

//     res.status(201).json({
//       success: true,
//       message: 'Doctor added successfully',
//       data: doctorResponse
//     });

//   } catch (error) {
//     console.error('Error adding doctor:', error);

//     if (error.name === 'ValidationError') {
//       const errors = Object.values(error.errors).map(err => err.message);
//       return res.status(400).json({ success: false, message: 'Validation error', errors });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Failed to add doctor',
//       error: error.message
//     });
//   }
// };

// // =============================================
// // Get All Doctors
// // =============================================
// const getAllDoctors = async (req, res) => {
//   try {
//     const { 
//       specialization, 
//       status, 
//       search,
//       sortBy = 'createdAt',
//       sortOrder = 'desc',
//       limit = 100,
//       page = 1
//     } = req.query;

//     // Build filter
//     const filter = {};
//     if (specialization) filter.specialization = specialization;
//     if (status) filter.status = status;

//     // Search filter (name, phone, email, specialization)
//     if (search) {
//       filter.$or = [
//         { name: { $regex: search, $options: 'i' } },
//         { phone: { $regex: search, $options: 'i' } },
//         { email: { $regex: search, $options: 'i' } },
//         { specialization: { $regex: search, $options: 'i' } }
//       ];
//     }

//     // Sort options
//     const sort = {};
//     sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

//     // Pagination
//     const skip = (parseInt(page) - 1) * parseInt(limit);

//     // Execute query
//     const doctors = await Doctor.find(filter)
//       .sort(sort)
//       .skip(skip)
//       .limit(parseInt(limit))

//     // Get total count for pagination
//     const totalCount = await Doctor.countDocuments(filter);

//     res.status(200).json({
//       success: true,
//       message: 'Doctors fetched successfully',
//       data: doctors,
//       pagination: {
//         total: totalCount,
//         page: parseInt(page),
//         limit: parseInt(limit),
//         totalPages: Math.ceil(totalCount / parseInt(limit))
//       }
//     });

//   } catch (error) {
//     console.error('Error fetching doctors:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Failed to fetch doctors',
//       error: error.message
//     });
//   }
// };



// const normalizeDoctorNameForCount = (n) =>
//   String(n || "")
//     .toLowerCase()
//     .replace(/\bdr\b\.?/g, " ")
//     .replace(/[^a-z\s]/g, " ")
//     .split(/\s+/)
//     .filter(Boolean)
//     .map((w) => w.replace(/h/g, "").replace(/y/g, "i").replace(/(.)\1+/g, "$1"))
//     .sort()
//     .join(" ");



// const getAllDoctorsForOp = async (req, res) => {
//   try {
//     // ── 1) Build maps: doctorId → count, normalizedName → count ──
//     const countByIdMap = new Map();
//     const countByNameMap = new Map();
//     let aggWarning = null;

//     try {
//       const rows = await Appointment.aggregate([
//         { $match: { isActive: { $ne: false } } },
//         {
//           $project: {
//             doctorId: "$slotDetails.doctorId",
//             doctorName: {
//               $ifNull: [
//                 "$slotDetails.doctorName",
//                 { $ifNull: ["$doctorName", ""] },
//               ],
//             },
//           },
//         },
//         {
//           $group: {
//             _id: { doctorId: "$doctorId", doctorName: "$doctorName" },
//             count: { $sum: 1 },
//           },
//         },
//       ]);

//       for (const row of rows) {
//         const { doctorId, doctorName } = row._id || {};
//         const cnt = row.count || 0;
//         const idStr = doctorId ? String(doctorId).trim() : "";

//         if (idStr) {
//           // Primary: match by doctorId (JSON.stringify type-safe)
//           countByIdMap.set(idStr, (countByIdMap.get(idStr) || 0) + cnt);
//         } else {
//           // Fallback: old records jinke paas doctorId nahi, sirf naam
//           const norm = normalizeDoctorNameForCount(doctorName);
//           if (norm) {
//             countByNameMap.set(norm, (countByNameMap.get(norm) || 0) + cnt);
//           }
//         }
//       }
//     } catch (aggErr) {
//       aggWarning = aggErr.message;
//       console.error(
//         "[getAllDoctorsForOp] ❌ Appointment aggregation FAILED — check that Appointment model is imported:",
//         aggErr
//       );
//     }

//     // ── 2) Fetch ALL doctors ──
//     const allDoctors = await Doctor.find({}).select("-password").lean();

//     // ── 3) Attach bookingCount ──
//     const enriched = allDoctors.map((d) => {
//       const idStr = String(d._id);
//       let count = countByIdMap.get(idStr);
//       if (count === undefined) {
//         const norm = normalizeDoctorNameForCount(d.name);
//         count = countByNameMap.get(norm) || 0;
//       }
//       return { ...d, bookingCount: count };
//     });

//     // ── 4) Sort: most bookings on top (tie → newer doctor first) ──
//     enriched.sort((a, b) => {
//       if (b.bookingCount !== a.bookingCount) {
//         return b.bookingCount - a.bookingCount;
//       }
//       return new Date(b.createdAt) - new Date(a.createdAt);
//     });

//     // ── 5) Response ──
//     return res.status(200).json({
//       success: true,
//       message: "Doctors fetched successfully (sorted by booking count)",
//       data: enriched,
//       total: enriched.length,
//       ...(aggWarning
//         ? { warning: `Appointment aggregation failed: ${aggWarning}` }
//         : {}),
//     });
//   } catch (error) {
//     console.error("Error fetching doctors:", error);
//     res.status(500).json({
//       success: false,
//       message: "Failed to fetch doctors",
//       error: error.message,
//     });
//   }
// };



// // =============================================
// // Get Single Doctor by ID
// // =============================================
// const getDoctorById = async (req, res) => {
//   try {
//     const { id } = req.params;

//     const doctor = await Doctor.findById(id).select('-password');

//     if (!doctor) {
//       return res.status(404).json({
//         success: false,
//         message: 'Doctor not found'
//       });
//     }

//     res.status(200).json({
//       success: true,
//       message: 'Doctor fetched successfully',
//       data: doctor
//     });

//   } catch (error) {
//     console.error('Error fetching doctor:', error);
    
//     if (error.name === 'CastError') {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid doctor ID format'
//       });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Failed to fetch doctor',
//       error: error.message
//     });
//   }
// };

// // =============================================
// // Update Doctor
// // =============================================
// const updateDoctor = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const updates = req.body;

//     const existingDoctor = await Doctor.findById(id);
//     if (!existingDoctor) {
//       return res.status(404).json({
//         success: false,
//         message: 'Doctor not found'
//       });
//     }

//     // Password is never updated here
//     delete updates.password;

//     // ✅ Normalize validity if present
//     if (updates.validity !== undefined) {
//       updates.validity = String(updates.validity || '').trim();
//     }

//     if (updates.phone && updates.phone !== existingDoctor.phone) {
//       const phoneExists = await Doctor.findOne({ phone: updates.phone, _id: { $ne: id } });
//       if (phoneExists) {
//         return res.status(409).json({
//           success: false,
//           message: 'Another doctor with this phone number already exists'
//         });
//       }
//     }

//     if (updates.email && updates.email !== existingDoctor.email) {
//       const emailExists = await Doctor.findOne({ email: updates.email, _id: { $ne: id } });
//       if (emailExists) {
//         return res.status(409).json({
//           success: false,
//           message: 'Another doctor with this email already exists'
//         });
//       }
//     }

//     const updatedDoctor = await Doctor.findByIdAndUpdate(
//       id,
//       { $set: updates },
//       { new: true, runValidators: true }
//     ).select('-password');

//     res.status(200).json({
//       success: true,
//       message: 'Doctor updated successfully',
//       data: updatedDoctor
//     });

//   } catch (error) {
//     console.error('Error updating doctor:', error);

//     if (error.name === 'ValidationError') {
//       const errors = Object.values(error.errors).map(err => err.message);
//       return res.status(400).json({ success: false, message: 'Validation error', errors });
//     }

//     if (error.name === 'CastError') {
//       return res.status(400).json({ success: false, message: 'Invalid doctor ID format' });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Failed to update doctor',
//       error: error.message
//     });
//   }
// };
// // =============================================
// // Delete Doctor
// // =============================================
// const deleteDoctor = async (req, res) => {
//   try {
//     const { id } = req.params;

//     const doctor = await Doctor.findById(id);
//     if (!doctor) {
//       return res.status(404).json({
//         success: false,
//         message: 'Doctor not found'
//       });
//     }

//     // Soft delete alternative: just mark as inactive instead of hard delete
//     // Uncomment the following lines if you prefer soft delete
//     // await Doctor.findByIdAndUpdate(id, { status: 'inactive' });
//     // return res.status(200).json({
//     //   success: true,
//     //   message: 'Doctor deactivated successfully'
//     // });

//     // Hard delete
//     await Doctor.findByIdAndDelete(id);

//     res.status(200).json({
//       success: true,
//       message: 'Doctor deleted successfully'
//     });

//   } catch (error) {
//     console.error('Error deleting doctor:', error);
    
//     if (error.name === 'CastError') {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid doctor ID format'
//       });
//     }

//     res.status(500).json({
//       success: false,
//       message: 'Failed to delete doctor',
//       error: error.message
//     });
//   }
// };

// // =============================================
// // Update Doctor Password (Bonus)
// // =============================================
// const updateDoctorPassword = async (req, res) => {
//   try {
//     const { id } = req.params;
//     const { password } = req.body;

//     if (!password) {
//       return res.status(400).json({
//         success: false,
//         message: 'Password is required'
//       });
//     }

//     if (password.length < 6) {
//       return res.status(400).json({
//         success: false,
//         message: 'Password must be at least 6 characters long'
//       });
//     }

//     const doctor = await Doctor.findById(id);
//     if (!doctor) {
//       return res.status(404).json({
//         success: false,
//         message: 'Doctor not found'
//       });
//     }

//     doctor.password = password; // In production, hash the password
//     await doctor.save();

//     res.status(200).json({
//       success: true,
//       message: 'Password updated successfully'
//     });

//   } catch (error) {
//     console.error('Error updating password:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Failed to update password',
//       error: error.message
//     });
//   }
// };

// // =============================================
// // Get Doctor Statistics
// // =============================================
// const getDoctorStats = async (req, res) => {
//   try {
//     const totalDoctors = await Doctor.countDocuments();
//     const activeDoctors = await Doctor.countDocuments({ status: 'active' });
//     const inactiveDoctors = await Doctor.countDocuments({ status: 'inactive' });

//     // Get specialization distribution
//     const specializationStats = await Doctor.aggregate([
//       { $group: { _id: '$specialization', count: { $sum: 1 } } },
//       { $sort: { count: -1 } }
//     ]);

//     res.status(200).json({
//       success: true,
//       message: 'Doctor statistics fetched successfully',
//       data: {
//         total: totalDoctors,
//         active: activeDoctors,
//         inactive: inactiveDoctors,
//         bySpecialization: specializationStats
//       }
//     });

//   } catch (error) {
//     console.error('Error fetching doctor stats:', error);
//     res.status(500).json({
//       success: false,
//       message: 'Failed to fetch doctor statistics',
//       error: error.message
//     });
//   }
// };



// // =============================================
// // Doctor Login
// // =============================================
// const doctorLogin = async (req, res) => {
//   try {
//     const { email, password } = req.body;

//     // Validation
//     if (!email || !password) {
//       return res.status(400).json({
//         success: false,
//         message: 'Email and password are required'
//       });
//     }

//     // Find doctor by email
//     const doctor = await Doctor.findOne({ email });
//     if (!doctor) {
//       return res.status(401).json({
//         success: false,
//         message: 'Invalid email or password'
//       });
//     }

//     // Check if doctor is active
//     if (doctor.status !== 'active') {
//       return res.status(403).json({
//         success: false,
//         message: 'Your account is not active. Please contact admin.'
//       });
//     }

//     // Compare password (assuming plain text for now, but should use bcrypt in production)
//     if (doctor.password !== password) {
//       return res.status(401).json({
//         success: false,
//         message: 'Invalid email or password'
//       });
//     }

//     // Remove password from response
//     const doctorResponse = doctor.toObject();
//     delete doctorResponse.password;

//     // Generate JWT token (optional - if you're using JWT)
//     // const token = jwt.sign(
//     //   { id: doctor._id, email: doctor.email, role: 'doctor' },
//     //   process.env.JWT_SECRET,
//     //   { expiresIn: '7d' }
//     // );

//     res.status(200).json({
//       success: true,
//       message: 'Login successful',
//       data: doctorResponse,
//       // token: token // Uncomment if using JWT
//     });

//   } catch (error) {
//     console.error('Error during doctor login:', error);
    
//     res.status(500).json({
//       success: false,
//       message: 'Failed to login',
//       error: error.message
//     });
//   }
// };


// module.exports = {
//   addDoctor,
//   getAllDoctors,
//   getDoctorById,
//   updateDoctor,
//   deleteDoctor,
//   updateDoctorPassword,
//   getDoctorStats,
//   doctorLogin,
//   getAllDoctorsForOp
// };




const Doctor = require('../models/Doctor');
const Appointment = require("../models/Appointment");

// =============================================
// Add Doctor
// =============================================
const addDoctor = async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      password,
      specialization,
      qualification,
      experience,
      address,
      consultationFee,
      validity,
      availableDays,
      availableTime,
      status
    } = req.body;

    if (!name || !phone || !specialization || !password) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: name, phone, specialization, password'
      });
    }

    // 🆕 Duplicate check scoped to same client
    const phoneFilter = { phone };
    if (req.clientId) phoneFilter.clientId = req.clientId;
    const existingDoctor = await Doctor.findOne(phoneFilter);
    if (existingDoctor) {
      return res.status(409).json({
        success: false,
        message: 'A doctor with this phone number already exists'
      });
    }

    if (email) {
      const emailFilter = { email };
      if (req.clientId) emailFilter.clientId = req.clientId;
      const existingEmail = await Doctor.findOne(emailFilter);
      if (existingEmail) {
        return res.status(409).json({
          success: false,
          message: 'A doctor with this email already exists'
        });
      }
    }

    const doctor = new Doctor({
      name,
      email,
      phone,
      password,
      specialization,
      qualification: qualification || '',
      experience: experience || 0,
      address: address || '',
      consultationFee: consultationFee || 0,
      validity: (validity || '').trim(),
      availableDays: availableDays || [],
      availableTime: availableTime || '',
      status: status || 'active',
      clientId: req.clientId || "SUPER_ADMIN",   // 🆕 auto-tag
      createdBy: req.user?._id || null
    });

    await doctor.save();

    const doctorResponse = doctor.toObject();
    delete doctorResponse.password;

    res.status(201).json({
      success: true,
      message: 'Doctor added successfully',
      data: doctorResponse
    });

  } catch (error) {
    console.error('Error adding doctor:', error);

    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ success: false, message: 'Validation error', errors });
    }

    res.status(500).json({
      success: false,
      message: 'Failed to add doctor',
      error: error.message
    });
  }
};

// =============================================
// Get All Doctors
// =============================================
const getAllDoctors = async (req, res) => {
  try {
    const {
      specialization,
      status,
      search,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      limit = 100,
      page = 1
    } = req.query;

    // 🆕 Client-scoped filter
    const filter = {};
    if (req.clientId) filter.clientId = req.clientId;
    if (specialization) filter.specialization = specialization;
    if (status) filter.status = status;

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { specialization: { $regex: search, $options: 'i' } }
      ];
    }

    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const doctors = await Doctor.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit));

    const totalCount = await Doctor.countDocuments(filter);

    res.status(200).json({
      success: true,
      message: 'Doctors fetched successfully',
      data: doctors,
      pagination: {
        total: totalCount,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(totalCount / parseInt(limit))
      }
    });

  } catch (error) {
    console.error('Error fetching doctors:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch doctors',
      error: error.message
    });
  }
};



const normalizeDoctorNameForCount = (n) =>
  String(n || "")
    .toLowerCase()
    .replace(/\bdr\b\.?/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.replace(/h/g, "").replace(/y/g, "i").replace(/(.)\1+/g, "$1"))
    .sort()
    .join(" ");



const getAllDoctorsForOp = async (req, res) => {
  try {
    // ── 1) Build maps: doctorId → count, normalizedName → count ──
    const countByIdMap = new Map();
    const countByNameMap = new Map();
    let aggWarning = null;

    // 🆕 Scope the aggregation to this client's appointments
    const appointmentMatch = { isActive: { $ne: false } };
    if (req.clientId) appointmentMatch.clientId = req.clientId;

    try {
      const rows = await Appointment.aggregate([
        { $match: appointmentMatch },   // 🆕 scoped
        {
          $project: {
            doctorId: "$slotDetails.doctorId",
            doctorName: {
              $ifNull: [
                "$slotDetails.doctorName",
                { $ifNull: ["$doctorName", ""] },
              ],
            },
          },
        },
        {
          $group: {
            _id: { doctorId: "$doctorId", doctorName: "$doctorName" },
            count: { $sum: 1 },
          },
        },
      ]);

      for (const row of rows) {
        const { doctorId, doctorName } = row._id || {};
        const cnt = row.count || 0;
        const idStr = doctorId ? String(doctorId).trim() : "";

        if (idStr) {
          countByIdMap.set(idStr, (countByIdMap.get(idStr) || 0) + cnt);
        } else {
          const norm = normalizeDoctorNameForCount(doctorName);
          if (norm) {
            countByNameMap.set(norm, (countByNameMap.get(norm) || 0) + cnt);
          }
        }
      }
    } catch (aggErr) {
      aggWarning = aggErr.message;
      console.error(
        "[getAllDoctorsForOp] ❌ Appointment aggregation FAILED:",
        aggErr
      );
    }

    // ── 2) Fetch doctors (client-scoped) ──
    const doctorFilter = {};
    if (req.clientId) doctorFilter.clientId = req.clientId;
    const allDoctors = await Doctor.find(doctorFilter).select("-password").lean();

    // ── 3) Attach bookingCount ──
    const enriched = allDoctors.map((d) => {
      const idStr = String(d._id);
      let count = countByIdMap.get(idStr);
      if (count === undefined) {
        const norm = normalizeDoctorNameForCount(d.name);
        count = countByNameMap.get(norm) || 0;
      }
      return { ...d, bookingCount: count };
    });

    // ── 4) Sort ──
    enriched.sort((a, b) => {
      if (b.bookingCount !== a.bookingCount) {
        return b.bookingCount - a.bookingCount;
      }
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

    return res.status(200).json({
      success: true,
      message: "Doctors fetched successfully (sorted by booking count)",
      data: enriched,
      total: enriched.length,
      ...(aggWarning
        ? { warning: `Appointment aggregation failed: ${aggWarning}` }
        : {}),
    });
  } catch (error) {
    console.error("Error fetching doctors:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch doctors",
      error: error.message,
    });
  }
};



// =============================================
// Get Single Doctor by ID
// =============================================
const getDoctorById = async (req, res) => {
  try {
    const { id } = req.params;

    // 🆕 Client-scoped
    const filter = { _id: id };
    if (req.clientId) filter.clientId = req.clientId;

    const doctor = await Doctor.findOne(filter).select('-password');

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found or you do not have access'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Doctor fetched successfully',
      data: doctor
    });

  } catch (error) {
    console.error('Error fetching doctor:', error);

    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid doctor ID format'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Failed to fetch doctor',
      error: error.message
    });
  }
};

// =============================================
// Update Doctor
// =============================================
const updateDoctor = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    // 🆕 Client-scoped
    const filter = { _id: id };
    if (req.clientId) filter.clientId = req.clientId;

    const existingDoctor = await Doctor.findOne(filter);
    if (!existingDoctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found or you do not have access'
      });
    }

    delete updates.password;
    delete updates.clientId;   // 🆕 never allow clientId change

    if (updates.validity !== undefined) {
      updates.validity = String(updates.validity || '').trim();
    }

    if (updates.phone && updates.phone !== existingDoctor.phone) {
      const phoneFilter = { phone: updates.phone, _id: { $ne: id } };
      if (req.clientId) phoneFilter.clientId = req.clientId;
      const phoneExists = await Doctor.findOne(phoneFilter);
      if (phoneExists) {
        return res.status(409).json({
          success: false,
          message: 'Another doctor with this phone number already exists'
        });
      }
    }

    if (updates.email && updates.email !== existingDoctor.email) {
      const emailFilter = { email: updates.email, _id: { $ne: id } };
      if (req.clientId) emailFilter.clientId = req.clientId;
      const emailExists = await Doctor.findOne(emailFilter);
      if (emailExists) {
        return res.status(409).json({
          success: false,
          message: 'Another doctor with this email already exists'
        });
      }
    }

    const updatedDoctor = await Doctor.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true }
    ).select('-password');

    res.status(200).json({
      success: true,
      message: 'Doctor updated successfully',
      data: updatedDoctor
    });

  } catch (error) {
    console.error('Error updating doctor:', error);

    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ success: false, message: 'Validation error', errors });
    }

    if (error.name === 'CastError') {
      return res.status(400).json({ success: false, message: 'Invalid doctor ID format' });
    }

    res.status(500).json({
      success: false,
      message: 'Failed to update doctor',
      error: error.message
    });
  }
};

// =============================================
// Delete Doctor
// =============================================
const deleteDoctor = async (req, res) => {
  try {
    const { id } = req.params;

    // 🆕 Client-scoped
    const filter = { _id: id };
    if (req.clientId) filter.clientId = req.clientId;

    const doctor = await Doctor.findOne(filter);
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found or you do not have access'
      });
    }

    await Doctor.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: 'Doctor deleted successfully'
    });

  } catch (error) {
    console.error('Error deleting doctor:', error);

    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid doctor ID format'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Failed to delete doctor',
      error: error.message
    });
  }
};

// =============================================
// Update Doctor Password (Bonus)
// =============================================
const updateDoctorPassword = async (req, res) => {
  try {
    const { id } = req.params;
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({
        success: false,
        message: 'Password is required'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long'
      });
    }

    // 🆕 Client-scoped
    const filter = { _id: id };
    if (req.clientId) filter.clientId = req.clientId;

    const doctor = await Doctor.findOne(filter);
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found or you do not have access'
      });
    }

    doctor.password = password;
    await doctor.save();

    res.status(200).json({
      success: true,
      message: 'Password updated successfully'
    });

  } catch (error) {
    console.error('Error updating password:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update password',
      error: error.message
    });
  }
};

// =============================================
// Get Doctor Statistics
// =============================================
const getDoctorStats = async (req, res) => {
  try {
    // 🆕 Client-scoped
    const baseFilter = {};
    if (req.clientId) baseFilter.clientId = req.clientId;

    const totalDoctors = await Doctor.countDocuments(baseFilter);
    const activeDoctors = await Doctor.countDocuments({ ...baseFilter, status: 'active' });
    const inactiveDoctors = await Doctor.countDocuments({ ...baseFilter, status: 'inactive' });

    const specializationStats = await Doctor.aggregate([
      { $match: baseFilter },   // 🆕
      { $group: { _id: '$specialization', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);

    res.status(200).json({
      success: true,
      message: 'Doctor statistics fetched successfully',
      data: {
        total: totalDoctors,
        active: activeDoctors,
        inactive: inactiveDoctors,
        bySpecialization: specializationStats
      }
    });

  } catch (error) {
    console.error('Error fetching doctor stats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch doctor statistics',
      error: error.message
    });
  }
};



// =============================================
// Doctor Login (GLOBAL — no client scoping, by email+password)
// =============================================
const doctorLogin = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
    }

    const doctor = await Doctor.findOne({ email });
    if (!doctor) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    if (doctor.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'Your account is not active. Please contact admin.'
      });
    }

    if (doctor.password !== password) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    const doctorResponse = doctor.toObject();
    delete doctorResponse.password;

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: doctorResponse,
    });

  } catch (error) {
    console.error('Error during doctor login:', error);

    res.status(500).json({
      success: false,
      message: 'Failed to login',
      error: error.message
    });
  }
};


module.exports = {
  addDoctor,
  getAllDoctors,
  getDoctorById,
  updateDoctor,
  deleteDoctor,
  updateDoctorPassword,
  getDoctorStats,
  doctorLogin,
  getAllDoctorsForOp
};