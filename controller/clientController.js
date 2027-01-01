// const Client = require("../models/Client");
// const Counter = require("../models/Counter");

// // Helper to generate a unique client ID like CLI-2026-0001
// const generateClientId = async () => {
//   const year = new Date().getFullYear();
//   const key = `clientId-${year}`;
//   const seq = await Counter.getNextSequence(key);
//   const padded = String(seq).padStart(4, "0"); // 0001, 0002, ...
//   return `CLI-${year}-${padded}`;
// };

// // @desc    Register a new client
// // @route   POST /api/client-register
// // @access  Public
// const registerClient = async (req, res) => {
//   try {
//     const { name, mobile, companyName, city } = req.body;

//     if (!name || !mobile || !companyName || !city) {
//       return res.status(400).json({
//         success: false,
//         message: "Please fill in all required fields.",
//       });
//     }

//     const cleanData = {
//       name: name.trim(),
//       mobile: mobile.trim(),
//       companyName: companyName.trim(),
//       city: city.trim(),
//     };

//     // Duplicate check
//     const existing = await Client.findOne({
//       mobile: cleanData.mobile,
//       companyName: cleanData.companyName,
//     });

//     if (existing) {
//       return res.status(409).json({
//         success: false,
//         message: "A registration with this mobile number and company already exists.",
//         clientId: existing.clientId, // handy for the user
//       });
//     }

//     // Generate unique client ID
//     const clientId = await generateClientId();

//     const client = await Client.create({ ...cleanData, clientId });

//     return res.status(201).json({
//       success: true,
//       message: `Registration successful! Your Client ID is ${client.clientId}.`,
//       data: {
//         clientId: client.clientId,
//         name: client.name,
//         mobile: client.mobile,
//         companyName: client.companyName,
//         city: client.city,
//         status: client.status,
//       },
//     });
//   } catch (error) {
//     if (error.name === "ValidationError") {
//       const messages = Object.values(error.errors).map((e) => e.message);
//       return res.status(400).json({ success: false, message: messages.join(", ") });
//     }
//     if (error.code === 11000) {
//       return res.status(409).json({
//         success: false,
//         message: "Duplicate registration detected.",
//       });
//     }
//     console.error("registerClient error:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Server error. Please try again later.",
//     });
//   }
// };

// // @desc    Get all clients (admin)
// // @route   GET /api/clients
// const getClients = async (req, res) => {
//   try {
//     const clients = await Client.find().sort({ createdAt: -1 });
//     return res.status(200).json({
//       success: true,
//       count: clients.length,
//       data: clients,
//     });
//   } catch (error) {
//     console.error("getClients error:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Failed to fetch clients.",
//     });
//   }
// };


// // @desc    Update client approval status
// // @route   PATCH /api/clients/:id/status
// const updateClientStatus = async (req, res) => {
//   try {
//     const { status } = req.body;

//     if (!["approved", "rejected"].includes(status)) {
//       return res.status(400).json({
//         success: false,
//         message: "Status must be approved or rejected.",
//       });
//     }

//     const client = await Client.findByIdAndUpdate(
//       req.params.id,
//       { status },
//       { new: true, runValidators: true }
//     );

//     if (!client) {
//       return res.status(404).json({
//         success: false,
//         message: "Client not found.",
//       });
//     }

//     return res.status(200).json({
//       success: true,
//       message: `Client ${status} successfully.`,
//       data: client,
//     });

//   } catch (error) {
//     console.error("updateClientStatus error:", error);

//     return res.status(500).json({
//       success: false,
//       message: "Failed to update client status.",
//     });
//   }
// };


// // @desc    Get single client by ID
// // @route   GET /api/clients/:id
// const getClientById = async (req, res) => {
//   try {
//     const client = await Client.findById(req.params.id);
//     if (!client) {
//       return res.status(404).json({ success: false, message: "Client not found." });
//     }
//     return res.status(200).json({ success: true, data: client });
//   } catch (error) {
//     console.error("getClientById error:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Failed to fetch client.",
//     });
//   }
// };

// // @desc    Onboard client — set email + password
// // @route   PUT /api/clients/:id/onboard
// const onboardClient = async (req, res) => {
//   try {
//     const { email, password } = req.body;

