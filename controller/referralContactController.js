// // controllers/referralContactController.js
// const ReferralContact = require('../models/ReferralContact');
// const fs = require('fs');
// const path = require('path');


// // ==================== GET ALL ====================
// // GET /getallreferralcontacts?type=customer&page=1&limit=10&search=&status=All&month=YYYY-MM&tzOffset=-330
// // all=true -> export ke liye (max 5000)

// // =====================================================
// // REFERRAL CONTACT STATS CACHE
// // =====================================================

// let referralStatsCache = null;
// let referralStatsCacheTime = 0;
// let referralStatsPromise = null;

// const REFERRAL_STATS_CACHE_TTL = 30 * 1000;

// // Call this after create/update/delete/status changes
// const invalidateReferralStatsCache = () => {
//   referralStatsCache = null;
//   referralStatsCacheTime = 0;
// };

// // =====================================================
// // GET REFERRAL STATS
// // =====================================================

// const getReferralStats = async () => {
//   const now = Date.now();

//   if (
//     referralStatsCache &&
//     now - referralStatsCacheTime < REFERRAL_STATS_CACHE_TTL
//   ) {
//     return referralStatsCache;
//   }

//   if (referralStatsPromise) {
//     return referralStatsPromise;
//   }

//   referralStatsPromise = (async () => {
//     try {
//       const statsRows = await ReferralContact.aggregate([
//         {
//           $match: {
//             referralType: { $in: ['customer', 'doctor'] },
//           },
//         },
//         {
//           $group: {
//             _id: {
//               type: '$referralType',
//               status: '$status',
//             },
//             count: { $sum: 1 },
//           },
//         },
//       ]);

//       const byType = {
//         customer: { total: 0, active: 0, inactive: 0 },
//         doctor: { total: 0, active: 0, inactive: 0 },
//       };

//       for (const row of statsRows) {
//         const bucket = byType[row._id.type];

//         if (!bucket) continue;

//         bucket.total += row.count;

//         if (row._id.status === 'active') {
//           bucket.active += row.count;
//         } else if (row._id.status === 'inactive') {
//           bucket.inactive += row.count;
//         }
//       }

//       referralStatsCache = byType;
//       referralStatsCacheTime = Date.now();

//       return byType;
//     } finally {
//       referralStatsPromise = null;
//     }
//   })();

//   return referralStatsPromise;
// };


// // =====================================================
// // GET ALL REFERRAL CONTACTS
// // =====================================================

// const getAllReferralContacts = async (req, res) => {
//   const startTime = Date.now();

//   try {
//     const {
//       type = 'customer',
//       page = 1,
//       limit = 10,
//       search = '',
//       status = 'All',
//       month = '',
//       tzOffset = 0,
//       all = 'false',
//     } = req.query;

//     console.log('\n========== REFERRAL CONTACTS START ==========');

//     // =====================================================
//     // 1. VALIDATION
//     // =====================================================

//     if (!['customer', 'doctor'].includes(type)) {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid type',
//       });
//     }

//     if (
//       status !== 'All' &&
//       !['active', 'inactive'].includes(status)
//     ) {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid status',
//       });
//     }

//     // =====================================================
//     // 2. BUILD QUERY
//     // =====================================================

//     const query = {
//       referralType: type,
//     };

//     if (status !== 'All') {
//       query.status = status;
//     }

//     let hasExtraFilter = false;

//     // MONTH FILTER

//     if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
//       const [year, monthNumber] = month.split('-').map(Number);

//       const offset = (parseInt(tzOffset, 10) || 0) * 60000;

//       query.createdAt = {
//         $gte: new Date(
//           Date.UTC(year, monthNumber - 1, 1) + offset
//         ),
//         $lt: new Date(
//           Date.UTC(year, monthNumber, 1) + offset
//         ),
//       };

//       hasExtraFilter = true;
//     }

//     // SEARCH FILTER

//     const searchText = String(search).trim();

//     if (searchText) {
//       const escapedSearch = searchText
//         .slice(0, 100)
//         .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

//       const searchRegex = new RegExp(escapedSearch, 'i');

//       const searchFields =
//         type === 'doctor'
//           ? [
//               'doctorName',
//               'doctorPhone',
//               'doctorOrganization',
//               'doctorSpecialization',
//             ]
//           : [
//               'customerName',
//               'customerPhone',
//               'customerAddress',
//               'customerOrganization',
//             ];

//       query.$or = searchFields.map((field) => ({
//         [field]: searchRegex,
//       }));

//       hasExtraFilter = true;
//     }

//     // =====================================================
//     // 3. PAGINATION
//     // =====================================================

//     const exportAll = all === 'true';

//     const pageNum = exportAll
//       ? 1
//       : Math.max(1, parseInt(page, 10) || 1);

//     const limitNum = exportAll
//       ? 5000
//       : Math.min(
//           100,
//           Math.max(1, parseInt(limit, 10) || 10)
//         );

//     const skip = (pageNum - 1) * limitNum;

//     // =====================================================
//     // 4. PARALLEL DATABASE OPERATIONS
//     // =====================================================

//     const findStart = Date.now();

//     const [records, byType, countedTotal] = await Promise.all([

//       // RECORDS
//       (async () => {
//         const t = Date.now();

//         const result = await ReferralContact.find(
//           query,
//           {
//             __v: 0,
//           }
//         )
//           .sort({
//             createdAt: -1,
//             _id: -1,
//           })
//           .skip(skip)
//           .limit(limitNum)
//           .lean()
//           .exec();

//         console.log(
//           'REFERRAL FIND TIME:',
//           Date.now() - t,
//           'ms'
//         );

//         return result;
//       })(),

//       // STATS
//       (async () => {
//         const t = Date.now();

//         const result = await getReferralStats();

//         console.log(
//           'REFERRAL STATS TIME:',
//           Date.now() - t,
//           'ms'
//         );

//         return result;
//       })(),

//       // TOTAL COUNT
//       (async () => {
//         if (hasExtraFilter) {
//           const t = Date.now();

//           const result = await ReferralContact
//             .countDocuments(query)
//             .exec();

//           console.log(
//             'REFERRAL COUNT TIME:',
//             Date.now() - t,
//             'ms'
//           );

//           return result;
//         }

//         return null;
//       })(),

//     ]);

//     console.log(
//       'ALL DB OPERATIONS:',
//       Date.now() - findStart,
//       'ms'
//     );

//     // =====================================================
//     // 5. CALCULATE STATS
//     // =====================================================

//     const stats = byType[type];

//     const counts = {
//       customer: byType.customer.total,
//       doctor: byType.doctor.total,
//     };

//     const total = hasExtraFilter
//       ? countedTotal
//       : status === 'All'
//         ? stats.total
//         : stats[status];

//     // =====================================================
//     // 6. RESPONSE
//     // =====================================================

//     const response = {
//       success: true,
//       data: records,
//       stats,
//       counts,
//       pagination: {
//         page: pageNum,
//         limit: limitNum,
//         total,
//         totalPages: Math.max(
//           1,
//           Math.ceil(total / limitNum)
//         ),
//         returned: records.length,
//       },
//     };

//     console.log('TYPE:', type);
//     console.log('PAGE:', pageNum);
//     console.log('SKIP:', skip);
//     console.log('RECORDS:', records.length);

//     console.log(
//       'TOTAL RESPONSE TIME:',
//       Date.now() - startTime,
//       'ms'
//     );

//     console.log('========== REFERRAL CONTACTS END ==========\n');

//     return res.status(200).json(response);

//   } catch (error) {
//     console.error('GET REFERRAL CONTACTS ERROR:', error);

//     return res.status(500).json({
//       success: false,
//       message: error.message,
//     });
//   }
// };



// const getAllReferralContactsWithoutPagination = async (req, res) => {
//   try {
//     const {
//       type = "all",
//       search = "",
//       month = "",
//       tzOffset = 0,
//     } = req.query;

//     console.log("========== GET ALL REFERRAL CONTACTS ==========");
//     console.log("Type:", type);

//     // ---- Validation ----
//     // Status validation hata di kyunki ab hamesha 'active' hi fetch hoga
//     if (!["customer", "doctor", "all"].includes(type)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid type. Must be customer, doctor, or all",
//       });
//     }

//     // ---- Filters ----
//     let query = {};
    
