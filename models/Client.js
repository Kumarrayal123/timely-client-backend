// const mongoose = require("mongoose");

// const clientSchema = new mongoose.Schema(
//   {
//     clientId: {
//       type: String,
//       required: true,
//       unique: true,
//       index: true,
//       immutable: true, // can never be changed after creation
//     },
//     name: {
//       type: String,
//       required: [true, "Name is required"],
//       trim: true,
//       minlength: [2, "Name must be at least 2 characters"],
//       maxlength: [100, "Name cannot exceed 100 characters"],
//     },
//     mobile: {
//       type: String,
//       required: [true, "Mobile number is required"],
//       trim: true,
//       match: [/^[0-9]{10,15}$/, "Please provide a valid mobile number"],
//     },
//     companyName: {
//       type: String,
//       required: [true, "Company / Organisation name is required"],
//       trim: true,
//       maxlength: [150, "Company name cannot exceed 150 characters"],
//     },
//     city: {
//       type: String,
//       required: [true, "City is required"],
//       trim: true,
//       maxlength: [100, "City cannot exceed 100 characters"],
//     },
//     status: {
//       type: String,
//       enum: ["pending", "approved", "rejected"],
//       default: "pending",
//     },
//   },
//   { timestamps: true }
// );

// // Prevent duplicate registrations with same mobile + company
// clientSchema.index({ mobile: 1, companyName: 1 }, { unique: true });

// module.exports = mongoose.model("Client", clientSchema);





// const mongoose = require("mongoose");
// const bcrypt = require("bcryptjs");

// const clientSchema = new mongoose.Schema(
//   {
//     clientId: {
//       type: String,
//       required: true,
//       unique: true,
//       index: true,
//       immutable: true,
//     },
//     name: {
//       type: String,
//       required: [true, "Name is required"],
//       trim: true,
//       minlength: [2, "Name must be at least 2 characters"],
//       maxlength: [100, "Name cannot exceed 100 characters"],
//     },
//     mobile: {
//       type: String,
//       required: [true, "Mobile number is required"],
//       trim: true,
//       match: [/^[0-9]{10,15}$/, "Please provide a valid mobile number"],
//     },
//     companyName: {
//       type: String,
//       required: [true, "Company / Organisation name is required"],
//       trim: true,
//       maxlength: [150, "Company name cannot exceed 150 characters"],
//     },
//     city: {
//       type: String,
//       required: [true, "City is required"],
//       trim: true,
//       maxlength: [100, "City cannot exceed 100 characters"],
//     },

//     // 🆕 Login fields (for onboarding)
//     email: {
//       type: String,
//       trim: true,
//       lowercase: true,
//       unique: true,
//       sparse: true,
//     },
//     password: {
//       type: String,
//       select: false,
//     },
//     isOnboarded: {
//       type: Boolean,
//       default: false,
//     },
//     lastLogin: {
//       type: Date,
//     },

//     status: {
//       type: String,
//       enum: ["pending", "approved", "rejected"],
//       default: "pending",
//     },
//   },
//   { timestamps: true }
// );

// clientSchema.index({ mobile: 1, companyName: 1 }, { unique: true });

// // 🔐 Encrypt password before saving
// clientSchema.pre("save", async function (next) {
//   if (!this.isModified("password") || !this.password) return next();
//   const salt = await bcrypt.genSalt(10);
//   this.password = await bcrypt.hash(this.password, salt);
//   next();
// });

// // 🔐 Check password (used at login)
// clientSchema.methods.comparePassword = async function (enteredPassword) {
//   return bcrypt.compare(enteredPassword, this.password);
// };

// module.exports = mongoose.model("Client", clientSchema);










const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const clientSchema = new mongoose.Schema(
  {
    clientId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      immutable: true,
    },
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
    },
    doctorName: {
      type: String,
      trim: true,
    },
    mobile: {
      type: String,
      required: [true, "Mobile number is required"],
      trim: true,
      match: [/^[0-9]{10,15}$/, "Please provide a valid mobile number"],
    },
    companyName: {
      type: String,
      required: [true, "Company / Organisation name is required"],
      trim: true,
    },
    city: {
      type: String,
      required: [true, "City is required"],
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      sparse: true,
    },
    password: {
      type: String,
      select: false,
    },
    isOnboarded: {
      type: Boolean,
      default: false,
    },
    lastLogin: {
      type: Date,
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded"],
      lowercase: true,
      default: "pending",
    },
  },
  { timestamps: true }
);

clientSchema.index({ mobile: 1, companyName: 1 }, { unique: true });

clientSchema.pre("save", async function (next) {
  if (!this.isModified("password") || !this.password) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

clientSchema.methods.comparePassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model("Client", clientSchema);