//     if (!email || !password) {
//       return res.status(400).json({
//         success: false,
//         message: "Email and password are required.",
//       });
//     }

//     if (password.length < 6) {
//       return res.status(400).json({
//         success: false,
//         message: "Password must be at least 6 characters.",
//       });
//     }

//     // Check email not used by another client
//     const emailExists = await Client.findOne({
//       email: email.trim().toLowerCase(),
//       _id: { $ne: req.params.id },
//     });

//     if (emailExists) {
//       return res.status(409).json({
//         success: false,
//         message: "This email is already used by another client.",
//       });
//     }

//     const client = await Client.findById(req.params.id);

//     if (!client) {
//       return res.status(404).json({
//         success: false,
//         message: "Client not found.",
//       });
//     }

//     client.email = email.trim().toLowerCase();
//     client.password = password;
//     client.isOnboarded = true;
//     client.status = "approved";

//     await client.save();

//     return res.status(200).json({
//       success: true,
//       message: `${client.name} onboarded successfully!`,
//       data: {
//         _id: client._id,
//         clientId: client.clientId,
//         name: client.name,
//         email: client.email,
//         companyName: client.companyName,
//         city: client.city,
//         isOnboarded: client.isOnboarded,
//         status: client.status,
//       },
//     });
//   } catch (error) {
//     console.error("onboardClient error:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Server error. Please try again.",
//     });
//   }
// };

// // @desc    Client login
// // @route   POST /api/auth/login
// // @desc    Client login (email OR clientId)
// // @route   POST /api/client-auth/login
// // @access  Public
// const loginClient = async (req, res) => {
//   try {
//     const { email, clientId, password } = req.body;

//     if ((!email && !clientId) || !password) {
//       return res.status(400).json({
//         success: false,
//         message: "Email/Client ID and password are required.",
//       });
//     }

//     // Lookup by email OR clientId
//     const query = email
//       ? { email: email.trim().toLowerCase() }
//       : { clientId: clientId.trim().toUpperCase() };

//     const client = await Client.findOne(query).select("+password");

//     if (!client) {
//       return res.status(401).json({
//         success: false,
//         message: "Invalid credentials.",
//       });
//     }

//     if (!client.isOnboarded || !client.password) {
//       return res.status(403).json({
//         success: false,
//         message: "Account not onboarded yet. Contact admin.",
//       });
//     }

//     const isMatch = await client.comparePassword(password);
//     if (!isMatch) {
//       return res.status(401).json({
//         success: false,
//         message: "Invalid credentials.",
//       });
//     }

//     client.lastLogin = new Date();
//     await client.save({ validateBeforeSave: false });

//     return res.status(200).json({
//       success: true,
//       message: "Login successful!",
//       data: {
//         // Shape it like an admin so existing login flow handles it
//         admin: {
//           _id: client._id,
//           id: client._id,
//           name: client.name,
//           email: client.email,
//           role: "admin",           // 👈 treat as admin
//           clientId: client.clientId,
//           companyName: client.companyName,
//           city: client.city,
//           mobile: client.mobile,
//           isClient: true,          // flag so UI can show badge if needed
//         },
//         client: {
//           clientId: client.clientId,
//           name: client.name,
//           email: client.email,
//           mobile: client.mobile,
//           companyName: client.companyName,
//           city: client.city,
//         },
//       },
//     });
//   } catch (error) {
//     console.error("loginClient error:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Server error. Please try again.",
//     });
//   }
// };

// // @desc    Look up client by Client ID (e.g. CLI-2026-0001)
// // @route   GET /api/clients/by-client-id/:clientId
// const getClientByClientId = async (req, res) => {
//   try {
//     const client = await Client.findOne({ clientId: req.params.clientId });
//     if (!client) {
//       return res.status(404).json({ success: false, message: "Client not found." });
//     }
//     return res.status(200).json({ success: true, data: client });
//   } catch (error) {
//     console.error("getClientByClientId error:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Failed to fetch client.",
//     });
//   }
// };

// module.exports = {
//   registerClient,
//   getClients,
//   getClientById,
//   getClientByClientId,
//   updateClientStatus,
//   loginClient,
//   onboardClient
// };




