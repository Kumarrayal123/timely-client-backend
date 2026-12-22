// controllers/customDocumentController.js
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const multer = require("multer");
const Client = require("../models/Client"); // <-- apne Client model ka path check kar lena
const CustomDocument = require("../models/CustomDocument");

/* ---------------- config ---------------- */

const TYPES = {
  prescription: {
    dir: path.join(process.cwd(), "uploads", "customprescription"),
    urlBase: "/uploads/customprescription",
    label: "Prescription",
  },
  bill: {
    dir: path.join(process.cwd(), "uploads", "custombill"),
    urlBase: "/uploads/custombill",
    label: "Bill",
  },
};

Object.values(TYPES).forEach((t) => fs.mkdirSync(t.dir, { recursive: true }));

const MAX_PDF_SIZE = 10 * 1024 * 1024; // 10 MB

/* ---------------- multer (type ke hisaab se folder) ---------------- */

const makeUpload = (type) => {
  const cfg = TYPES[type];
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync(cfg.dir, { recursive: true });
      cb(null, cfg.dir);
    },
    filename: (req, file, cb) => {
      const rand = Math.round(Math.random() * 1e9);
      cb(null, `${req.params.clientId}-${Date.now()}-${rand}.pdf`);
    },
  });
  return multer({
    storage,
    limits: { fileSize: MAX_PDF_SIZE },
    fileFilter: (req, file, cb) => {
      const isPdf =
        file.mimetype === "application/pdf" ||
        /\.pdf$/i.test(file.originalname || "");
      if (!isPdf) return cb(new Error("Sirf PDF file allowed hai."));
      cb(null, true);
    },
  }).single("pdf"); // frontend FormData me field ka naam: "pdf"
};

// multer errors ko JSON me convert karta hai
const uploadMiddleware = (type) => {
  const upload = makeUpload(type);
  return (req, res, next) => {
    upload(req, res, (err) => {
      if (!err) return next();
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "PDF 10MB se badi hai."
          : err.message || "File upload failed.";
      return res.status(400).json({ success: false, message });
    });
  };
};

/* ---------------- helpers ---------------- */

const removeFile = (type, fileName) => {
  if (!fileName) return;
  const full = path.join(TYPES[type].dir, path.basename(fileName));
  fs.unlink(full, () => {});
};

const parseConfig = (raw) => {
  if (raw == null || raw === "") return undefined;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};

const checkClient = async (clientId) => {
  if (!clientId) return "invalid";
  const cid = String(clientId).trim();
  if (!cid) return "invalid";

  // Pehle clientId field se try karo (THCLI001 jaisa)
  let exists = await Client.exists({ clientId: cid });

  // Agar nahi mila aur valid ObjectId hai to _id se try karo
  if (!exists && mongoose.isValidObjectId(cid)) {
    exists = await Client.exists({ _id: cid });
  }

  return exists ? "ok" : "missing";
};

const sendClientError = (res, status) =>
  status === "invalid"
    ? res.status(400).json({ success: false, message: "Invalid client id." })
    : res.status(404).json({ success: false, message: "Client not found." });

/* ---------------- controller factory ---------------- */