//     // ✅ FIX: Hamesha sirf active data fetch karne ke liye force kiya
//     query.status = "active";

//     if (type !== "all") {
//       query.referralType = type;
//     }

//     // ---- Month Filter ----
//     if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
//       const [y, m] = month.split("-").map(Number);
//       const off = (parseInt(tzOffset, 10) || 0) * 60000;

//       query.createdAt = {
//         $gte: new Date(Date.UTC(y, m - 1, 1) + off),
//         $lt: new Date(Date.UTC(y, m, 1) + off),
//       };
//     }

//     // ---- Search Filter ----
//     const q = String(search).trim();
//     if (q) {
//       const rx = new RegExp(
//         q.slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
//         "i"
//       );

//       const fields =
//         type === "doctor"
//           ? ["doctorName", "doctorPhone", "doctorOrganization", "doctorSpecialization"]
//           : type === "customer"
//           ? ["customerName", "customerPhone", "customerAddress", "customerOrganization"]
//           : ["doctorName", "customerName"]; // "all" me dono me search karega

//       query.$or = fields.map((field) => ({
//         [field]: rx,
//       }));
//     }

//     // ---- Fetch All Records (No Pagination) ----
//     const records = await ReferralContact.find(query, { __v: 0 })
//       .sort({ createdAt: -1 })
//       .lean();

//     console.log("Total Active Records:", records.length);
//     console.log("========== REFERRAL CONTACTS SUCCESS ==========");

//     return res.status(200).json({
//       success: true,
//       data: records,
//     });

//   } catch (error) {
//     console.error("GET ALL REFERRAL CONTACTS ERROR:", error);
//     return res.status(500).json({
//       success: false,
//       message: error.message,
//     });
//   }
// };

// // ==================== GET BY ID ====================
// const getReferralContactById = async (req, res) => {
//   try {
//     const contact = await ReferralContact.findById(req.params.id);
//     if (!contact) {
//       return res.status(404).json({
//         success: false,
//         message: 'Referral contact not found'
//       });
//     }
//     res.status(200).json({
//       success: true,
//       data: contact
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };


// const QR_URL_PREFIX = '/uploads/paymentqr/';

// // ==================== HELPERS ====================
// const num = (v) => parseFloat(v) || 0;
// const unit = (v) => (v === '₹' ? '₹' : '%');

// // multipart me arrays string (JSON) banke aate hain
// const parseJson = (v, fallback = []) => {
//   if (Array.isArray(v)) return v;
//   if (typeof v === 'string' && v) {
//     try { const p = JSON.parse(v); return Array.isArray(p) ? p : fallback; } catch { return fallback; }
//   }
//   return fallback;
// };

// // Purani QR file disk se hatao (sirf apne folder ki)
// const removeQrFile = (p) => {
//   if (p && typeof p === 'string' && p.startsWith(QR_URL_PREFIX)) {
//     fs.unlink(path.join(__dirname, '..', p), () => {});
//   }
// };

// const DISCOUNT_DEFS = [
//   ['discountFees', 'discountFeesType', 'Fees Discount'],
//   ['discountLab', 'discountLabType', 'Lab Discount'],
//   ['discountPharmacy', 'discountPharmacyType', 'Pharmacy Discount'],
// ];
// const DISCOUNT_OFFER_NAMES = DISCOUNT_DEFS.map((d) => d[2]);

// const cleanOffers = (arr) =>
//   (Array.isArray(arr) ? arr : [])
//     .filter((o) => o && o.offerName && o.offerAmount !== undefined)
//     .map((o) => ({
//       offerName: String(o.offerName).trim(),
//       offerAmount: Number(o.offerAmount) || 0,
//       offerUnit: o.offerUnit === '%' ? '%' : '₹',
//     }));

// const addDiscountOffers = (offers, body) => {
//   DISCOUNT_DEFS.forEach(([k, t, name]) => {
//     const v = num(body[k]);
//     if (v > 0) offers.push({ offerName: name, offerAmount: v, offerUnit: unit(body[t]) });
//   });
//   return offers;
// };

// const cleanServices = (arr) =>
//   (Array.isArray(arr) ? arr : [])
//     .filter((s) => s && s.name)
//     .map((s) => ({ name: String(s.name).trim(), price: Number(s.price) || 0 }));

// // ==================== WHATSAPP (background — response ko block nahi karta) ====================
// const sendWelcomeWhatsApp = async (contact) => {
//   const authKey = process.env.MSG91_AUTH_KEY;
//   if (!authKey) { console.log('⏭️ MSG91_AUTH_KEY not set — skipping WhatsApp'); return; }

//   const isDoctor = contact.referralType === 'doctor';
//   const targetPhone = isDoctor ? contact.doctorPhone : contact.customerPhone;
//   const targetName = (isDoctor ? contact.doctorName : contact.customerName) || (isDoctor ? 'Doctor' : 'Partner');
//   if (!targetPhone) { console.log('⏭️ No valid phone — skipping WhatsApp'); return; }

//   let formatted = String(targetPhone);
//   if (!formatted.startsWith('+')) formatted = formatted.length === 10 ? `+91${formatted}` : `+${formatted}`;
//   const phoneWithoutPlus = formatted.replace('+', '');

//   const payload = {
//     integrated_number: '919010480101',
//     content_type: 'template',
//     payload: {
//       messaging_product: 'whatsapp',
//       type: 'template',
//       template: {
//         name: 'referral_welcome_thank_you',
//         language: { code: 'en', policy: 'deterministic' },
//         namespace: '05d629cc_9685_4f7f_b57e_b6cbe3793879',
//         to_and_components: [{ to: [phoneWithoutPlus], components: { body_1: { type: 'text', value: targetName } } }],
//       },
//     },
//   };

//   console.log(`📤 Sending Referral Welcome WhatsApp to: ${phoneWithoutPlus} (${targetName})`);
//   const r = await axios.post('https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/', payload, {
//     headers: { 'Content-Type': 'application/json', authkey: authKey },
//   });
//   console.log('✅ Referral Welcome WhatsApp sent:', r.data);
// };

// // ==================== ADD ====================
// const addReferralContact = async (req, res) => {
//   try {
//     const b = req.body;

//     const offers = addDiscountOffers(cleanOffers(parseJson(b.offers)), b);
//     const services = cleanServices(parseJson(b.services));

//     const totalCommission =
//       num(b.serviceCommission) + num(b.pharmacyCommission) + num(b.labCommission) + num(b.feesCommission);

//     const finalOnboardDate = b.onboardDate || b.referralDate || '';

//     // Multer ne file save ki -> sirf chhota path DB me
//     const paymentQrImage = req.file ? `${QR_URL_PREFIX}${req.file.filename}` : '';

//     const contact = new ReferralContact({
//       referralType: b.referralType,
//       customerName: b.customerName,
//       customerPhone: b.customerPhone,
//       customerAddress: b.customerAddress,
//       customerOrganization: b.customerOrganization || '',
//       doctorName: b.doctorName,
//       doctorOrganization: b.doctorOrganization,
//       doctorPhone: b.doctorPhone,
//       doctorSpecialization: b.doctorSpecialization,
//       doctorAddress: b.doctorAddress || '',

//       serviceCommission: num(b.serviceCommission),
//       serviceCommissionType: unit(b.serviceCommissionType),
//       pharmacyCommission: num(b.pharmacyCommission),
//       pharmacyCommissionType: unit(b.pharmacyCommissionType),
//       labCommission: num(b.labCommission),
//       labCommissionType: unit(b.labCommissionType),
//       feesCommission: num(b.feesCommission),
//       feesCommissionType: unit(b.feesCommissionType),
//       totalCommission,

//       consultationFee: num(b.consultationFee),
//       services,
//       onboardDate: finalOnboardDate,
//       referralDate: b.referralDate || finalOnboardDate,
//       referralNotes: b.referralNotes,

//       // discounts offers array me store hote hain
//       discountFees: 0, discountFeesType: '%',
//       discountLab: 0, discountLabType: '%',
//       discountPharmacy: 0, discountPharmacyType: '%',
//       offers,

//       paymentQrImage,
//       status: b.status,
//     });

//     try {
//       await contact.save();
//     } catch (saveErr) {
//       if (req.file) removeQrFile(paymentQrImage); // save fail -> orphan file mat chhodo
//       throw saveErr;
//     }