const crypto = require("crypto");
const Client = require("../models/Client");
const Counter = require("../models/Counter");
const PricingPlan = require("../models/PricingPlan");
const PricingCoupon = require("../models/PricingCoupon");
const PricingOrder = require("../models/PricingOrder");
/** Generate a random alphanumeric password of the given length. */
const generateRandomPassword = (length = 8) => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let pwd = "";
  for (let i = 0; i < length; i++) {
    pwd += chars.charAt(crypto.randomInt(0, chars.length));
  }
  return pwd;
};

// Helper to generate a unique client ID like CLI-2026-0001
const generateClientId = async () => {
  const year = new Date().getFullYear();
  const key = `clientId-${year}`;
  const seq = await Counter.getNextSequence(key);
  const padded = String(seq).padStart(4, "0");
  return `CLI-${year}-${padded}`;
};

// @desc    Register a new client
// @route   POST /api/client-register
// @access  Public
const registerClient = async (req, res) => {
  try {
    const { name, doctorName, mobile, email, companyName, city } = req.body;

    if (!name || !doctorName || !mobile || !email || !companyName || !city) {
      return res.status(400).json({
        success: false,
        message: "Please fill in all required fields.",
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address.",
      });
    }

    const cleanData = {
      name: name.trim(),
      doctorName: doctorName.trim(),
      mobile: mobile.trim(),
      email: cleanEmail,
      companyName: companyName.trim(),
      city: city.trim(),
    };

    const existing = await Client.findOne({
      mobile: cleanData.mobile,
      companyName: cleanData.companyName,
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message:
          "A registration with this mobile number and company already exists.",
        clientId: existing.clientId,
      });
    }

    const emailExists = await Client.findOne({ email: cleanData.email });
    if (emailExists) {
      return res.status(409).json({
        success: false,
        message: "A registration with this email already exists.",
      });
    }

    const clientId = await generateClientId();
    const client = await Client.create({ ...cleanData, clientId });

    return res.status(201).json({
      success: true,
      message: `Registration successful! Your Client ID is ${client.clientId}.`,
      data: {
        clientId: client.clientId,
        name: client.name,
        doctorName: client.doctorName,
        mobile: client.mobile,
        email: client.email,
        companyName: client.companyName,
        city: client.city,
        status: client.status,
      },
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res
        .status(400)
        .json({ success: false, message: messages.join(", ") });
    }
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Duplicate registration detected.",
      });
    }
    console.error("registerClient error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error. Please try again later.",
    });
  }
};

// @desc    Get all clients (admin)
// @route   GET /api/clients
const getClients = async (req, res) => {
  try {
    const clients = await Client.find().sort({ createdAt: -1 });
    return res.status(200).json({
      success: true,
      count: clients.length,
      data: clients,
    });
  } catch (error) {
    console.error("getClients error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch clients.",
    });
  }
};

// // @desc    Update client approval status
// // @route   PATCH /api/clients/:id/status
// const updateClientStatus = async (req, res) => {
//   try {
//     const { status } = req.body;

//     if (!["approved", "rejected"].includes(status)) {
//       return res.status(400).json({
//         success: false,
//         message: "Status must be approved or rejected.",
//       });
//     }

//     const client = await Client.findByIdAndUpdate(
//       req.params.id,
//       { status },
//       { new: true, runValidators: true }
//     );

//     if (!client) {
//       return res.status(404).json({
//         success: false,
//         message: "Client not found.",
//       });
//     }

//     return res.status(200).json({
//       success: true,
//       message: `Client ${status} successfully.`,
//       data: client,
//     });
//   } catch (error) {
//     console.error("updateClientStatus error:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Failed to update client status.",
//     });
//   }
// };

// @desc    Get single client by ID
// @route   GET /api/clients/:id
const getClientById = async (req, res) => {
  try {
    const client = await Client.findById(req.params.id);
    if (!client) {
      return res
        .status(404)
        .json({ success: false, message: "Client not found." });
    }
    return res.status(200).json({ success: true, data: client });
  } catch (error) {
    console.error("getClientById error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch client.",
    });
  }
};