const makeController = (type) => {
  const cfg = TYPES[type];

  // POST /clients/:clientId/custom-<type>s   (multipart: pdf, title, design, config)
  const create = async (req, res) => {
    try {
      const { clientId } = req.params;
      const status = await checkClient(clientId);
      if (status !== "ok") {
        if (req.file) removeFile(type, req.file.filename);
        return sendClientError(res, status);
      }
      if (!req.file) {
        return res
          .status(400)
          .json({ success: false, message: "PDF file zaroori hai (field: pdf)." });
      }

      const doc = await CustomDocument.create({
        clientId,
        type,
        title: (req.body.title || "").trim(),
        design: (req.body.design || "classic").trim(),
        pdfPath: `${cfg.urlBase}/${req.file.filename}`,
        fileName: req.file.filename,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
        config: parseConfig(req.body.config) ?? null,
      });

      return res.status(201).json({
        success: true,
        message: `${cfg.label} save ho gaya.`,
        data: doc,
      });
    } catch (error) {
      if (req.file) removeFile(type, req.file.filename);
      console.error(`create custom ${type} error:`, error);
      return res
        .status(500)
        .json({ success: false, message: `Failed to save ${cfg.label.toLowerCase()}.` });
    }
  };

  // GET /clients/:clientId/custom-<type>s
  const list = async (req, res) => {
    try {
      const { clientId } = req.params;
      const status = await checkClient(clientId);
      if (status !== "ok") return sendClientError(res, status);

      const docs = await CustomDocument.find({ clientId, type })
        .sort({ createdAt: -1 })
        .lean();
      return res.status(200).json({ success: true, count: docs.length, data: docs });
    } catch (error) {
      console.error(`list custom ${type} error:`, error);
      return res
        .status(500)
        .json({ success: false, message: `Failed to fetch ${cfg.label.toLowerCase()}s.` });
    }
  };

  // GET /clients/:clientId/custom-<type>s/:docId
  const getOne = async (req, res) => {
    try {
      const { clientId, docId } = req.params;
      if (!mongoose.isValidObjectId(clientId) || !mongoose.isValidObjectId(docId)) {
        return res.status(400).json({ success: false, message: "Invalid id." });
      }
      const doc = await CustomDocument.findOne({ _id: docId, clientId, type });
      if (!doc) {
        return res
          .status(404)
          .json({ success: false, message: `${cfg.label} not found.` });
      }
      return res.status(200).json({ success: true, data: doc });
    } catch (error) {
      console.error(`get custom ${type} error:`, error);
      return res
        .status(500)
        .json({ success: false, message: `Failed to fetch ${cfg.label.toLowerCase()}.` });
    }
  };

  // PUT /clients/:clientId/custom-<type>s/:docId   (pdf optional — bheja to purani replace hogi)
  const update = async (req, res) => {
    try {
      const { clientId, docId } = req.params;
      if (!mongoose.isValidObjectId(clientId) || !mongoose.isValidObjectId(docId)) {
        if (req.file) removeFile(type, req.file.filename);
        return res.status(400).json({ success: false, message: "Invalid id." });
      }
      const doc = await CustomDocument.findOne({ _id: docId, clientId, type });
      if (!doc) {
        if (req.file) removeFile(type, req.file.filename);
        return res
          .status(404)
          .json({ success: false, message: `${cfg.label} not found.` });
      }

      if (req.body.title !== undefined) doc.title = String(req.body.title).trim();
      if (req.body.design !== undefined) doc.design = String(req.body.design).trim();
      const newConfig = parseConfig(req.body.config);
      if (newConfig !== undefined) {
        doc.config = newConfig;
        doc.markModified("config");
      }

      if (req.file) {
        const oldFile = doc.fileName;
        doc.pdfPath = `${cfg.urlBase}/${req.file.filename}`;
        doc.fileName = req.file.filename;
        doc.originalName = req.file.originalname;
        doc.mimeType = req.file.mimetype;
        doc.size = req.file.size;
        await doc.save();
        removeFile(type, oldFile);
      } else {
        await doc.save();
      }

      return res.status(200).json({
        success: true,
        message: `${cfg.label} update ho gaya.`,
        data: doc,
      });
    } catch (error) {
      if (req.file) removeFile(type, req.file.filename);
      console.error(`update custom ${type} error:`, error);
      return res
        .status(500)
        .json({ success: false, message: `Failed to update ${cfg.label.toLowerCase()}.` });
    }
  };

  const remove = async (req, res) => {
  try {
    const { docId } = req.params;
    if (!mongoose.isValidObjectId(docId)) {
      return res.status(400).json({ success: false, message: "Invalid id." });
    }
    const doc = await CustomDocument.findOneAndDelete({ _id: docId, type });
    if (!doc) {
      return res
        .status(404)
        .json({ success: false, message: `${cfg.label} not found.` });
    }
    removeFile(type, doc.fileName);
    return res
      .status(200)
      .json({ success: true, message: `${cfg.label} delete ho gaya.` });
  } catch (error) {
    console.error(`delete custom ${type} error:`, error);
    return res
      .status(500)
      .json({ success: false, message: `Failed to delete ${cfg.label.toLowerCase()}.` });
  }
};

  return { create, list, getOne, update, remove };
};

const prescription = makeController("prescription");
const bill = makeController("bill");

module.exports = {
  prescription,
  bill,
  uploadPrescriptionPdf: uploadMiddleware("prescription"),
  uploadBillPdf: uploadMiddleware("bill"),
};