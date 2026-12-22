
const mongoose = require("mongoose");

const customDocumentSchema = new mongoose.Schema(
    {
        clientId: {
            type: String,
        },
        type: {
            type: String,
            enum: ["prescription", "bill"],
        },
        // list me dikhane ke liye: prescription me clinicName, bill me companyName
        title: { type: String, },
        // "classic" | "modern"
        design: { type: String, trim: true, default: "classic" },

        // PDF file ki info
        pdfPath: { type: String, }, // e.g. /uploads/customprescription/abc.pdf
        fileName: { type: String, default: "" }, // disk par saved naam
        originalName: { type: String, default: "" },
        mimeType: { type: String, default: "application/pdf" },
        size: { type: Number, default: 0 },

        // Optional: form ki settings (colours, doctors, logo text, bill config...) taaki baad me Edit ho sake
        config: { type: mongoose.Schema.Types.Mixed, default: null },
    },
    { timestamps: true }
);

customDocumentSchema.index({ clientId: 1, type: 1, createdAt: -1 });

module.exports =
    mongoose.models.CustomDocument ||
    mongoose.model("CustomDocument", customDocumentSchema);