// @desc    Look up client by Client ID (e.g. CLI-2026-0001)
// @route   GET /api/clients/by-client-id/:clientId
const getClientByClientId = async (req, res) => {
  try {
    const client = await Client.findOne({ clientId: req.params.clientId });
    if (!client) {
      return res
        .status(404)
        .json({ success: false, message: "Client not found." });
    }
    return res.status(200).json({ success: true, data: client });
  } catch (error) {
    console.error("getClientByClientId error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch client.",
    });
  }
};

// @desc    Onboard client — set email + password, approve account
// @route   PUT /api/clients/:id/onboard



// const onboardClient = async (req, res) => {
//   try {
//     const { email, password, paymentStatus } = req.body;
//     const isPaid = String(paymentStatus || "").toUpperCase() === "PAID";

//     if (!email) {
//       return res.status(400).json({
//         success: false,
//         message: "Email is required.",
//       });
//     }

//     const finalPassword =
//       password && String(password).trim()
//         ? String(password)
//         : isPaid
//           ? generateRandomPassword(8)
//           : "";

//     if (!finalPassword) {
//       return res.status(400).json({
//         success: false,
//         message: "Email and password are required.",
//       });
//     }

//     if (finalPassword.length < 6) {
//       return res.status(400).json({
//         success: false,
//         message: "Password must be at least 6 characters.",
//       });
//     }

//     const client = await Client.findById(req.params.id);

//     if (!client) {
//       return res.status(404).json({
//         success: false,
//         message: "Client not found.",
//       });
//     }

//     client.email = email.trim().toLowerCase();
//     client.password = finalPassword;
//     client.isOnboarded = true;
//     client.status = "approved";
//     if (paymentStatus) {
//       client.paymentStatus = String(paymentStatus).toLowerCase();
//     }

//     await client.save();

//     return res.status(200).json({
//       success: true,
//       message: `${client.name} onboarded successfully!`,
//       data: {
//         _id: client._id,
//         clientId: client.clientId,
//         name: client.name,
//         email: client.email,
//         companyName: client.companyName,
//         city: client.city,
//         isOnboarded: client.isOnboarded,
//         status: client.status,
//         paymentStatus: client.paymentStatus,
//       },
//     });
//   } catch (error) {
//     console.error("onboardClient error:", error);
//     return res.status(500).json({
//       success: false,
//       message: "Server error. Please try again.",
//     });
//   }
// };

// /**
//  * Automatically create or onboard a Client record when paymentStatus is PAID.
//  * Generates a random password if the client is not yet onboarded.
//  */
// const autoOnboardPaidClient = async ({
//   clientId,
//   name,
//   mobile,
//   companyName,
//   city,
//   email,
//   paymentStatus,
// }) => {
//   if (String(paymentStatus || "").toUpperCase() !== "PAID" || !email) {
//     return null;
//   }

//   const cleanEmail = email.trim().toLowerCase();
//   const cleanMobile = String(mobile || "").replace(/\D/g, "");
//   const cleanCompany = (companyName || name || "N/A").trim();
//   const cleanCity = (city || "N/A").trim();
//   const cleanName = (name || "Client").trim();

//   const orConditions = [{ email: cleanEmail }];
//   if (cleanMobile && cleanCompany) {
//     orConditions.push({ mobile: cleanMobile, companyName: cleanCompany });
//   }
//   if (clientId) {
//     orConditions.push({ clientId });
//   }

//   let client = await Client.findOne({ $or: orConditions }).select("+password");

//   if (client) {
//     let generatedPassword = null;
//     if (!client.isOnboarded || !client.password) {
//       generatedPassword = generateRandomPassword(8);
//       client.password = generatedPassword;
//     }
//     if (!client.email) {
//       client.email = cleanEmail;
//     }
//     client.isOnboarded = true;
//     client.status = "approved";
//     client.paymentStatus = "paid";
//     await client.save();
//     return { client, generatedPassword };
//   }

//   const generatedPassword = generateRandomPassword(8);
//   const resolvedClientId = clientId || (await generateClientId());

//   client = await Client.create({
//     clientId: resolvedClientId,
//     name: cleanName,
//     mobile: cleanMobile,
//     companyName: cleanCompany,
//     city: cleanCity,
//     email: cleanEmail,
//     password: generatedPassword,
//     isOnboarded: true,
//     status: "approved",
//     paymentStatus: "paid",
//   });

