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

// @desc    Update client approval status
// @route   PATCH /api/clients/:id/status
const updateClientStatus = async (req, res) => {
  try {
    const { status } = req.body;

    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be approved or rejected.",
      });
    }

    const client = await Client.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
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
    });
  }
};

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
const onboardClient = async (req, res) => {
  try {
    const { email, password, paymentStatus } = req.body;
    const isPaid = String(paymentStatus || "").toUpperCase() === "PAID";

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required.",
      });
    }

    const finalPassword =
      password && String(password).trim()
        ? String(password)
        : isPaid
          ? generateRandomPassword(8)
          : "";

    if (!finalPassword) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    if (finalPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters.",
      });
    }

    const emailExists = await Client.findOne({
      email: email.trim().toLowerCase(),
      _id: { $ne: req.params.id },
    });

    if (emailExists) {
      return res.status(409).json({
        success: false,
        message: "This email is already used by another client.",
      });
    }

    const client = await Client.findById(req.params.id);

    if (!client) {
      return res.status(404).json({
        success: false,
        message: "Client not found.",
      });
    }

    client.email = email.trim().toLowerCase();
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

/**
 * Automatically create or onboard a Client record when paymentStatus is PAID.
 * Generates a random password if the client is not yet onboarded.
 */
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
      generatedPassword = generateRandomPassword(8);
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

  const generatedPassword = generateRandomPassword(8);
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

module.exports = {
  registerClient,
  getClients,
  getClientById,
  getClientByClientId,
  updateClientStatus,
  onboardClient,
  autoOnboardPaidClient,
  loginClient,
};