//     // WhatsApp background me — user ko wait nahi karna
//     sendWelcomeWhatsApp(contact).catch((e) =>
//       console.error('❌ Referral Welcome WhatsApp Error (ignored):', e.response?.data || e.message)
//     );

//     res.status(201).json({ success: true, data: contact });
//   } catch (error) {
//     console.error('addReferralContact error:', error);
//     res.status(500).json({ success: false, message: error.message });
//   }
// };

// const updateReferralContact = async (req, res) => {
//   try {
//     const b = req.body;
//     const doc = await ReferralContact.findById(req.params.id);
//     if (!doc) {
//       if (req.file) removeQrFile(`${QR_URL_PREFIX}${req.file.filename}`);
//       return res.status(404).json({ success: false, message: 'Referral contact not found' });
//     }

//     // ---- Text fields ----
//     [
//       'customerName', 'customerPhone', 'customerAddress', 'customerOrganization',
//       'doctorName', 'doctorOrganization', 'doctorPhone', 'doctorSpecialization', 'doctorAddress',
//       'onboardDate', 'referralDate', 'referralNotes',
//     ].forEach((k) => { if (b[k] !== undefined) doc[k] = String(b[k]); });

//     if (b.status !== undefined) {
//       if (!['active', 'inactive'].includes(b.status)) {
//         return res.status(400).json({ success: false, message: 'Invalid status' });
//       }
//       doc.status = b.status;
//     }

//     // ---- Commissions ----
//     const COMM = ['serviceCommission', 'pharmacyCommission', 'labCommission', 'feesCommission'];
//     let commissionTouched = false;
//     COMM.forEach((k) => {
//       if (b[k] !== undefined) { doc[k] = num(b[k]); commissionTouched = true; }
//       if (b[`${k}Type`] !== undefined) doc[`${k}Type`] = unit(b[`${k}Type`]);
//     });
//     if (commissionTouched) {
//       doc.totalCommission = COMM.reduce((sum, k) => sum + (doc[k] || 0), 0);
//     }

//     if (b.consultationFee !== undefined) doc.consultationFee = num(b.consultationFee);
//     if (b.services !== undefined) doc.services = cleanServices(parseJson(b.services));

//     // ---- Offers / Discounts ----
//     const discountTouched = DISCOUNT_DEFS.some(([k, t]) => b[k] !== undefined || b[t] !== undefined);
//     if (discountTouched) {
//       const base = b.offers !== undefined ? parseJson(b.offers) : doc.offers.map((o) => o.toObject ? o.toObject() : o);
//       const keep = cleanOffers(base).filter((o) => !DISCOUNT_OFFER_NAMES.includes(o.offerName));
//       doc.offers = addDiscountOffers(keep, b);
//       doc.discountFees = 0; doc.discountFeesType = '%';
//       doc.discountLab = 0; doc.discountLabType = '%';
//       doc.discountPharmacy = 0; doc.discountPharmacyType = '%';
//     } else if (b.offers !== undefined) {
//       doc.offers = cleanOffers(parseJson(b.offers));
//     }

//     // ---- Payment QR (file) ----
//     const oldQr = doc.paymentQrImage;
//     let qrChanged = false;
//     if (req.file) {
//       doc.paymentQrImage = `${QR_URL_PREFIX}${req.file.filename}`;
//       qrChanged = true;
//     } else if (b.removePaymentQr === 'true') {
//       doc.paymentQrImage = '';
//       qrChanged = true;
//     }
//     // NOTE: body ka paymentQrImage text kabhi use nahi hota (base64 DB me nahi jaana)

//     try {
//       await doc.save();
//     } catch (saveErr) {
//       if (req.file) removeQrFile(`${QR_URL_PREFIX}${req.file.filename}`);
//       throw saveErr;
//     }
//     if (qrChanged) removeQrFile(oldQr); // save ke baad hi purani file hatao

//     res.status(200).json({ success: true, data: doc });
//   } catch (error) {
//     console.error('updateReferralContact error:', error);
//     res.status(500).json({ success: false, message: error.message });
//   }
// };
// // ==================== DELETE ====================
// const deleteReferralContact = async (req, res) => {
//   try {
//     const contact = await ReferralContact.findByIdAndDelete(req.params.id);
//     if (!contact) {
//       return res.status(404).json({
//         success: false,
//         message: 'Referral contact not found'
//       });
//     }
//     res.status(200).json({
//       success: true,
//       message: 'Referral contact deleted successfully'
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };





// const addOffer = async (req, res) => {
//   try {
//     const { offerName, offerAmount } = req.body;

//     if (!offerName || offerAmount === undefined) {
//       return res.status(400).json({
//         success: false,
//         message: "offerName and offerAmount are required"
//       });
//     }

//     const referral = await ReferralContact.findById(req.params.id);
//     if (!referral) {
//       return res.status(404).json({ success: false, message: "Referral not found" });
//     }

//     referral.offers.push({
//       offerName: String(offerName).trim(),
//       offerAmount: Number(offerAmount)
//     });

//     await referral.save();
//     res.json({ success: true, data: referral });
//   } catch (err) {
//     res.status(500).json({ success: false, message: err.message });
//   }
// };

// // @desc    Update existing offer
// // @route   PUT /api/referralcontacts/updateoffer/:id/:offerId
// const updateOffer = async (req, res) => {
//   try {
//     const { offerName, offerAmount } = req.body;
//     const { id, offerId } = req.params;

//     const referral = await ReferralContact.findById(id);
//     if (!referral) {
//       return res.status(404).json({ success: false, message: "Referral not found" });
//     }

//     const offer = referral.offers.id(offerId);
//     if (!offer) {
//       return res.status(404).json({ success: false, message: "Offer not found" });
//     }

//     offer.offerName = String(offerName).trim();
//     offer.offerAmount = Number(offerAmount);

//     await referral.save();
//     res.json({ success: true, data: referral });
//   } catch (err) {
//     res.status(500).json({ success: false, message: err.message });
//   }
// };

// // @desc    Delete offer
// // @route   DELETE /api/referralcontacts/deleteoffer/:id/:offerId
// const deleteOffer = async (req, res) => {
//   try {
//     const { id, offerId } = req.params;

//     const referral = await ReferralContact.findById(id);
//     if (!referral) {
//       return res.status(404).json({ success: false, message: "Referral not found" });
//     }

//     const offer = referral.offers.id(offerId);
//     if (!offer) {
//       return res.status(404).json({ success: false, message: "Offer not found" });
//     }

//     offer.deleteOne();
//     await referral.save();

//     res.json({ success: true, data: referral });
//   } catch (err) {
//     res.status(500).json({ success: false, message: err.message });
//   }
// };


// module.exports = {
//   getAllReferralContacts,
//   getReferralContactById,
//   addReferralContact,
//   updateReferralContact,
//   deleteReferralContact,
//   addOffer,
//   updateOffer,
//   deleteOffer,
//   getAllReferralContactsWithoutPagination
// };






// // controllers/referralContactController.js
// const ReferralContact = require('../models/ReferralContact');
// const fs = require('fs');
// const path = require('path');


// // ==================== GET ALL ====================
// // GET /getallreferralcontacts?type=customer&page=1&limit=10&search=&status=All&month=YYYY-MM&tzOffset=-330
// // all=true -> export ke liye (max 5000)

// // =====================================================
// // REFERRAL CONTACT STATS CACHE
// // =====================================================

// let referralStatsCache = null;
// let referralStatsCacheTime = 0;
// let referralStatsPromise = null;

// const REFERRAL_STATS_CACHE_TTL = 30 * 1000;

// // Call this after create/update/delete/status changes
// const invalidateReferralStatsCache = () => {
//   referralStatsCache = null;
//   referralStatsCacheTime = 0;
// };

// // =====================================================
// // GET REFERRAL STATS
// // =====================================================

// const getReferralStats = async () => {
//   const now = Date.now();

//   if (
//     referralStatsCache &&
//     now - referralStatsCacheTime < REFERRAL_STATS_CACHE_TTL
//   ) {
//     return referralStatsCache;
//   }

//   if (referralStatsPromise) {
//     return referralStatsPromise;
//   }

//   referralStatsPromise = (async () => {
//     try {
//       const statsRows = await ReferralContact.aggregate([
//         {
//           $match: {
//             referralType: { $in: ['customer', 'doctor'] },
//           },
//         },
//         {
//           $group: {
//             _id: {
//               type: '$referralType',
//               status: '$status',
//             },
//             count: { $sum: 1 },
//           },
//         },
//       ]);

