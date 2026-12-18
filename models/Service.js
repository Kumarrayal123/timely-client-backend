// const mongoose = require('mongoose');

// const serviceSchema = new mongoose.Schema(
//   {
//     name: {
//       type: String,
//     },
//     price: {
//       type: Number,
//     },
//     description: {
//       type: String,
//     },
//     isActive: {
//       type: Boolean,
//       default: true
//     }
//   },
//   {
//     timestamps: true // Automatically adds createdAt and updatedAt
//   }
// );

// // Index for faster search
// serviceSchema.index({ name: 'text' });

// module.exports = mongoose.model('Service', serviceSchema);




// const mongoose = require('mongoose');

// const serviceSchema = new mongoose.Schema(
//   {
//     name: {
//       type: String,
//     },
//     price: {
//       type: Number,
//     },
//     description: {
//       type: String,
//     },
//     isActive: {
//       type: Boolean,
//       default: true
//     }
//   },
//   {
//     timestamps: true // Automatically adds createdAt and updatedAt
//   }
// );

// // Index for faster search
// serviceSchema.index({ name: 'text' });

// module.exports = mongoose.model('Service', serviceSchema);



const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
    },
    price: {
      type: Number,
    },
    description: {
      type: String,
    },
    isActive: {
      type: Boolean,
      default: true
    },

    // 🆕 NEW — links this service to a client
    clientId: {
      type: String,       // "CLI-2026-0001"
      required: false,    // false for now; backfill first, then set to true
      index: true,        // fast filtering
    },
  },
  {
    timestamps: true
  }
);

serviceSchema.index({ name: 'text' });

module.exports = mongoose.model('Service', serviceSchema);