//   return { client, generatedPassword };
// };

// @desc    Client login (email OR clientId) — treats client as admin
// @route   POST /api/client-auth/login
// @access  Public



const loginClient = async (req, res) => {
  try {
    const { email, clientId, password } = req.body;

    if ((!email && !clientId) || !password) {
      return res.status(400).json({
        success: false,
        message: "Email/Client ID and password are required.",
      });
    }

    const query = email
      ? { email: email.trim().toLowerCase() }
      : { clientId: clientId.trim().toUpperCase() };

    const client = await Client.findOne(query).select("+password");

    if (!client) {
      return res.status(401).json({
        success: false,
        message: "Invalid credentials.",
      });
    }

    if (!client.isOnboarded || !client.password) {
      return res.status(403).json({
        success: false,
        message: "Account not onboarded yet. Contact admin.",
      });
    }

    const isMatch = await client.comparePassword(password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid credentials.",
      });
    }

    client.lastLogin = new Date();
    await client.save({ validateBeforeSave: false });

    return res.status(200).json({
      success: true,
      message: "Login successful!",
      data: {
        admin: {
          _id: client._id,
          id: client._id,
          name: client.name,
          email: client.email,
          role: "admin",
          clientId: client.clientId,
          companyName: client.companyName,
          city: client.city,
          mobile: client.mobile,
          isClient: true,
        },
        client: {
          clientId: client.clientId,
          name: client.name,
          email: client.email,
          mobile: client.mobile,
          companyName: client.companyName,
          city: client.city,
        },
      },
    });
  } catch (error) {
    console.error("loginClient error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error. Please try again.",
    });
  }
};