//       const byType = {
//         customer: { total: 0, active: 0, inactive: 0 },
//         doctor: { total: 0, active: 0, inactive: 0 },
//       };

//       for (const row of statsRows) {
//         const bucket = byType[row._id.type];

//         if (!bucket) continue;

//         bucket.total += row.count;

//         if (row._id.status === 'active') {
//           bucket.active += row.count;
//         } else if (row._id.status === 'inactive') {
//           bucket.inactive += row.count;
//         }
//       }

//       referralStatsCache = byType;
//       referralStatsCacheTime = Date.now();

//       return byType;
//     } finally {
//       referralStatsPromise = null;
//     }
//   })();

//   return referralStatsPromise;
// };


// // =====================================================
// // GET ALL REFERRAL CONTACTS
// // =====================================================

// const getAllReferralContacts = async (req, res) => {
//   const startTime = Date.now();

//   try {
//     const {
//       type = 'customer',
//       page = 1,
//       limit = 10,
//       search = '',
//       status = 'All',
//       month = '',
//       tzOffset = 0,
//       all = 'false',
//     } = req.query;

//     console.log('\n========== REFERRAL CONTACTS START ==========');

//     // =====================================================
//     // 1. VALIDATION
//     // =====================================================

//     if (!['customer', 'doctor'].includes(type)) {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid type',
//       });
//     }

//     if (
//       status !== 'All' &&
//       !['active', 'inactive'].includes(status)
//     ) {
//       return res.status(400).json({
//         success: false,
//         message: 'Invalid status',
//       });
//     }

//     // =====================================================
//     // 2. BUILD QUERY
//     // =====================================================

//     const query = {
//       referralType: type,
//     };

//     if (status !== 'All') {
//       query.status = status;
//     }

//     let hasExtraFilter = false;

//     // MONTH FILTER

//     if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
//       const [year, monthNumber] = month.split('-').map(Number);

//       const offset = (parseInt(tzOffset, 10) || 0) * 60000;

//       query.createdAt = {
//         $gte: new Date(
//           Date.UTC(year, monthNumber - 1, 1) + offset
//         ),
//         $lt: new Date(
//           Date.UTC(year, monthNumber, 1) + offset
//         ),
//       };

//       hasExtraFilter = true;
//     }

//     // SEARCH FILTER

//     const searchText = String(search).trim();

//     if (searchText) {
//       const escapedSearch = searchText
//         .slice(0, 100)
//         .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

//       const searchRegex = new RegExp(escapedSearch, 'i');

//       const searchFields =
//         type === 'doctor'
//           ? [
//               'doctorName',
//               'doctorPhone',
//               'doctorOrganization',
//               'doctorSpecialization',
//             ]
//           : [
//               'customerName',
//               'customerPhone',
//               'customerAddress',
//               'customerOrganization',
//             ];

//       query.$or = searchFields.map((field) => ({
//         [field]: searchRegex,
//       }));

//       hasExtraFilter = true;
//     }

//     // =====================================================
//     // 3. PAGINATION
//     // =====================================================

//     const exportAll = all === 'true';

//     const pageNum = exportAll
//       ? 1
//       : Math.max(1, parseInt(page, 10) || 1);

//     const limitNum = exportAll
//       ? 5000
//       : Math.min(
//           100,
//           Math.max(1, parseInt(limit, 10) || 10)
//         );

//     const skip = (pageNum - 1) * limitNum;

//     // =====================================================
//     // 4. PARALLEL DATABASE OPERATIONS
//     // =====================================================

//     const findStart = Date.now();

//     const [records, byType, countedTotal] = await Promise.all([

//       // RECORDS
//       (async () => {
//         const t = Date.now();

//         const result = await ReferralContact.find(
//           query,
//           {
//             __v: 0,
//           }
//         )
//           .sort({
//             createdAt: -1,
//             _id: -1,
//           })
//           .skip(skip)
//           .limit(limitNum)
//           .lean()
//           .exec();

//         console.log(
//           'REFERRAL FIND TIME:',
//           Date.now() - t,
//           'ms'
//         );

//         return result;
//       })(),

//       // STATS
//       (async () => {
//         const t = Date.now();

//         const result = await getReferralStats();

//         console.log(
//           'REFERRAL STATS TIME:',
//           Date.now() - t,
//           'ms'
//         );

//         return result;
//       })(),

//       // TOTAL COUNT
//       (async () => {
//         if (hasExtraFilter) {
//           const t = Date.now();

//           const result = await ReferralContact
//             .countDocuments(query)
//             .exec();

//           console.log(
//             'REFERRAL COUNT TIME:',
//             Date.now() - t,
//             'ms'
//           );

//           return result;
//         }

//         return null;
//       })(),

//     ]);

//     console.log(
//       'ALL DB OPERATIONS:',
//       Date.now() - findStart,
//       'ms'
//     );

//     // =====================================================
//     // 5. CALCULATE STATS
//     // =====================================================

//     const stats = byType[type];

//     const counts = {
//       customer: byType.customer.total,
//       doctor: byType.doctor.total,
//     };

//     const total = hasExtraFilter
//       ? countedTotal
//       : status === 'All'
//         ? stats.total
//         : stats[status];

//     // =====================================================
//     // 6. RESPONSE
//     // =====================================================

//     const response = {
//       success: true,
//       data: records,
//       stats,
//       counts,
//       pagination: {
//         page: pageNum,
//         limit: limitNum,
//         total,
//         totalPages: Math.max(
//           1,
//           Math.ceil(total / limitNum)
//         ),
//         returned: records.length,
//       },
//     };

//     console.log('TYPE:', type);
//     console.log('PAGE:', pageNum);
//     console.log('SKIP:', skip);
//     console.log('RECORDS:', records.length);

//     console.log(
//       'TOTAL RESPONSE TIME:',
//       Date.now() - startTime,
//       'ms'
//     );

//     console.log('========== REFERRAL CONTACTS END ==========\n');

//     return res.status(200).json(response);

//   } catch (error) {
//     console.error('GET REFERRAL CONTACTS ERROR:', error);

//     return res.status(500).json({
//       success: false,
//       message: error.message,
//     });
//   }
// };



// const getAllReferralContactsWithoutPagination = async (req, res) => {
//   try {
//     const {
//       type = "all",
//       search = "",
//       month = "",
//       tzOffset = 0,
//     } = req.query;

//     console.log("========== GET ALL REFERRAL CONTACTS ==========");
//     console.log("Type:", type);

//     // ---- Validation ----
//     // Status validation hata di kyunki ab hamesha 'active' hi fetch hoga
//     if (!["customer", "doctor", "all"].includes(type)) {
//       return res.status(400).json({
//         success: false,
//         message: "Invalid type. Must be customer, doctor, or all",
//       });
//     }

//     // ---- Filters ----
//     let query = {};
    
//     // ✅ FIX: Hamesha sirf active data fetch karne ke liye force kiya
//     query.status = "active";

//     if (type !== "all") {
//       query.referralType = type;
//     }

//     // ---- Month Filter ----
//     if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
//       const [y, m] = month.split("-").map(Number);
//       const off = (parseInt(tzOffset, 10) || 0) * 60000;

//       query.createdAt = {
//         $gte: new Date(Date.UTC(y, m - 1, 1) + off),
//         $lt: new Date(Date.UTC(y, m, 1) + off),
//       };
//     }

//     // ---- Search Filter ----
//     const q = String(search).trim();
//     if (q) {
//       const rx = new RegExp(
//         q.slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
//         "i"
//       );

//       const fields =
//         type === "doctor"
//           ? ["doctorName", "doctorPhone", "doctorOrganization", "doctorSpecialization"]
//           : type === "customer"
//           ? ["customerName", "customerPhone", "customerAddress", "customerOrganization"]
//           : ["doctorName", "customerName"]; // "all" me dono me search karega

//       query.$or = fields.map((field) => ({
//         [field]: rx,
//       }));
//     }

//     // ---- Fetch All Records (No Pagination) ----
//     const records = await ReferralContact.find(query, { __v: 0 })
//       .sort({ createdAt: -1 })
//       .lean();

