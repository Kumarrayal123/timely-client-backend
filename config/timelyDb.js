const mongoose = require("mongoose");

const TIMELY_PRICING_DB_URI =
  process.env.TIMELY_PRICING_DB_URI ||
  "mongodb+srv://hamza:hamza123@cluster0.lx3qter.mongodb.net/Timely?retryWrites=true&w=majority&appName=Timely";

const timelyPricingConnection = mongoose.createConnection(TIMELY_PRICING_DB_URI, {
  tlsAllowInvalidCertificates: true,
});

timelyPricingConnection.on("connected", () => {
  console.log("✅ Connected to Timely MongoDB (Pricing & Suite Bookings)");
});

timelyPricingConnection.on("error", (err) => {
  console.error("❌ Timely MongoDB connection error (Pricing):", err.message);
});

module.exports = timelyPricingConnection;