const getMyPlan = async (req, res) => {
  try {
    const rawClientId =
      req.params.clientId ||
      req.query.clientId ||
      req.body?.clientId ||
      "";

    const clientId = String(rawClientId).trim().toUpperCase();

    if (!clientId) {
      return res.status(400).json({
        success: false,
        message: "clientId is required",
      });
    }

    // 1. Client fetch
    const client = await Client.findOne({ clientId })
      .select("-password")
      .lean();

    if (!client) {
      return res.status(404).json({
        success: false,
        message: `Client not found for clientId: ${clientId}`,
      });
    }

    // 2. Client ke saare orders fetch (latest first)
    const orders = await PricingOrder.find({ clientId })
      .sort({ createdAt: -1 })
      .lean();

    if (!orders || orders.length === 0) {
      return res.status(200).json({
        success: true,
        message: "No plan purchased yet for this client",
        data: {
          client: {
            _id: client._id,
            clientId: client.clientId,
            name: client.name,
            email: client.email,
            mobile: client.mobile,
            companyName: client.companyName,
            city: client.city,
            isOnboarded: client.isOnboarded,
            status: client.status,
            paymentStatus: client.paymentStatus,
            createdAt: client.createdAt,
            lastLogin: client.lastLogin,
          },
          activePlan: null,
          allPlans: [],
          totalOrders: 0,
        },
      });
    }

    // 3. Saare planIds nikaal ke ek hi query me plans fetch
    const planIds = [...new Set(orders.map((o) => o.planId).filter(Boolean))];

    const plans = await PricingPlan.find({
      planId: { $in: planIds },
    }).lean();

    const planMap = {};
    plans.forEach((p) => {
      planMap[p.planId] = p;
    });

    // 4. Coupons fetch
    const couponCodes = [
      ...new Set(
        orders
          .map(
            (o) =>
              o.couponCode ||
              o.pricing?.couponCode ||
              o.pricing?.coupon?.code ||
              null
          )
          .filter(Boolean)
      ),
    ];

    let couponMap = {};
    if (couponCodes.length > 0) {
      const coupons = await PricingCoupon.find({
        code: { $in: couponCodes },
      }).lean();
      coupons.forEach((c) => {
        couponMap[c.code] = c;
      });
    }

    // 5. Har order ko enrich karo
    const enrichedOrders = orders.map((o) => {
      const plan = planMap[o.planId] || null;
      const couponCode =
        o.couponCode ||
        o.pricing?.couponCode ||
        o.pricing?.coupon?.code ||
        null;
      const coupon = couponCode ? couponMap[couponCode] || null : null;

      // Plan validity / end date calculate
      const startDate = o.createdAt || o.paidAt || null;
      const periodMonths = Number(o.periodMonths) || 0;
      let endDate = null;

      if (o.expiresAt) {
        endDate = o.expiresAt;
      } else if (startDate && periodMonths > 0) {
        const d = new Date(startDate);
        d.setMonth(d.getMonth() + periodMonths);
        endDate = d;
      }

      // ─────────────────────────────────────────────
      // Products: stored products[] priority,
      // fallback: plan.groups se derive
      // ─────────────────────────────────────────────
      let products = Array.isArray(o.products) ? o.products : [];

      if (products.length === 0 && plan && Array.isArray(plan.groups)) {
        products = [];
        plan.groups.forEach((group) => {
          if (Array.isArray(group.items)) {
            group.items.forEach((item) => {
              products.push({
                groupTitle: group.title || "",
                label: item.label || "",
                subItems: Array.isArray(item.subItems)
                  ? item.subItems
                  : [],
              });
            });
          }
        });
      }

      return {
        orderId: o._id,
        orderNumber: o.orderNumber,
        clientId: o.clientId,

        // Plan snapshot
        planId: o.planId,
        planName: o.planName,
        plan: plan
          ? {
              _id: plan._id,
              planId: plan.planId,
              name: plan.name,
              description: plan.description,
              features: plan.features || [],
              price: plan.price,
              isActive: plan.isActive,
            }
          : null,

        // Subscription details
        periodMonths,
        startDate,
        endDate,
        isExpired: endDate ? new Date(endDate) < new Date() : false,

        // Customer snapshot
        customerName: o.customerName,
        mobile: o.mobile,
        email: o.email,
        clinicName: o.clinicName,
        city: o.city,

        // Pricing
        pricing: o.pricing || {},

        // Products (membership items)
        products, // 👈 ye add hua

        // Coupon
        coupon: coupon
          ? {
              code: coupon.code,
              description: coupon.description,
              discountType: coupon.discountType,
              discountValue: coupon.discountValue,
            }
          : couponCode
          ? { code: couponCode }
          : null,

        // Payment / status
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        status: o.status,
        razorpayOrderId: o.razorpayOrderId || null,
        razorpayPaymentId: o.razorpayPaymentId || null,
        paidAt: o.paidAt || null,

        createdAt: o.createdAt,
        updatedAt: o.updatedAt,
      };
    });

    // 6. Active plan determine karo
    const now = new Date();

    const paidOrders = enrichedOrders.filter(
      (o) =>
        String(o.paymentStatus || "").toLowerCase() === "paid" &&
        ["active", "completed", "success"].includes(
          String(o.status || "").toLowerCase()
        ) &&
        (!o.endDate || new Date(o.endDate) >= now)
    );

    const activePlan =
      paidOrders.length > 0
        ? paidOrders[0]
        : enrichedOrders.find(
            (o) =>
              String(o.paymentStatus || "").toLowerCase() === "paid" &&
              (!o.endDate || new Date(o.endDate) >= now)
          ) || null;

    // 7. Response
    return res.status(200).json({
      success: true,
      message: activePlan
        ? "Client plan fetched successfully"
        : "Client found, but no active paid plan",

      data: {
        client: {
          _id: client._id,
          clientId: client.clientId,
          name: client.name,
          email: client.email,
          mobile: client.mobile,
          companyName: client.companyName,
          city: client.city,
          isOnboarded: client.isOnboarded,
          status: client.status,
          paymentStatus: client.paymentStatus,
          createdAt: client.createdAt,
          lastLogin: client.lastLogin,
        },

        activePlan, // 👈 isme bhi products aa jayega

        allPlans: enrichedOrders, // 👈 har plan me products

        totalOrders: enrichedOrders.length,
        paidOrdersCount: paidOrders.length,
      },
    });
  } catch (error) {
    console.error("getMyPlan error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error while fetching plan details",
      error: error.message,
    });
  }
};