//     console.log("Total Active Records:", records.length);
//     console.log("========== REFERRAL CONTACTS SUCCESS ==========");

//     return res.status(200).json({
//       success: true,
//       data: records,
//     });

//   } catch (error) {
//     console.error("GET ALL REFERRAL CONTACTS ERROR:", error);
//     return res.status(500).json({
//       success: false,
//       message: error.message,
//     });
//   }
// };

// // ==================== GET BY ID ====================
// const getReferralContactById = async (req, res) => {
//   try {
//     const contact = await ReferralContact.findById(req.params.id);
//     if (!contact) {
//       return res.status(404).json({
//         success: false,
//         message: 'Referral contact not found'
//       });
//     }
//     res.status(200).json({
//       success: true,
//       data: contact
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };


// const QR_URL_PREFIX = '/uploads/paymentqr/';

// // ==================== HELPERS ====================
// const num = (v) => parseFloat(v) || 0;
// const unit = (v) => (v === '₹' ? '₹' : '%');

// // multipart me arrays string (JSON) banke aate hain
// const parseJson = (v, fallback = []) => {
//   if (Array.isArray(v)) return v;
//   if (typeof v === 'string' && v) {
//     try { const p = JSON.parse(v); return Array.isArray(p) ? p : fallback; } catch { return fallback; }
//   }
//   return fallback;
// };

// // Purani QR file disk se hatao (sirf apne folder ki)
// const removeQrFile = (p) => {
//   if (p && typeof p === 'string' && p.startsWith(QR_URL_PREFIX)) {
//     fs.unlink(path.join(__dirname, '..', p), () => {});
//   }
// };

// const DISCOUNT_DEFS = [
//   ['discountFees', 'discountFeesType', 'Fees Discount'],
//   ['discountLab', 'discountLabType', 'Lab Discount'],
//   ['discountPharmacy', 'discountPharmacyType', 'Pharmacy Discount'],
// ];
// const DISCOUNT_OFFER_NAMES = DISCOUNT_DEFS.map((d) => d[2]);

// const cleanOffers = (arr) =>
//   (Array.isArray(arr) ? arr : [])
//     .filter((o) => o && o.offerName && o.offerAmount !== undefined)
//     .map((o) => ({
//       offerName: String(o.offerName).trim(),
//       offerAmount: Number(o.offerAmount) || 0,
//       offerUnit: o.offerUnit === '%' ? '%' : '₹',
//     }));

// const addDiscountOffers = (offers, body) => {
//   DISCOUNT_DEFS.forEach(([k, t, name]) => {
//     const v = num(body[k]);
//     if (v > 0) offers.push({ offerName: name, offerAmount: v, offerUnit: unit(body[t]) });
//   });
//   return offers;
// };

// const cleanServices = (arr) =>
//   (Array.isArray(arr) ? arr : [])
//     .filter((s) => s && s.name)
//     .map((s) => ({ name: String(s.name).trim(), price: Number(s.price) || 0 }));

// // ==================== WHATSAPP (background — response ko block nahi karta) ====================
// const sendWelcomeWhatsApp = async (contact) => {
//   const authKey = process.env.MSG91_AUTH_KEY;
//   if (!authKey) { console.log('⏭️ MSG91_AUTH_KEY not set — skipping WhatsApp'); return; }

//   const isDoctor = contact.referralType === 'doctor';
//   const targetPhone = isDoctor ? contact.doctorPhone : contact.customerPhone;
//   const targetName = (isDoctor ? contact.doctorName : contact.customerName) || (isDoctor ? 'Doctor' : 'Partner');
//   if (!targetPhone) { console.log('⏭️ No valid phone — skipping WhatsApp'); return; }

//   let formatted = String(targetPhone);
//   if (!formatted.startsWith('+')) formatted = formatted.length === 10 ? `+91${formatted}` : `+${formatted}`;
//   const phoneWithoutPlus = formatted.replace('+', '');

//   const payload = {
//     integrated_number: '919010480101',
//     content_type: 'template',
//     payload: {
//       messaging_product: 'whatsapp',
//       type: 'template',
//       template: {
//         name: 'referral_welcome_thank_you',
//         language: { code: 'en', policy: 'deterministic' },
//         namespace: '05d629cc_9685_4f7f_b57e_b6cbe3793879',
//         to_and_components: [{ to: [phoneWithoutPlus], components: { body_1: { type: 'text', value: targetName } } }],
//       },
//     },
//   };

//   console.log(`📤 Sending Referral Welcome WhatsApp to: ${phoneWithoutPlus} (${targetName})`);
//   const r = await axios.post('https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/', payload, {
//     headers: { 'Content-Type': 'application/json', authkey: authKey },
//   });
//   console.log('✅ Referral Welcome WhatsApp sent:', r.data);
// };

// // ==================== ADD ====================
// const addReferralContact = async (req, res) => {
//   try {
//     const b = req.body;

//     const offers = addDiscountOffers(cleanOffers(parseJson(b.offers)), b);
//     const services = cleanServices(parseJson(b.services));

//     const totalCommission =
//       num(b.serviceCommission) + num(b.pharmacyCommission) + num(b.labCommission) + num(b.feesCommission);

//     const finalOnboardDate = b.onboardDate || b.referralDate || '';

//     // Multer ne file save ki -> sirf chhota path DB me
//     const paymentQrImage = req.file ? `${QR_URL_PREFIX}${req.file.filename}` : '';

//     const contact = new ReferralContact({
//       referralType: b.referralType,
//       customerName: b.customerName,
//       customerPhone: b.customerPhone,
//       customerAddress: b.customerAddress,
//       customerOrganization: b.customerOrganization || '',
//       doctorName: b.doctorName,
//       doctorOrganization: b.doctorOrganization,
//       doctorPhone: b.doctorPhone,
//       doctorSpecialization: b.doctorSpecialization,
//       doctorAddress: b.doctorAddress || '',

//       serviceCommission: num(b.serviceCommission),
//       serviceCommissionType: unit(b.serviceCommissionType),
//       pharmacyCommission: num(b.pharmacyCommission),
//       pharmacyCommissionType: unit(b.pharmacyCommissionType),
//       labCommission: num(b.labCommission),
//       labCommissionType: unit(b.labCommissionType),
//       feesCommission: num(b.feesCommission),
//       feesCommissionType: unit(b.feesCommissionType),
//       totalCommission,

//       consultationFee: num(b.consultationFee),
//       services,
//       onboardDate: finalOnboardDate,
//       referralDate: b.referralDate || finalOnboardDate,
//       referralNotes: b.referralNotes,

//       // discounts offers array me store hote hain
//       discountFees: 0, discountFeesType: '%',
//       discountLab: 0, discountLabType: '%',
//       discountPharmacy: 0, discountPharmacyType: '%',
//       offers,

//       paymentQrImage,
//       status: b.status,
//     });

//     try {
//       await contact.save();
//     } catch (saveErr) {
//       if (req.file) removeQrFile(paymentQrImage); // save fail -> orphan file mat chhodo
//       throw saveErr;
//     }

//     // WhatsApp background me — user ko wait nahi karna
//     sendWelcomeWhatsApp(contact).catch((e) =>
//       console.error('❌ Referral Welcome WhatsApp Error (ignored):', e.response?.data || e.message)
//     );

//     res.status(201).json({ success: true, data: contact });
//   } catch (error) {
//     console.error('addReferralContact error:', error);
//     res.status(500).json({ success: false, message: error.message });
//   }
// };

// const updateReferralContact = async (req, res) => {
//   try {
//     const b = req.body;
//     const doc = await ReferralContact.findById(req.params.id);
//     if (!doc) {
//       if (req.file) removeQrFile(`${QR_URL_PREFIX}${req.file.filename}`);
//       return res.status(404).json({ success: false, message: 'Referral contact not found' });
//     }

//     // ---- Text fields ----
//     [
//       'customerName', 'customerPhone', 'customerAddress', 'customerOrganization',
//       'doctorName', 'doctorOrganization', 'doctorPhone', 'doctorSpecialization', 'doctorAddress',
//       'onboardDate', 'referralDate', 'referralNotes',
//     ].forEach((k) => { if (b[k] !== undefined) doc[k] = String(b[k]); });

//     if (b.status !== undefined) {
//       if (!['active', 'inactive'].includes(b.status)) {
//         return res.status(400).json({ success: false, message: 'Invalid status' });
//       }
//       doc.status = b.status;
//     }

