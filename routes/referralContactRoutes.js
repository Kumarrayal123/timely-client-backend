// routes/referralContactRoutes.js
const express = require('express');
const router = express.Router();
const {
  getAllReferralContacts,
  addReferralContact,
  updateReferralContact,
  deleteReferralContact,
  updateOffer,
  addOffer,
  deleteOffer,
  getAllReferralContactsWithoutPagination
} = require('../controller/referralContactController');
const upload = require('../middleware/uploadPaymentQr'); // ✅ Multer

// GET all referral contacts
router.get('/getallreferralcontacts', getAllReferralContacts);

router.get("/getallreferralcontactswithoutpagination", getAllReferralContactsWithoutPagination);

// POST add referral contact
router.post('/addreferralcontact', upload.single('paymentQrImage'), addReferralContact);

// PUT update referral contact
router.put('/updatereferralcontact/:id', upload.single('paymentQrImage'), updateReferralContact);

// DELETE referral contact
router.delete('/deletereferralcontact/:id', deleteReferralContact);


// ✅ OFFER ROUTES
router.post("/addoffer/:id", addOffer);
router.put("/updateoffer/:id/:offerId", updateOffer);
router.delete("/deleteoffer/:id/:offerId", deleteOffer);


module.exports = router;