const getMyProfile = async (req, res) => {
  try {
    const rawClientId =
      req.params.clientId ||
      req.query.clientId ||
      req.body?.clientId ||
      req.headers["x-client-id"] ||
      "";

    const clientId = String(rawClientId).trim().toUpperCase();

    if (!clientId) {
      return res.status(400).json({
        success: false,
        message: "clientId is required",
      });
    }

    const client = await Client.findOne({ clientId })
      .select("-password")
      .lean();

    if (!client) {
      return res.status(404).json({
        success: false,
        message: `Client not found for clientId: ${clientId}`,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Client profile fetched successfully",
      data: {
        _id: client._id,
        clientId: client.clientId,
        name: client.name,
        email: client.email,
        mobile: client.mobile,
        companyName: client.companyName,
        city: client.city,
        isOnboarded: client.isOnboarded,
        status: client.status,
        paymentStatus: client.paymentStatus,
        createdAt: client.createdAt,
        updatedAt: client.updatedAt,
        lastLogin: client.lastLogin,
      },
    });
  } catch (error) {
    console.error("getMyProfile error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error while fetching profile",
      error: error.message,
    });
  }
};



// ==================================================
// GET PAYMENT GATEWAY DETAILS
// GET /api/clients/payment-gateway/:clientId
// ==================================================
 const getPaymentGateway = async (req, res) => {
  try {
    const { clientId } = req.params;

    if (!clientId) {
      return res.status(400).json({
        success: false,
        message: "clientId is required.",
      });
    }

    // clientId custom (THCLI005) ya Mongo _id dono support
    const client =
      (await Client.findOne({ clientId })) ||
      (await Client.findById(clientId).catch(() => null));

    if (!client) {
      return res.status(404).json({
        success: false,
        message: "Client not found.",
      });
    }

    const gw = client.paymentGateway || {};

    return res.status(200).json({
      success: true,
      data: {
        gateway: gw.gateway || "none",
        email: gw.email || "",
        password: gw.password || "",
        keyId: gw.keyId || "",
        keySecret: gw.keySecret || "",
        connected: !!gw.connected,
        connectedAt: gw.connectedAt || null,
        updatedAt: gw.updatedAt || null,
      },
    });
  } catch (error) {
    console.error("getPaymentGateway error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch payment gateway details.",
    });
  }
};

// ==================================================
// SAVE / UPDATE PAYMENT GATEWAY DETAILS
// POST /api/clients/payment-gateway
// body: { clientId, gateway, email, password, keyId, keySecret }
// ==================================================
const savePaymentGateway = async (req, res) => {
  try {
    const { clientId, gateway, email, password, keyId, keySecret } = req.body;

    if (!clientId) {
      return res.status(400).json({
        success: false,
        message: "clientId is required.",
      });
    }

    if (!email || !keyId || !keySecret) {
      return res.status(400).json({
        success: false,
        message: "email, keyId and keySecret are required.",
      });
    }

    // clientId custom (THCLI005) ya Mongo _id dono support
    const client =
      (await Client.findOne({ clientId })) ||
      (await Client.findById(clientId).catch(() => null));

    if (!client) {
      return res.status(404).json({
        success: false,
        message: "Client not found.",
      });
    }

    client.paymentGateway = {
      gateway: gateway || "razorpay",
      email: String(email).trim(),
      password: password ? String(password) : "",
      keyId: String(keyId).trim(),
      keySecret: String(keySecret).trim(),
      connected: true,
      connectedAt: client.paymentGateway?.connectedAt || new Date(),
      updatedAt: new Date(),
    };

    await client.save();

    return res.status(200).json({
      success: true,
      message: "Payment gateway details saved successfully.",
      data: {
        gateway: client.paymentGateway.gateway,
        email: client.paymentGateway.email,
        password: client.paymentGateway.password,
        keyId: client.paymentGateway.keyId,
        keySecret: client.paymentGateway.keySecret,
        connected: client.paymentGateway.connected,
        connectedAt: client.paymentGateway.connectedAt,
        updatedAt: client.paymentGateway.updatedAt,
      },
    });
  } catch (error) {
    console.error("savePaymentGateway error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to save payment gateway details.",
    });
  }
};



