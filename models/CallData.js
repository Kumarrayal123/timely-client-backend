const mongoose = require("mongoose");

const callDataSchema = new mongoose.Schema({
    employeeId: {
        type: String,
        required: true,
        index: true
    },
    centerName: { type: String, required: true },
    clientName: { type: String, required: true },
    contact: { type: String, required: true },
    address: { type: String, required: true },
    addressLink: { type: String },
    visited: { type: String, default: "1" },
    followedDate: { type: Date, default: null },
    employeeLocation: {
        latitude: { type: Number },
        longitude: { type: Number },
        accuracy: { type: Number },
        capturedAt: { type: Date },
        mapsLink: { type: String }
    },
    status: { 
        type: String, 
        enum: ["Pending", "Lead", "Rejected"], 
        default: "Pending" 
    },
    remarks: { type: String }
}, { timestamps: true });

module.exports = mongoose.model("CallData", callDataSchema);