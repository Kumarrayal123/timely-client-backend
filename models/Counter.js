// const mongoose = require("mongoose");

// const counterSchema = new mongoose.Schema({
//   _id: { type: String, required: true }, // e.g. "clientId-2026"
//   seq: { type: Number, default: 0 },
// });

// // Atomic increment helper — safe from race conditions
// counterSchema.statics.getNextSequence = async function (key) {
//   const counter = await this.findByIdAndUpdate(
//     key,
//     { $inc: { seq: 1 } },
//     { new: true, upsert: true }
//   );
//   return counter.seq;
// };

// module.exports = mongoose.model("Counter", counterSchema);



const mongoose = require("mongoose");

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

counterSchema.statics.getNextSequence = async function (key) {
  const counter = await this.findByIdAndUpdate(
    key,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return counter.seq;
};

module.exports = mongoose.model("Counter", counterSchema);