/** Generate a random 6-digit numeric password (100000-999999). */
const generateSixDigitPassword = () => {
  return String(crypto.randomInt(100000, 1000000));
};


const updateClientStatus = async (req, res) => {
  try {
    const { status } = req.body;

    if (!["approved", "rejected", "inactive"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be approved, rejected, or inactive.",
      });
    }

    const client = await Client.findByIdAndUpdate(
      req.params.id,
      { $set: { status } },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!client) {
      return res.status(404).json({
        success: false,
        message: "Client not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Client ${status} successfully.`,
      data: client,
    });

  } catch (error) {
    console.error("updateClientStatus error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update client status.",
      error: error.message,
    });
  }
};




const onboardClient = async (req, res) => {
  try {
    const { email, password, paymentStatus } = req.body;

    const client = await Client.findById(req.params.id).select("+password");

    if (!client) {
      return res.status(404).json({
        success: false,
        message: "Client not found.",
      });
    }

    const resolvedEmail = (email || client.email || "").trim().toLowerCase();
    if (!resolvedEmail) {
      return res.status(400).json({
        success: false,
        message: "Email is required.",
      });
    }

    const hasCustomPassword = Boolean(password && String(password).trim());
    const generatedPassword = hasCustomPassword ? null : generateSixDigitPassword();
    const finalPassword = hasCustomPassword
      ? String(password).trim()
      : generatedPassword;

    if (finalPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters.",
      });
    }

    client.email = resolvedEmail;
    client.password = finalPassword;
    client.isOnboarded = true;
    client.status = "approved";
    if (paymentStatus) {
      client.paymentStatus = String(paymentStatus).toLowerCase();
    }

    await client.save();

    return res.status(200).json({
      success: true,
      message: `${client.name} onboarded successfully!`,
      generatedPassword,
      data: {
        _id: client._id,
        clientId: client.clientId,
        name: client.name,
        email: client.email,
        companyName: client.companyName,
        city: client.city,
        isOnboarded: client.isOnboarded,
        status: client.status,
        paymentStatus: client.paymentStatus,
        ...(generatedPassword ? { generatedPassword } : {}),
      },
    });
  } catch (error) {
    console.error("onboardClient error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error. Please try again.",
    });
  }
};


const autoOnboardPaidClient = async ({
  clientId,
  name,
  mobile,
  companyName,
  city,
  email,
  paymentStatus,
}) => {
  if (String(paymentStatus || "").toUpperCase() !== "PAID" || !email) {
    return null;
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanMobile = String(mobile || "").replace(/\D/g, "");
  const cleanCompany = (companyName || name || "N/A").trim();
  const cleanCity = (city || "N/A").trim();
  const cleanName = (name || "Client").trim();

  const orConditions = [{ email: cleanEmail }];
  if (cleanMobile && cleanCompany) {
    orConditions.push({ mobile: cleanMobile, companyName: cleanCompany });
  }
  if (clientId) {
    orConditions.push({ clientId });
  }

  let client = await Client.findOne({ $or: orConditions }).select("+password");

  if (client) {
    let generatedPassword = null;
    if (!client.isOnboarded || !client.password) {
      generatedPassword = generateSixDigitPassword();
      client.password = generatedPassword;
    }
    if (!client.email) {
      client.email = cleanEmail;
    }
    client.isOnboarded = true;
    client.status = "approved";
    client.paymentStatus = "paid";
    await client.save();
    return { client, generatedPassword };
  }

  const generatedPassword = generateSixDigitPassword();
  const resolvedClientId = clientId || (await generateClientId());

  client = await Client.create({
    clientId: resolvedClientId,
    name: cleanName,
    mobile: cleanMobile,
    companyName: cleanCompany,
    city: cleanCity,
    email: cleanEmail,
    password: generatedPassword,
    isOnboarded: true,
    status: "approved",
    paymentStatus: "paid",
  });

  return { client, generatedPassword };
};
    




module.exports = {
  registerClient,
  getClients,
  getClientById,
  getClientByClientId,
  updateClientStatus,
  onboardClient,
  autoOnboardPaidClient,
  loginClient,
  getMyPlan,
  getMyProfile,
  getPaymentGateway,
  savePaymentGateway,
};