//     // ---- Commissions ----
//     const COMM = ['serviceCommission', 'pharmacyCommission', 'labCommission', 'feesCommission'];
//     let commissionTouched = false;
//     COMM.forEach((k) => {
//       if (b[k] !== undefined) { doc[k] = num(b[k]); commissionTouched = true; }
//       if (b[`${k}Type`] !== undefined) doc[`${k}Type`] = unit(b[`${k}Type`]);
//     });
//     if (commissionTouched) {
//       doc.totalCommission = COMM.reduce((sum, k) => sum + (doc[k] || 0), 0);
//     }

//     if (b.consultationFee !== undefined) doc.consultationFee = num(b.consultationFee);
//     if (b.services !== undefined) doc.services = cleanServices(parseJson(b.services));

//     // ---- Offers / Discounts ----
//     const discountTouched = DISCOUNT_DEFS.some(([k, t]) => b[k] !== undefined || b[t] !== undefined);
//     if (discountTouched) {
//       const base = b.offers !== undefined ? parseJson(b.offers) : doc.offers.map((o) => o.toObject ? o.toObject() : o);
//       const keep = cleanOffers(base).filter((o) => !DISCOUNT_OFFER_NAMES.includes(o.offerName));
//       doc.offers = addDiscountOffers(keep, b);
//       doc.discountFees = 0; doc.discountFeesType = '%';
//       doc.discountLab = 0; doc.discountLabType = '%';
//       doc.discountPharmacy = 0; doc.discountPharmacyType = '%';
//     } else if (b.offers !== undefined) {
//       doc.offers = cleanOffers(parseJson(b.offers));
//     }

//     // ---- Payment QR (file) ----
//     const oldQr = doc.paymentQrImage;
//     let qrChanged = false;
//     if (req.file) {
//       doc.paymentQrImage = `${QR_URL_PREFIX}${req.file.filename}`;
//       qrChanged = true;
//     } else if (b.removePaymentQr === 'true') {
//       doc.paymentQrImage = '';
//       qrChanged = true;
//     }
//     // NOTE: body ka paymentQrImage text kabhi use nahi hota (base64 DB me nahi jaana)

//     try {
//       await doc.save();
//     } catch (saveErr) {
//       if (req.file) removeQrFile(`${QR_URL_PREFIX}${req.file.filename}`);
//       throw saveErr;
//     }
//     if (qrChanged) removeQrFile(oldQr); // save ke baad hi purani file hatao

//     res.status(200).json({ success: true, data: doc });
//   } catch (error) {
//     console.error('updateReferralContact error:', error);
//     res.status(500).json({ success: false, message: error.message });
//   }
// };
// // ==================== DELETE ====================
// const deleteReferralContact = async (req, res) => {
//   try {
//     const contact = await ReferralContact.findByIdAndDelete(req.params.id);
//     if (!contact) {
//       return res.status(404).json({
//         success: false,
//         message: 'Referral contact not found'
//       });
//     }
//     res.status(200).json({
//       success: true,
//       message: 'Referral contact deleted successfully'
//     });
//   } catch (error) {
//     res.status(500).json({
//       success: false,
//       message: error.message
//     });
//   }
// };





// const addOffer = async (req, res) => {
//   try {
//     const { offerName, offerAmount } = req.body;

//     if (!offerName || offerAmount === undefined) {
//       return res.status(400).json({
//         success: false,
//         message: "offerName and offerAmount are required"
//       });
//     }

//     const referral = await ReferralContact.findById(req.params.id);
//     if (!referral) {
//       return res.status(404).json({ success: false, message: "Referral not found" });
//     }

//     referral.offers.push({
//       offerName: String(offerName).trim(),
//       offerAmount: Number(offerAmount)
//     });

//     await referral.save();
//     res.json({ success: true, data: referral });
//   } catch (err) {
//     res.status(500).json({ success: false, message: err.message });
//   }
// };

// // @desc    Update existing offer
// // @route   PUT /api/referralcontacts/updateoffer/:id/:offerId
// const updateOffer = async (req, res) => {
//   try {
//     const { offerName, offerAmount } = req.body;
//     const { id, offerId } = req.params;

//     const referral = await ReferralContact.findById(id);
//     if (!referral) {
//       return res.status(404).json({ success: false, message: "Referral not found" });
//     }

//     const offer = referral.offers.id(offerId);
//     if (!offer) {
//       return res.status(404).json({ success: false, message: "Offer not found" });
//     }

//     offer.offerName = String(offerName).trim();
//     offer.offerAmount = Number(offerAmount);

//     await referral.save();
//     res.json({ success: true, data: referral });
//   } catch (err) {
//     res.status(500).json({ success: false, message: err.message });
//   }
// };

// // @desc    Delete offer
// // @route   DELETE /api/referralcontacts/deleteoffer/:id/:offerId
// const deleteOffer = async (req, res) => {
//   try {
//     const { id, offerId } = req.params;

//     const referral = await ReferralContact.findById(id);
//     if (!referral) {
//       return res.status(404).json({ success: false, message: "Referral not found" });
//     }

//     const offer = referral.offers.id(offerId);
//     if (!offer) {
//       return res.status(404).json({ success: false, message: "Offer not found" });
//     }

//     offer.deleteOne();
//     await referral.save();

//     res.json({ success: true, data: referral });
//   } catch (err) {
//     res.status(500).json({ success: false, message: err.message });
//   }
// };


// module.exports = {
//   getAllReferralContacts,
//   getReferralContactById,
//   addReferralContact,
//   updateReferralContact,
//   deleteReferralContact,
//   addOffer,
//   updateOffer,
//   deleteOffer,
//   getAllReferralContactsWithoutPagination
// };






// controllers/referralContactController.js
const ReferralContact = require('../models/ReferralContact');
const fs = require('fs');
const path = require('path');
const axios = require('axios');

// =====================================================
// HELPER — resolve clientId from every source, fail-closed
// =====================================================
const resolveClientId = (req) =>
  req.clientId ||
  req.user?.clientId ||
  req.headers['x-client-id'] ||
  req.query.clientId ||
  req.body?.clientId ||
  '';

const requireClientId = (req, res) => {
  const clientId = String(resolveClientId(req)).trim();
  if (!clientId) {
    res.status(401).json({
      success: false,
      message: 'Client ID is required.',
    });
    return null;
  }
  return clientId;
};

// =====================================================
// REFERRAL CONTACT STATS CACHE — PER CLIENT
// =====================================================
const referralStatsCache = new Map();   // clientId -> { data, time }
const referralStatsPromise = new Map(); // clientId -> Promise
const REFERRAL_STATS_CACHE_TTL = 30 * 1000;

const invalidateReferralStatsCache = (clientId) => {
  if (clientId) {
    referralStatsCache.delete(clientId);
    referralStatsPromise.delete(clientId);
  } else {
    referralStatsCache.clear();
    referralStatsPromise.clear();
  }
};

const getReferralStats = async (clientId) => {
  const now = Date.now();
  const cached = referralStatsCache.get(clientId);
  if (cached && now - cached.time < REFERRAL_STATS_CACHE_TTL) return cached.data;

  const pending = referralStatsPromise.get(clientId);
  if (pending) return pending;

  const promise = (async () => {
    try {
      const statsRows = await ReferralContact.aggregate([
        { $match: { clientId, referralType: { $in: ['customer', 'doctor'] } } },
        { $group: { _id: { type: '$referralType', status: '$status' }, count: { $sum: 1 } } },
      ]);

      const byType = {
        customer: { total: 0, active: 0, inactive: 0 },
        doctor: { total: 0, active: 0, inactive: 0 },
      };
      for (const row of statsRows) {
        const bucket = byType[row._id.type];
        if (!bucket) continue;
        bucket.total += row.count;
        if (row._id.status === 'active') bucket.active += row.count;
        else if (row._id.status === 'inactive') bucket.inactive += row.count;
      }
      referralStatsCache.set(clientId, { data: byType, time: Date.now() });
      return byType;
    } finally {
      referralStatsPromise.delete(clientId);
    }
  })();

  referralStatsPromise.set(clientId, promise);
  return promise;
};

