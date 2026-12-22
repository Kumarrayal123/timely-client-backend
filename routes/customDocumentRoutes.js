// routes/customDocumentRoutes.js
const express = require("express");
const router = express.Router();
const {
  prescription,
  bill,
  uploadPrescriptionPdf,
  uploadBillPdf,
} = require("../controller/customDocumentController");

/* ---------- CUSTOM PRESCRIPTION  (PDF -> /uploads/customprescription) ---------- */
router.post("/custom-prescriptions/:clientId", uploadPrescriptionPdf, prescription.create);
router.get("/custom-prescriptions/:clientId", prescription.list);
router.get("/custom-prescriptions/:clientId/:docId", prescription.getOne);
router.put("/custom-prescriptions/:clientId/:docId", uploadPrescriptionPdf, prescription.update);
router.delete("/custom-prescriptions/:clientId/:docId", prescription.remove);

/* ---------- CUSTOM BILL  (PDF -> /uploads/custombill) ---------- */
router.post("/custom-bills/:clientId", uploadBillPdf, bill.create);
router.get("/custom-bills/:clientId", bill.list);
router.get("/custom-bills/:clientId/:docId", bill.getOne);
router.put("/custom-bills/:clientId/:docId", uploadBillPdf, bill.update);
router.delete("/delete-bills/:docId", bill.remove);

module.exports = router;