// =====================================================
// GET ALL REFERRAL CONTACTS — scoped to clientId
// =====================================================
const getAllReferralContacts = async (req, res) => {
  try {
    const clientId = requireClientId(req, res);
    if (!clientId) return;

    const {
      type = 'customer',
      page = 1,
      limit = 10,
      search = '',
      status = 'All',
      month = '',
      tzOffset = 0,
      all = 'false',
    } = req.query;

    if (!['customer', 'doctor'].includes(type)) {
      return res.status(400).json({ success: false, message: 'Invalid type' });
    }
    if (status !== 'All' && !['active', 'inactive'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    // ✅ strict scoping
    const query = { clientId, referralType: type };
    if (status !== 'All') query.status = status;

    let hasExtraFilter = false;

    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      const [year, monthNumber] = month.split('-').map(Number);
      const offset = (parseInt(tzOffset, 10) || 0) * 60000;
      query.createdAt = {
        $gte: new Date(Date.UTC(year, monthNumber - 1, 1) + offset),
        $lt: new Date(Date.UTC(year, monthNumber, 1) + offset),
      };
      hasExtraFilter = true;
    }

    const searchText = String(search).trim();
    if (searchText) {
      const escaped = searchText.slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(escaped, 'i');
      const fields =
        type === 'doctor'
          ? ['doctorName', 'doctorPhone', 'doctorOrganization', 'doctorSpecialization']
          : ['customerName', 'customerPhone', 'customerAddress', 'customerOrganization'];
      query.$or = fields.map((f) => ({ [f]: rx }));
      hasExtraFilter = true;
    }

    const exportAll = all === 'true';
    const pageNum = exportAll ? 1 : Math.max(1, parseInt(page, 10) || 1);
    const limitNum = exportAll ? 5000 : Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
    const skip = (pageNum - 1) * limitNum;

    const [records, byType, countedTotal] = await Promise.all([
      ReferralContact.find(query, { __v: 0, paymentQrImage: 0 })
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      getReferralStats(clientId),
      hasExtraFilter ? ReferralContact.countDocuments(query) : Promise.resolve(null),
    ]);

    const stats = byType[type];
    const counts = {
      customer: byType.customer.total,
      doctor: byType.doctor.total,
    };
    const total = hasExtraFilter
      ? countedTotal
      : status === 'All'
        ? stats.total
        : stats[status];

    return res.status(200).json({
      success: true,
      data: records,
      stats,
      counts,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
        returned: records.length,
      },
    });
  } catch (error) {
    console.error('GET REFERRAL CONTACTS ERROR:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =====================================================
// GET ALL (NO PAGINATION) — scoped to clientId
// =====================================================
const getAllReferralContactsWithoutPagination = async (req, res) => {
  try {
    const clientId = requireClientId(req, res);
    if (!clientId) return;

    const { type = 'all', search = '', month = '', tzOffset = 0 } = req.query;

    if (!['customer', 'doctor', 'all'].includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid type. Must be customer, doctor, or all',
      });
    }

    const query = { clientId, status: 'active' };
    if (type !== 'all') query.referralType = type;

    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      const [y, m] = month.split('-').map(Number);
      const off = (parseInt(tzOffset, 10) || 0) * 60000;
      query.createdAt = {
        $gte: new Date(Date.UTC(y, m - 1, 1) + off),
        $lt: new Date(Date.UTC(y, m, 1) + off),
      };
    }

    const q = String(search).trim();
    if (q) {
      const rx = new RegExp(q.slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const fields =
        type === 'doctor'
          ? ['doctorName', 'doctorPhone', 'doctorOrganization', 'doctorSpecialization']
          : type === 'customer'
            ? ['customerName', 'customerPhone', 'customerAddress', 'customerOrganization']
            : ['doctorName', 'customerName'];
      query.$or = fields.map((f) => ({ [f]: rx }));
    }

    const records = await ReferralContact.find(query, { __v: 0, paymentQrImage: 0 })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({ success: true, data: records });
  } catch (error) {
    console.error('GET ALL REFERRAL CONTACTS ERROR:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// =====================================================
// GET BY ID — must belong to same client
// =====================================================
const getReferralContactById = async (req, res) => {
  try {
    const clientId = requireClientId(req, res);
    if (!clientId) return;

    const contact = await ReferralContact.findOne({
      _id: req.params.id,
      clientId,
    });
    if (!contact) {
      return res.status(404).json({ success: false, message: 'Referral contact not found' });
    }
    res.status(200).json({ success: true, data: contact });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// =====================================================
// ADD
// =====================================================
const QR_URL_PREFIX = '/uploads/paymentqr/';

const num = (v) => parseFloat(v) || 0;
const unit = (v) => (v === '₹' ? '₹' : '%');

const parseJson = (v, fallback = []) => {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string' && v) {
    try {
      const p = JSON.parse(v);
      return Array.isArray(p) ? p : fallback;
    } catch {
      return fallback;
    }
  }
  return fallback;
};

const removeQrFile = (p) => {
  if (p && typeof p === 'string' && p.startsWith(QR_URL_PREFIX)) {
    fs.unlink(path.join(__dirname, '..', p), () => {});
  }
};

const DISCOUNT_DEFS = [
  ['discountFees', 'discountFeesType', 'Fees Discount'],
  ['discountLab', 'discountLabType', 'Lab Discount'],
  ['discountPharmacy', 'discountPharmacyType', 'Pharmacy Discount'],
];
const DISCOUNT_OFFER_NAMES = DISCOUNT_DEFS.map((d) => d[2]);

const cleanOffers = (arr) =>
  (Array.isArray(arr) ? arr : [])
    .filter((o) => o && o.offerName && o.offerAmount !== undefined)
    .map((o) => ({
      offerName: String(o.offerName).trim(),
      offerAmount: Number(o.offerAmount) || 0,
      offerUnit: o.offerUnit === '%' ? '%' : '₹',
    }));

const addDiscountOffers = (offers, body) => {
  DISCOUNT_DEFS.forEach(([k, t, name]) => {
    const v = num(body[k]);
    if (v > 0) offers.push({ offerName: name, offerAmount: v, offerUnit: unit(body[t]) });
  });
  return offers;
};

const cleanServices = (arr) =>
  (Array.isArray(arr) ? arr : [])
    .filter((s) => s && s.name)
    .map((s) => ({ name: String(s.name).trim(), price: Number(s.price) || 0 }));

const sendWelcomeWhatsApp = async (contact) => {
  const authKey = process.env.MSG91_AUTH_KEY;
  if (!authKey) {
    console.log('⏭️ MSG91_AUTH_KEY not set — skipping WhatsApp');
    return;
  }
  const isDoctor = contact.referralType === 'doctor';
  const targetPhone = isDoctor ? contact.doctorPhone : contact.customerPhone;
  const targetName =
    (isDoctor ? contact.doctorName : contact.customerName) || (isDoctor ? 'Doctor' : 'Partner');
  if (!targetPhone) return;

  let formatted = String(targetPhone);
  if (!formatted.startsWith('+')) {
    formatted = formatted.length === 10 ? `+91${formatted}` : `+${formatted}`;
  }
  const phoneWithoutPlus = formatted.replace('+', '');

  const payload = {
    integrated_number: '919010480101',
    content_type: 'template',
    payload: {
      messaging_product: 'whatsapp',
      type: 'template',
      template: {
        name: 'referral_welcome_thank_you',
        language: { code: 'en', policy: 'deterministic' },
        namespace: '05d629cc_9685_4f7f_b57e_b6cbe3793879',
        to_and_components: [
          { to: [phoneWithoutPlus], components: { body_1: { type: 'text', value: targetName } } },
        ],
      },
    },
  };

  try {
    const r = await axios.post(
      'https://api.msg91.com/api/v5/whatsapp/whatsapp-outbound-message/bulk/',
      payload,
      { headers: { 'Content-Type': 'application/json', authkey: authKey } }
    );
    console.log('✅ Referral Welcome WhatsApp sent:', r.data);
  } catch (e) {
    console.error('❌ WhatsApp error (ignored):', e.response?.data || e.message);
  }
};

const addReferralContact = async (req, res) => {
  try {
    const clientId = requireClientId(req, res);
    if (!clientId) {
      if (req.file) removeQrFile(`${QR_URL_PREFIX}${req.file.filename}`);
      return;
    }

    const b = req.body;
    const offers = addDiscountOffers(cleanOffers(parseJson(b.offers)), b);
    const services = cleanServices(parseJson(b.services));
    const totalCommission =
      num(b.serviceCommission) +
      num(b.pharmacyCommission) +
      num(b.labCommission) +
      num(b.feesCommission);

    const finalOnboardDate = b.onboardDate || b.referralDate || '';
    const paymentQrImage = req.file ? `${QR_URL_PREFIX}${req.file.filename}` : '';

    const contact = new ReferralContact({
      clientId, // ✅ saved on every new referral
      referralType: b.referralType,
      customerName: b.customerName,
      customerPhone: b.customerPhone,
      customerAddress: b.customerAddress,
      customerOrganization: b.customerOrganization || '',
      doctorName: b.doctorName,
      doctorOrganization: b.doctorOrganization,
      doctorPhone: b.doctorPhone,
      doctorSpecialization: b.doctorSpecialization,
      doctorAddress: b.doctorAddress || '',

      serviceCommission: num(b.serviceCommission),
      serviceCommissionType: unit(b.serviceCommissionType),
      pharmacyCommission: num(b.pharmacyCommission),
      pharmacyCommissionType: unit(b.pharmacyCommissionType),
      labCommission: num(b.labCommission),
      labCommissionType: unit(b.labCommissionType),
      feesCommission: num(b.feesCommission),
      feesCommissionType: unit(b.feesCommissionType),
      totalCommission,

      consultationFee: num(b.consultationFee),
      services,
      onboardDate: finalOnboardDate,
      referralDate: b.referralDate || finalOnboardDate,
      referralNotes: b.referralNotes,

      discountFees: 0,
      discountFeesType: '%',
      discountLab: 0,
      discountLabType: '%',
      discountPharmacy: 0,
      discountPharmacyType: '%',
      offers,

      paymentQrImage,
      status: b.status,
    });

    try {
      await contact.save();
    } catch (saveErr) {
      if (req.file) removeQrFile(paymentQrImage);
      throw saveErr;
    }

    invalidateReferralStatsCache(clientId);
    sendWelcomeWhatsApp(contact).catch((e) =>
      console.error('❌ Referral Welcome WhatsApp Error (ignored):', e.response?.data || e.message)
    );

    res.status(201).json({ success: true, data: contact });
  } catch (error) {
    console.error('addReferralContact error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// =====================================================
// UPDATE — must belong to same client
// =====================================================
const updateReferralContact = async (req, res) => {
  try {
    const clientId = requireClientId(req, res);
    if (!clientId) {
      if (req.file) removeQrFile(`${QR_URL_PREFIX}${req.file.filename}`);
      return;
    }

    const b = req.body;
    const doc = await ReferralContact.findOne({ _id: req.params.id, clientId });
    if (!doc) {
      if (req.file) removeQrFile(`${QR_URL_PREFIX}${req.file.filename}`);
      return res.status(404).json({ success: false, message: 'Referral contact not found' });
    }

    [
      'customerName', 'customerPhone', 'customerAddress', 'customerOrganization',
      'doctorName', 'doctorOrganization', 'doctorPhone', 'doctorSpecialization', 'doctorAddress',
      'onboardDate', 'referralDate', 'referralNotes',
    ].forEach((k) => {
      if (b[k] !== undefined) doc[k] = String(b[k]);
    });

    if (b.status !== undefined) {
      if (!['active', 'inactive'].includes(b.status)) {
        return res.status(400).json({ success: false, message: 'Invalid status' });
      }
      doc.status = b.status;
    }

    const COMM = ['serviceCommission', 'pharmacyCommission', 'labCommission', 'feesCommission'];
    let commissionTouched = false;
    COMM.forEach((k) => {
      if (b[k] !== undefined) {
        doc[k] = num(b[k]);
        commissionTouched = true;
      }
      if (b[`${k}Type`] !== undefined) doc[`${k}Type`] = unit(b[`${k}Type`]);
    });
    if (commissionTouched) {
      doc.totalCommission = COMM.reduce((sum, k) => sum + (doc[k] || 0), 0);
    }

    if (b.consultationFee !== undefined) doc.consultationFee = num(b.consultationFee);
    if (b.services !== undefined) doc.services = cleanServices(parseJson(b.services));

    const discountTouched = DISCOUNT_DEFS.some(
      ([k, t]) => b[k] !== undefined || b[t] !== undefined
    );
    if (discountTouched) {
      const base =
        b.offers !== undefined
          ? parseJson(b.offers)
          : doc.offers.map((o) => (o.toObject ? o.toObject() : o));
      const keep = cleanOffers(base).filter((o) => !DISCOUNT_OFFER_NAMES.includes(o.offerName));
      doc.offers = addDiscountOffers(keep, b);
      doc.discountFees = 0;
      doc.discountFeesType = '%';
      doc.discountLab = 0;
      doc.discountLabType = '%';
      doc.discountPharmacy = 0;
      doc.discountPharmacyType = '%';
    } else if (b.offers !== undefined) {
      doc.offers = cleanOffers(parseJson(b.offers));
    }

    const oldQr = doc.paymentQrImage;
    let qrChanged = false;
    if (req.file) {
      doc.paymentQrImage = `${QR_URL_PREFIX}${req.file.filename}`;
      qrChanged = true;
    } else if (b.removePaymentQr === 'true') {
      doc.paymentQrImage = '';
      qrChanged = true;
    }

    try {
      await doc.save();
    } catch (saveErr) {
      if (req.file) removeQrFile(`${QR_URL_PREFIX}${req.file.filename}`);
      throw saveErr;
    }
    if (qrChanged) removeQrFile(oldQr);

    invalidateReferralStatsCache(clientId);
    res.status(200).json({ success: true, data: doc });
  } catch (error) {
    console.error('updateReferralContact error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// =====================================================
// DELETE — same client only
// =====================================================
const deleteReferralContact = async (req, res) => {
  try {
    const clientId = requireClientId(req, res);
    if (!clientId) return;

    const contact = await ReferralContact.findOneAndDelete({
      _id: req.params.id,
      clientId,
    });
    if (!contact) {
      return res.status(404).json({ success: false, message: 'Referral contact not found' });
    }
    invalidateReferralStatsCache(clientId);
    res.status(200).json({ success: true, message: 'Referral contact deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// =====================================================
// OFFERS (subdocuments) — scoped to client
// =====================================================
const addOffer = async (req, res) => {
  try {
    const clientId = requireClientId(req, res);
    if (!clientId) return;
    const { offerName, offerAmount } = req.body;
    if (!offerName || offerAmount === undefined) {
      return res.status(400).json({ success: false, message: 'offerName and offerAmount are required' });
    }
    const referral = await ReferralContact.findOne({ _id: req.params.id, clientId });
    if (!referral) return res.status(404).json({ success: false, message: 'Referral not found' });
    referral.offers.push({ offerName: String(offerName).trim(), offerAmount: Number(offerAmount) });
    await referral.save();
    res.json({ success: true, data: referral });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const updateOffer = async (req, res) => {
  try {
    const clientId = requireClientId(req, res);
    if (!clientId) return;
    const { offerName, offerAmount } = req.body;
    const { id, offerId } = req.params;
    const referral = await ReferralContact.findOne({ _id: id, clientId });
    if (!referral) return res.status(404).json({ success: false, message: 'Referral not found' });
    const offer = referral.offers.id(offerId);
    if (!offer) return res.status(404).json({ success: false, message: 'Offer not found' });
    offer.offerName = String(offerName).trim();
    offer.offerAmount = Number(offerAmount);
    await referral.save();
    res.json({ success: true, data: referral });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const deleteOffer = async (req, res) => {
  try {
    const clientId = requireClientId(req, res);
    if (!clientId) return;
    const { id, offerId } = req.params;
    const referral = await ReferralContact.findOne({ _id: id, clientId });
    if (!referral) return res.status(404).json({ success: false, message: 'Referral not found' });
    const offer = referral.offers.id(offerId);
    if (!offer) return res.status(404).json({ success: false, message: 'Offer not found' });
    offer.deleteOne();
    await referral.save();
    res.json({ success: true, data: referral });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  getAllReferralContacts,
  getReferralContactById,
  addReferralContact,
  updateReferralContact,
  deleteReferralContact,
  addOffer,
  updateOffer,
  deleteOffer,
  getAllReferralContactsWithoutPagination,
};