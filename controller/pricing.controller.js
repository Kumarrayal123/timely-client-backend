const crypto = require("crypto");
const Razorpay = require("razorpay");
const PricingPlan = require("../models/PricingPlan");
const PricingCoupon = require("../models/PricingCoupon");
const PricingOrder = require("../models/PricingOrder");
const Client = require("../models/Client");


const ALLOWED_PERIODS = [1, 6, 12, 48];
const GST_RATE = 0.18;

const DEFAULT_PLANS = [
  {
    planId: "single-doctor-opd",
    name: "Solo",
    subName: "One doctor, one location",
    tag: "Starter",
    blurb:
      "A Modernised, Fully Customisable & Self-Manageable Clinic Website on the TIMELY HEALTH CARE Platform.",
    price: { old: 100, now: 59, unit: "day" },
    cta: "Get Started",
    featured: false,
    sortOrder: 1,
    isActive: true,
    groups: [
      {
        title: "Your Own Clinic Website",
        items: [
          {
            label: "Self Manageable website",
            subItems: ["Manage as you want"],
          },
          {
            label: "OPD management",
            subItems: [
              "Customer add & records",
              "Services management",
              "Payment management",
              "Create Billing / invoices",
              "Create Prescription",
              "Discount management",
              "Customer/Doctor management",
            ],
          },
        ],
      },
    ],
  },
  {
    planId: "timely-membership",
    name: "Timely Membership",
    subName: "Complete clinic suite",
    tag: "Best Value",
    blurb:
      "The complete clinic suite — website, OPD and HR in one membership, with camp updates and basic hiring support for your growing team.",
    price: { old: 200, now: 99, unit: "day" },
    cta: "Get Started",
    featured: true,
    sortOrder: 2,
    isActive: true,
    groups: [
      {
        title: "Everything You Need To Run & Grow",
        items: [
          {
            label: "Manageable clinic website",
            subItems: ["Self manageable website", "Manage as you want"],
          },
          {
            label: "OPD management",
            subItems: [
              "Customer add & records",
              "Services management",
              "Payment management",
              "Create Billing / invoices",
              "Create Prescription",
              "Discount management",
              "Customer/Doctor management",
            ],
          },
          {
            label: "HRMS management (up to 5 employees)",
            subItems: [
              "Employee add & records",
              "Attendance management",
              "Shift & timing management",
              "Leave management",
            ],
          },
          {
            label: "Camp updates",
            subItems: ["Publish camp details", "Update camp schedules anytime"],
          },
          {
            label: "Hiring (basic)",
            subItems: ["Post basic job requirements", "Manage applicant inquiries"],
          },
        ],
      },
    ],
  },
];

const DEFAULT_COUPONS = [
  { code: "TIMELY20", type: "percent", value: 20, label: "20% OFF", minAmount: 0, isActive: true },
  { code: "SAVE500", type: "flat", value: 500, label: "₹500 OFF", minAmount: 0, isActive: true },
  { code: "WELCOME10", type: "percent", value: 10, label: "10% OFF", minAmount: 0, isActive: true },
];

const getRazorpayConfig = () => ({
  key_id: process.env.RAZORPAY_KEY_ID || "rzp_test_TQkLWUaBkiSKBY",
  key_secret: process.env.RAZORPAY_KEY_SECRET || "3uwm0uK0B5PpYpNDWZSIhPlf",
});

const getRazorpayClient = () => {
  const { key_id, key_secret } = getRazorpayConfig();
  if (!key_id || !key_secret) {
    throw new Error("Razorpay keys are not configured on the server");
  }
  return {
    client: new Razorpay({ key_id, key_secret }),
    key_id,
    key_secret,
  };
};

let seedPromise = null;
const ensureDefaultsSeeded = async () => {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      const planCount = await PricingPlan.countDocuments();
      if (planCount === 0) {
        await Promise.all(
          DEFAULT_PLANS.map((plan) =>
            PricingPlan.updateOne({ planId: plan.planId }, { $setOnInsert: plan }, { upsert: true })
          )
        );
      }
      const couponCount = await PricingCoupon.countDocuments();
      if (couponCount === 0) {
        await Promise.all(
          DEFAULT_COUPONS.map((coupon) =>
            PricingCoupon.updateOne({ code: coupon.code }, { $setOnInsert: coupon }, { upsert: true })
          )
        );
      }
    } catch (err) {
      console.error("Error seeding default pricing data:", err.message);
    } finally {
      seedPromise = null;
    }
  })();
  return seedPromise;
};

const formatPlanForClient = (plan) => ({
  _id: plan._id,
  id: plan.planId,
  name: plan.name,
  subName: plan.subName,
  tag: plan.tag,
  blurb: plan.blurb,
  price: plan.price,
  cta: plan.cta,
  featured: plan.featured,
  groups: plan.groups,
});

const validateCouponDoc = (coupon, basePrice) => {
  if (!coupon || !coupon.isActive) {
    return "Invalid or inactive coupon code. Try TIMELY20, SAVE500 or WELCOME10";
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) {
    return "This coupon code has expired";
  }
  if (coupon.usageLimit !== null && coupon.usageLimit !== undefined && coupon.usedCount >= coupon.usageLimit) {
    return "This coupon code has reached its usage limit";
  }
  if (coupon.minAmount && basePrice < coupon.minAmount) {
    return `Minimum order amount of ₹${coupon.minAmount.toLocaleString("en-IN")} required for this coupon`;
  }
  return null;
};

const computeQuote = (plan, periodMonths, coupon = null) => {
  const dailyRateNow = Number(plan.price?.now || 0);
  const dailyRateOld = Number(plan.price?.old || 0);

  const monthlyPrice = dailyRateNow * 30;
  const oldMonthlyPrice = dailyRateOld * 30;

  const basePrice = monthlyPrice * periodMonths;
  const oldBasePrice = oldMonthlyPrice * periodMonths;
  const planDiscount = Math.max(0, oldBasePrice - basePrice);

  let couponDiscount = 0;
  if (coupon) {
    if (coupon.type === "percent") {
      couponDiscount = Math.round(basePrice * (coupon.value / 100));
      if (coupon.maxDiscount !== null && coupon.maxDiscount !== undefined) {
        couponDiscount = Math.min(couponDiscount, coupon.maxDiscount);
      }
    } else if (coupon.type === "flat") {
      couponDiscount = Math.min(coupon.value, basePrice);
    }
  }

  const priceAfterCoupon = Math.max(0, basePrice - couponDiscount);
  const gstAmount = Math.round(priceAfterCoupon * GST_RATE);
  const totalAmount = priceAfterCoupon + gstAmount;

  const oldTaxes = Math.round(oldBasePrice * GST_RATE);
  const oldTotalAmount = oldBasePrice + oldTaxes;
  const totalSaved = Math.max(0, oldTotalAmount - totalAmount);
  const timelyCredits = periodMonths === 48 ? 1000 : 0;

  return {
    dailyRateOld,
    dailyRateNow,
    monthlyPrice,
    oldMonthlyPrice,
    oldBasePrice,
    planDiscount,
    basePrice,
    couponCode: coupon ? coupon.code : null,
    couponDiscount,
    priceAfterCoupon,
    gstRate: GST_RATE,
    gstAmount,
    totalAmount,
    oldTotalAmount,
    totalSaved,
    timelyCredits,
  };
};

const generateOrderNumber = () => {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `THP-${y}${m}${d}-${rand}`;
};

// GET /api/pricing/plans
exports.getPlans = async (req, res) => {
  try {
    await ensureDefaultsSeeded();
    const plans = await PricingPlan.find({ isActive: true }).sort({ sortOrder: 1, createdAt: 1 });
    return res.status(200).json({
      success: true,
      plans: plans.map(formatPlanForClient),
    });
  } catch (error) {
    console.error("Error fetching pricing plans:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch pricing plans",
      error: error.message,
    });
  }
};



// NOTE: keep your existing requires above this section exactly as they are
// (PricingOrder, Razorpay, crypto, getRazorpayConfig ...). Only the constants and the
// two exported functions below are replaced.

// Employee count and price per employee both come from the frontend (nothing hardcoded here)
const isValidIncrement = (n) => Number.isInteger(n) && n >= 1;
const isValidPrice = (p) => Number.isFinite(p) && p > 0;

// amount in paise = employees * pricePerEmployee * 100
const calcAmountPaise = (inc, pricePerEmployee) =>
  Math.round(inc * pricePerEmployee * 100);

// "HRMS management (up to 5 employees)" -> 5
const getLimitFromProducts = (products) => {
  for (const p of products || []) {
    const m = String((p && p.label) || "").match(/up\s*to\s*(\d+)\s*employees?/i);
    if (m) return Number(m[1]);
  }
  return null;
};

// "HRMS management (up to 5 employees)" -> "HRMS management (up to 10 employees)"
const syncEmployeeLimitLabel = (pricingOrder, newLimit) => {
  let changed = false;
  (pricingOrder.products || []).forEach((p) => {
    if (p && typeof p.label === "string" && /up\s*to\s*\d+\s*employees?/i.test(p.label)) {
      p.label = p.label.replace(
        /(up\s*to\s*)\d+(\s*employees?)/i,
        (_, a, b) => `${a}${newLimit}${b}`
      );
      changed = true;
    }
  });
  if (changed) pricingOrder.markModified("products");
};

// ─────────────────────────────────────────────
// POST /api/pricing/create-razorpay-order
// Body: { pricingOrderId, increment, pricePerEmployee }
// ─────────────────────────────────────────────
exports.createRazorpayOrder = async (req, res) => {
  try {
    const { pricingOrderId, increment, pricePerEmployee } = req.body;

    if (!pricingOrderId) {
      return res.status(400).json({
        success: false,
        message: "pricingOrderId required",
      });
    }

    const inc = Number(increment);
    if (!isValidIncrement(inc)) {
      return res.status(400).json({
        success: false,
        message: "Invalid increment. Enter a whole number of employees (minimum 1)",
      });
    }

    const price = Number(pricePerEmployee);
    if (!isValidPrice(price)) {
      return res.status(400).json({
        success: false,
        message: "pricePerEmployee required",
      });
    }

    const pricingOrder = await PricingOrder.findById(pricingOrderId);
    if (!pricingOrder) {
      return res.status(404).json({
        success: false,
        message: "Pricing order not found",
      });
    }

    // employees * pricePerEmployee (sent by frontend) -> paise
    const amount = calcAmountPaise(inc, price);

    const cfg = getRazorpayConfig();
    const razorpay = new Razorpay({
      key_id: cfg.key_id,
      key_secret: cfg.key_secret,
    });

    const rzpOrder = await razorpay.orders.create({
      amount,
      currency: "INR",
      receipt: `emp_${pricingOrderId}_${Date.now()}`,
      notes: {
        pricingOrderId: String(pricingOrderId),
        increment: String(inc),
        pricePerEmployee: String(price),
      },
    });

    // save pending order id
    pricingOrder.razorpayOrderId = rzpOrder.id;
    // an already PAID plan must not be flipped back to "pending" just because
    // the user opened (or cancelled) the upgrade popup
    if (pricingOrder.paymentStatus !== "paid") {
      pricingOrder.paymentStatus = "pending";
    }
    await pricingOrder.save();

    return res.json({
      success: true,
      order: rzpOrder,
      key_id: cfg.key_id,
      amount,
      pricingOrderId,
      increment: inc,
      pricePerEmployee: price,
    });
  } catch (err) {
    console.error("createRazorpayOrder error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to create Razorpay order",
    });
  }
};

// ─────────────────────────────────────────────
// POST /api/pricing/increase-employee-limit
// Body: { pricingOrderId, increment, razorpay_order_id, razorpay_payment_id, razorpay_signature }
// ─────────────────────────────────────────────
exports.verifyAndIncreaseEmployeeLimit = async (req, res) => {
  try {
    const {
      pricingOrderId,
      increment,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body;

    if (
      !pricingOrderId ||
      !increment ||
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !razorpay_signature
    ) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields",
      });
    }

    const inc = Number(increment);
    if (!isValidIncrement(inc)) {
      return res.status(400).json({
        success: false,
        message: "Invalid increment",
      });
    }

    // ✅ Verify Razorpay signature
    const cfg = getRazorpayConfig();
    const expectedSignature = crypto
      .createHmac("sha256", cfg.key_secret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment signature",
      });
    }

    // ✅ Make sure the paid order really was for this increment / this plan
    // (client-sent `increment` must match what was actually charged; the price
    // is read from the Razorpay order notes saved at order creation)
    const razorpay = new Razorpay({
      key_id: cfg.key_id,
      key_secret: cfg.key_secret,
    });
    const rzpOrder = await razorpay.orders.fetch(razorpay_order_id);
    const paidPrice = Number(rzpOrder.notes?.pricePerEmployee);
    if (
      !isValidPrice(paidPrice) ||
      Number(rzpOrder.amount) !== calcAmountPaise(inc, paidPrice) ||
      String(rzpOrder.notes?.increment) !== String(inc) ||
      String(rzpOrder.notes?.pricingOrderId) !== String(pricingOrderId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment does not match the requested employee increment",
      });
    }

    const pricingOrder = await PricingOrder.findById(pricingOrderId);
    if (!pricingOrder) {
      return res.status(404).json({
        success: false,
        message: "Pricing order not found",
      });
    }

    // ✅ Same payment must not add employees twice
    const alreadyApplied = (pricingOrder.paymentHistory || []).some(
      (h) => h.razorpayPaymentId === razorpay_payment_id
    );
    if (alreadyApplied) {
      return res.json({
        success: true,
        message: "Employee limit already updated for this payment",
        employeeLimit: pricingOrder.employeeLimit,
        pricingOrder,
      });
    }

    // ✅ Increment employee limit
    const currentLimit =
      Number(pricingOrder.employeeLimit) > 0
        ? Number(pricingOrder.employeeLimit)
        : getLimitFromProducts(pricingOrder.products) || 5;
    pricingOrder.employeeLimit = currentLimit + inc;

    // ✅ Keep plan text in sync: "HRMS management (up to 5 employees)" -> "(up to 10 employees)"
    syncEmployeeLimitLabel(pricingOrder, pricingOrder.employeeLimit);

    pricingOrder.razorpayOrderId = razorpay_order_id;
    pricingOrder.razorpayPaymentId = razorpay_payment_id;
    pricingOrder.paymentStatus = "paid";
    pricingOrder.lastPaymentDate = new Date();
    pricingOrder.paymentHistory = pricingOrder.paymentHistory || [];
    pricingOrder.paymentHistory.push({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      amount: Number(rzpOrder.amount),
      increment: inc,
      paidAt: new Date(),
    });

    await pricingOrder.save();

    return res.json({
      success: true,
      message: "Employee limit updated successfully",
      employeeLimit: pricingOrder.employeeLimit,
      pricingOrder,
    });
  } catch (err) {
    console.error("verifyAndIncreaseEmployeeLimit error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to update employee limit",
    });
  }
};

// POST /api/pricing/plans
exports.upsertPlan = async (req, res) => {
  try {
    const { planId, name, subName, tag, blurb, price, cta, featured, groups, sortOrder, isActive } = req.body;
    if (!planId || !name || !price || price.now === undefined || price.old === undefined) {
      return res.status(400).json({
        success: false,
        message: "planId, name, price.old, and price.now are required",
      });
    }

    const updated = await PricingPlan.findOneAndUpdate(
      { planId: String(planId).trim().toLowerCase() },
      {
        planId: String(planId).trim().toLowerCase(),
        name: name.trim(),
        subName: subName || "",
        tag: tag || "",
        blurb: blurb || "",
        price: {
          old: Number(price.old),
          now: Number(price.now),
          unit: price.unit || "day",
        },
        cta: cta || "Get Started",
        featured: Boolean(featured),
        groups: Array.isArray(groups) ? groups : [],
        sortOrder: Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 0,
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json({
      success: true,
      message: "Pricing plan saved successfully",
      plan: formatPlanForClient(updated),
    });
  } catch (error) {
    console.error("Error saving pricing plan:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to save pricing plan",
      error: error.message,
    });
  }
};

// POST /api/pricing/validate-coupon
exports.validateCoupon = async (req, res) => {
  try {
    await ensureDefaultsSeeded();
    const { code, planId, period = 1 } = req.body;
    const cleanCode = String(code || "").trim().toUpperCase();

    if (!cleanCode) {
      return res.status(400).json({
        success: false,
        message: "Please enter a coupon code",
      });
    }

    const periodMonths = Number(period) || 1;
    if (!ALLOWED_PERIODS.includes(periodMonths)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subscription period. Allowed: 1, 6, 12, or 48 months",
      });
    }

    let plan = null;
    if (planId) {
      plan = await PricingPlan.findOne({ planId: String(planId).trim().toLowerCase(), isActive: true });
      if (!plan) {
        return res.status(404).json({ success: false, message: "Selected plan not found" });
      }
    }

    const basePrice = plan ? Number(plan.price.now) * 30 * periodMonths : 0;
    const coupon = await PricingCoupon.findOne({ code: cleanCode });
    const validationErr = validateCouponDoc(coupon, basePrice);

    if (validationErr) {
      return res.status(400).json({
        success: false,
        message: validationErr,
      });
    }

    const pricing = plan ? computeQuote(plan, periodMonths, coupon) : null;

    return res.status(200).json({
      success: true,
      message: `Coupon ${coupon.code} applied`,
      coupon: {
        code: coupon.code,
        type: coupon.type,
        value: coupon.value,
        label: coupon.label,
      },
      pricing,
    });
  } catch (error) {
    console.error("Error validating coupon:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to validate coupon",
      error: error.message,
    });
  }
};

// POST /api/pricing/calculate
exports.calculateQuote = async (req, res) => {
  try {
    await ensureDefaultsSeeded();
    const { planId, period = 1, couponCode } = req.body;
    const periodMonths = Number(period);

    if (!planId) {
      return res.status(400).json({ success: false, message: "planId is required" });
    }
    if (!ALLOWED_PERIODS.includes(periodMonths)) {
      return res.status(400).json({
        success: false,
        message: "Invalid period. Allowed values: 1, 6, 12, 48",
      });
    }

    const plan = await PricingPlan.findOne({ planId: String(planId).trim().toLowerCase(), isActive: true });
    if (!plan) {
      return res.status(404).json({ success: false, message: "Plan not found" });
    }

    let coupon = null;
    if (couponCode && String(couponCode).trim()) {
      const cleanCode = String(couponCode).trim().toUpperCase();
      coupon = await PricingCoupon.findOne({ code: cleanCode });
      const basePrice = Number(plan.price.now) * 30 * periodMonths;
      const err = validateCouponDoc(coupon, basePrice);
      if (err) {
        return res.status(400).json({ success: false, message: err });
      }
    }

    const pricing = computeQuote(plan, periodMonths, coupon);
    return res.status(200).json({
      success: true,
      plan: formatPlanForClient(plan),
      periodMonths,
      coupon: coupon
        ? { code: coupon.code, type: coupon.type, value: coupon.value, label: coupon.label }
        : null,
      pricing,
    });
  } catch (error) {
    console.error("Error calculating quote:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to calculate pricing",
      error: error.message,
    });
  }
};

// POST /api/pricing/create-order

// POST /api/pricing/create-order
exports.createOrder = async (req, res) => {
  try {
    await ensureDefaultsSeeded();

    const {
      planId,
      period,
      couponCode,
      customerName,
      mobile,
      email,
      clinicName,
      city,
    } = req.body;

    // Validate customer name
    if (!customerName || !String(customerName).trim()) {
      return res.status(400).json({
        success: false,
        message: "Full name is required",
      });
    }

    // Validate mobile
    const cleanDigits = String(mobile || "").replace(/\D/g, "");

    if (cleanDigits.length < 10) {
      return res.status(400).json({
        success: false,
        message: "Valid 10-digit mobile number is required",
      });
    }

    const normalizedMobile =
      cleanDigits.length > 10
        ? cleanDigits.slice(-10)
        : cleanDigits;

    // Validate period
    const periodMonths = Number(period);

    if (!ALLOWED_PERIODS.includes(periodMonths)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subscription period. Choose 1, 6, 12, or 48 months",
      });
    }

    // Find active plan
    const plan = await PricingPlan.findOne({
      planId: String(planId || "").trim().toLowerCase(),
      isActive: true,
    });

    if (!plan) {
      return res.status(404).json({
        success: false,
        message: "Selected plan not found",
      });
    }

    // Validate coupon
    let coupon = null;

    if (couponCode && String(couponCode).trim()) {
      const cleanCode = String(couponCode).trim().toUpperCase();

      coupon = await PricingCoupon.findOne({
        code: cleanCode,
      });

      const basePrice =
        Number(plan.price.now) * 30 * periodMonths;

      const validationErr = validateCouponDoc(
        coupon,
        basePrice
      );

      if (validationErr) {
        return res.status(400).json({
          success: false,
          message: validationErr,
        });
      }
    }

    // Calculate pricing
    const pricing = computeQuote(
      plan,
      periodMonths,
      coupon
    );

    const orderNumber = generateOrderNumber();

    // Normalize customer details
    const normalizedName = String(customerName).trim();

    const normalizedEmail = String(email || "")
      .trim()
      .toLowerCase();

    const normalizedClinic = String(clinicName || "").trim();
    const normalizedCity = String(city || "").trim();

    // ─────────────────────────────────────────────
    // Flatten plan.groups -> products[]
    // ─────────────────────────────────────────────
    const products = [];

    if (Array.isArray(plan.groups)) {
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

    // Generate unique Client ID inside controller
    const lastClient = await Client.findOne({
      clientId: { $regex: /^THCLI\d+$/ },
    })
      .sort({ clientId: -1 })
      .select("clientId")
      .lean();

    let nextNumber = 1;

    if (lastClient && lastClient.clientId) {
      const lastNumber = parseInt(
        lastClient.clientId.replace("THCLI", ""),
        10
      );

      nextNumber = lastNumber + 1;
    }

    const clientId = `THCLI${String(nextNumber).padStart(3, "0")}`;

    // Create Razorpay order
    const { client, key_id } = getRazorpayClient();

    const razorpayOrder = await client.orders.create({
      amount: Math.round(pricing.totalAmount * 100),
      currency: "INR",
      receipt: orderNumber,
      notes: {
        orderNumber,
        clientId,
        planId: plan.planId,
        planName: plan.name,
        periodMonths: String(periodMonths),
        customerName: normalizedName,
        mobile: normalizedMobile,
        clinicName: normalizedClinic,
      },
    });

    // Always create NEW Client
    const savedClient = await Client.create({
      clientId,
      name: normalizedName,
      mobile: normalizedMobile,
      companyName: normalizedClinic,
      email: normalizedEmail,
      city: normalizedCity,
      isOnboarded: false,
      status: "pending",
      paymentStatus: "pending",
    });

    // Create PricingOrder with SAME Client ID + products[]
    const order = await PricingOrder.create({
      clientId: clientId,
      orderNumber,
      planId: plan.planId,
      planName: plan.name,
      periodMonths,
      customerName: normalizedName,
      mobile: normalizedMobile,
      email: normalizedEmail,
      clinicName: normalizedClinic,
      city: normalizedCity,
      pricing,
      products, // 👈 products[] saved here
      paymentMethod: "razorpay",
      paymentStatus: "pending",
      razorpayOrderId: razorpayOrder.id,
      status: "pending",
    });

    // Success response
    return res.status(201).json({
      success: true,
      message: "Order and new client created successfully",

      clientCreation: {
        success: true,
        created: true,
        message: "New client successfully added to Client collection",

        savedDetails: {
          _id: savedClient._id,
          clientId: savedClient.clientId,
          name: savedClient.name,
          mobile: savedClient.mobile,
          companyName: savedClient.companyName,
          email: savedClient.email,
          city: savedClient.city,
          isOnboarded: savedClient.isOnboarded,
          status: savedClient.status,
          paymentStatus: savedClient.paymentStatus,
          createdAt: savedClient.createdAt,
        },
      },

      order: {
        success: true,
        message: "Pricing order successfully created",
        details: order,
        products, // 👈 response me bhi products
      },

      razorpayOrder: {
        id: razorpayOrder.id,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
      },

      keyId: key_id,
    });

  } catch (error) {
    console.error("Error creating pricing order:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to initiate checkout order",
      error: error.message,
    });
  }
};
// POST /api/pricing/verify-payment
exports.verifyPayment = async (req, res) => {
  try {
    const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({
        success: false,
        message: "Incomplete Razorpay payment verification details",
      });
    }

    const { key_secret } = getRazorpayConfig();
    if (!key_secret) {
      return res.status(500).json({
        success: false,
        message: "Razorpay secret is not configured on the server",
      });
    }

    const expectedSignature = crypto
      .createHmac("sha256", key_secret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest("hex");

    if (expectedSignature !== razorpaySignature) {
      return res.status(400).json({
        success: false,
        message: "Invalid Razorpay payment signature",
      });
    }

    const query = orderId ? { _id: orderId } : { razorpayOrderId };
    const order = await PricingOrder.findOne(query);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Pricing order not found",
      });
    }

    if (order.paymentStatus !== "paid") {
      const startDate = new Date();
      const endDate = new Date(startDate);
      endDate.setMonth(endDate.getMonth() + Number(order.periodMonths || 1));

      order.paymentStatus = "paid";
      order.status = "active";
      order.razorpayOrderId = razorpayOrderId;
      order.razorpayPaymentId = razorpayPaymentId;
      order.razorpaySignature = razorpaySignature;
      order.startDate = startDate;
      order.endDate = endDate;
      await order.save();

      if (order.pricing?.couponCode) {
        await PricingCoupon.updateOne(
          { code: order.pricing.couponCode },
          { $inc: { usedCount: 1 } }
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: "Payment verified and subscription activated!",
      order,
    });
  } catch (error) {
    console.error("Error verifying pricing payment:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to verify payment",
      error: error.message,
    });
  }
};

// POST /api/pricing/payment-failed
exports.markPaymentFailed = async (req, res) => {
  try {
    const { orderId, razorpayOrderId, reason } = req.body;
    const query = orderId ? { _id: orderId } : razorpayOrderId ? { razorpayOrderId } : null;
    if (!query) {
      return res.status(400).json({ success: false, message: "orderId or razorpayOrderId required" });
    }

    const order = await PricingOrder.findOne(query);
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    if (order.paymentStatus !== "paid") {
      order.paymentStatus = "failed";
      order.notes = reason ? String(reason) : "Payment failed or cancelled";
      await order.save();
    }

    return res.status(200).json({
      success: true,
      message: "Order updated",
      order,
    });
  } catch (error) {
    console.error("Error updating failed payment:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update order status",
      error: error.message,
    });
  }
};

// POST /api/pricing/callback-request
exports.createCallbackRequest = async (req, res) => {
  try {
    await ensureDefaultsSeeded();
    const {
      planId,
      period = 1,
      couponCode,
      customerName,
      mobile,
      email,
      clinicName,
      city,
      notes,
    } = req.body;

    if (!customerName || !String(customerName).trim()) {
      return res.status(400).json({ success: false, message: "Full name is required" });
    }

    const cleanDigits = String(mobile || "").replace(/\D/g, "");
    if (cleanDigits.length < 10) {
      return res.status(400).json({ success: false, message: "Valid 10-digit mobile number is required" });
    }
    const normalizedMobile = cleanDigits.length > 10 ? cleanDigits.slice(-10) : cleanDigits;

    const periodMonths = Number(period) || 1;
    if (!ALLOWED_PERIODS.includes(periodMonths)) {
      return res.status(400).json({ success: false, message: "Invalid subscription period" });
    }

    const plan = await PricingPlan.findOne({ planId: String(planId || "").trim().toLowerCase(), isActive: true });
    if (!plan) {
      return res.status(404).json({ success: false, message: "Selected plan not found" });
    }

    let coupon = null;
    if (couponCode && String(couponCode).trim()) {
      const cleanCode = String(couponCode).trim().toUpperCase();
      coupon = await PricingCoupon.findOne({ code: cleanCode });
      const basePrice = Number(plan.price.now) * 30 * periodMonths;
      const err = validateCouponDoc(coupon, basePrice);
      if (err) {
        return res.status(400).json({ success: false, message: err });
      }
    }

    const pricing = computeQuote(plan, periodMonths, coupon);
    const orderNumber = generateOrderNumber();

    const order = await PricingOrder.create({
      orderNumber,
      planId: plan.planId,
      planName: plan.name,
      periodMonths,
      customerName: String(customerName).trim(),
      mobile: normalizedMobile,
      email: String(email || "").trim().toLowerCase(),
      clinicName: String(clinicName || "").trim(),
      city: String(city || "").trim(),
      pricing,
      paymentMethod: "callback",
      paymentStatus: "pending",
      status: "pending",
      notes: String(notes || "Callback / invoice requested from pricing checkout").trim(),
    });

    return res.status(201).json({
      success: true,
      message: "Callback request submitted! Our team will reach out shortly.",
      order,
    });
  } catch (error) {
    console.error("Error creating callback request:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to submit callback request",
      error: error.message,
    });
  }
};



// GET /api/pricing/orders
exports.getOrders = async (req, res) => {
  try {
    const { mobile, status, paymentStatus } = req.query;
    const filter = {};
    if (mobile) {
      const digits = String(mobile).replace(/\D/g, "");
      const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
      filter.mobile = last10;
    }
    if (status) filter.status = status;
    if (paymentStatus) filter.paymentStatus = paymentStatus;

    const orders = await PricingOrder.find(filter).sort({ createdAt: -1 }).limit(100);
    return res.status(200).json({ success: true, orders });
  } catch (error) {
    console.error("Error fetching pricing orders:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch pricing orders",
      error: error.message,
    });
  }
};

// GET /api/pricing/orders/:id
exports.getOrderById = async (req, res) => {
  try {
    const { id } = req.params;
    const mongoose = require("mongoose");
    const query = mongoose.Types.ObjectId.isValid(id)
      ? { $or: [{ _id: id }, { orderNumber: id }] }
      : { orderNumber: id };

    const order = await PricingOrder.findOne(query);
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }
    return res.status(200).json({ success: true, order });
  } catch (error) {
    console.error("Error fetching pricing order:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch pricing order",
      error: error.message,
    });
  }
};

// GET /api/pricing/coupons
exports.getCoupons = async (req, res) => {
  try {
    await ensureDefaultsSeeded();
    const coupons = await PricingCoupon.find({ isActive: true }).sort({ createdAt: -1 });
    return res.status(200).json({ success: true, coupons });
  } catch (error) {
    console.error("Error fetching coupons:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch coupons",
      error: error.message,
    });
  }
};

// POST /api/pricing/coupons
exports.upsertCoupon = async (req, res) => {
  try {
    const { code, type, value, label, minAmount, maxDiscount, expiresAt, usageLimit, isActive } = req.body;
    if (!code || !type || value === undefined || !label) {
      return res.status(400).json({
        success: false,
        message: "code, type, value, and label are required",
      });
    }

    const cleanCode = String(code).trim().toUpperCase();
    const coupon = await PricingCoupon.findOneAndUpdate(
      { code: cleanCode },
      {
        code: cleanCode,
        type,
        value: Number(value),
        label: String(label).trim(),
        minAmount: Number(minAmount || 0),
        maxDiscount: maxDiscount !== undefined && maxDiscount !== null ? Number(maxDiscount) : null,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        usageLimit: usageLimit !== undefined && usageLimit !== null ? Number(usageLimit) : null,
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json({
      success: true,
      message: "Coupon saved successfully",
      coupon,
    });
  } catch (error) {
    console.error("Error saving coupon:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to save coupon",
      error: error.message,
    });
  }
};




// POST /api/pricing/orders/:id/renew
exports.renewOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const { periodMonths, notes } = req.body || {};
    const mongoose = require("mongoose");

    const query = mongoose.Types.ObjectId.isValid(id)
      ? { $or: [{ _id: id }, { orderNumber: id }] }
      : { orderNumber: id };

    const order = await PricingOrder.findOne(query);
    if (!order) {
      return res.status(404).json({ success: false, message: "Subscription order not found" });
    }

    const months = Number(periodMonths) || Number(order.periodMonths) || 1;
    const now = new Date();
    const baseDate =
      order.endDate && new Date(order.endDate) > now ? new Date(order.endDate) : now;

    const newEndDate = new Date(baseDate);
    newEndDate.setMonth(newEndDate.getMonth() + months);

    if (!order.startDate) {
      order.startDate = now;
    }
    order.endDate = newEndDate;
    order.periodMonths = months;
    order.status = "active";
    order.paymentStatus = "paid";
    if (notes && String(notes).trim()) {
      const prefix = order.notes ? `${order.notes}\n` : "";
      order.notes = `${prefix}[Renewed ${now.toISOString().slice(0, 10)} +${months}m] ${String(notes).trim()}`;
    }

    await order.save();

    return res.status(200).json({
      success: true,
      message: `Subscription renewed for ${months} month(s)`,
      order,
    });
  } catch (error) {
    console.error("Error renewing subscription:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to renew subscription",
      error: error.message,
    });
  }
};

// POST /api/pricing/admin-order
// Admin-initiated client registration + plan purchase + optional immediate approval/onboarding
exports.adminCreateClientOrder = async (req, res) => {
  try {
    await ensureDefaultsSeeded();

    const {
      existingClientId,
      planId,
      period,
      couponCode,
      customerName,
      doctorName,
      mobile,
      email,
      clinicName,
      city,
      paymentStatus: requestedPaymentStatus,
      approvalStatus: requestedApprovalStatus,
      onboardNow,
      password,
      notes,
    } = req.body || {};

    const hasPlan = Boolean(planId && String(planId).trim());
    let periodMonths = Number(period);
    let plan = null;
    let coupon = null;
    let pricing = null;
    let products = [];

    if (hasPlan) {
      if (!ALLOWED_PERIODS.includes(periodMonths)) {
        return res.status(400).json({
          success: false,
          message: "Invalid subscription period. Choose 1, 6, 12, or 48 months",
        });
      }

      plan = await PricingPlan.findOne({
        planId: String(planId).trim().toLowerCase(),
        isActive: true,
      });

      if (!plan) {
        return res.status(404).json({
          success: false,
          message: "Selected plan not found",
        });
      }

      if (couponCode && String(couponCode).trim()) {
        const cleanCode = String(couponCode).trim().toUpperCase();
        coupon = await PricingCoupon.findOne({ code: cleanCode });
        const basePrice = Number(plan.price.now) * 30 * periodMonths;
        const validationErr = validateCouponDoc(coupon, basePrice);
        if (validationErr) {
          return res.status(400).json({
            success: false,
            message: validationErr,
          });
        }
      }

      pricing = computeQuote(plan, periodMonths, coupon);

      if (Array.isArray(plan.groups)) {
        plan.groups.forEach((group) => {
          if (Array.isArray(group.items)) {
            group.items.forEach((item) => {
              products.push({
                groupTitle: group.title || "",
                label: item.label || "",
                subItems: Array.isArray(item.subItems) ? item.subItems : [],
              });
            });
          }
        });
      }
    }

    const normalizedPaymentStatus =
      String(requestedPaymentStatus || "paid").toLowerCase() === "pending"
        ? "pending"
        : "paid";

    const shouldOnboard = Boolean(onboardNow);
    const normalizedApprovalStatus = shouldOnboard
      ? "approved"
      : ["pending", "approved", "rejected", "inactive"].includes(
          String(requestedApprovalStatus || "").toLowerCase()
        )
      ? String(requestedApprovalStatus).toLowerCase()
      : "pending";

    let clientDoc = null;
    let generatedPassword = null;

    if (existingClientId) {
      const mongoose = require("mongoose");
      const query = mongoose.Types.ObjectId.isValid(existingClientId)
        ? { _id: existingClientId }
        : { clientId: String(existingClientId).trim() };

      clientDoc = await Client.findOne(query).select("+password");
      if (!clientDoc) {
        return res.status(404).json({
          success: false,
          message: "Existing client not found",
        });
      }

      if (email && String(email).trim()) {
        clientDoc.email = String(email).trim().toLowerCase();
      }
      if (doctorName && String(doctorName).trim()) {
        clientDoc.doctorName = String(doctorName).trim();
      }
      clientDoc.paymentStatus = normalizedPaymentStatus;
      clientDoc.status = normalizedApprovalStatus;

      if (shouldOnboard && !clientDoc.isOnboarded) {
        if (!clientDoc.email) {
          return res.status(400).json({
            success: false,
            message: "Email is required to onboard client",
          });
        }
        const customPwd = password ? String(password).trim() : "";
        if (customPwd && customPwd.length < 6) {
          return res.status(400).json({
            success: false,
            message: "Password must be at least 6 characters",
          });
        }
        generatedPassword = customPwd || String(crypto.randomInt(100000, 1000000));
        clientDoc.password = generatedPassword;
        clientDoc.isOnboarded = true;
      }

      await clientDoc.save();
    } else {
      if (!customerName || !String(customerName).trim()) {
        return res.status(400).json({
          success: false,
          message: "Full name is required",
        });
      }

      const cleanDigits = String(mobile || "").replace(/\D/g, "");
      if (cleanDigits.length < 10) {
        return res.status(400).json({
          success: false,
          message: "Valid 10-digit mobile number is required",
        });
      }
      const normalizedMobile =
        cleanDigits.length > 10 ? cleanDigits.slice(-10) : cleanDigits;

      const normalizedName = String(customerName).trim();
      const normalizedDoctor = String(doctorName || "").trim();
      const normalizedEmail = String(email || "").trim().toLowerCase();
      const normalizedClinic = String(clinicName || "").trim();
      const normalizedCity = String(city || "").trim();

      if (!normalizedClinic) {
        return res.status(400).json({
          success: false,
          message: "Clinic / Company name is required",
        });
      }

      if (shouldOnboard && !normalizedEmail) {
        return res.status(400).json({
          success: false,
          message: "Email is required to onboard client immediately",
        });
      }

      if (normalizedEmail) {
        const emailExists = await Client.findOne({ email: normalizedEmail });
        if (emailExists) {
          return res.status(409).json({
            success: false,
            message: `A client with email ${normalizedEmail} already exists (${emailExists.clientId || emailExists.name}).`,
          });
        }
      }

      if (shouldOnboard) {
        const customPwd = password ? String(password).trim() : "";
        if (customPwd && customPwd.length < 6) {
          return res.status(400).json({
            success: false,
            message: "Password must be at least 6 characters",
          });
        }
        generatedPassword = customPwd || String(crypto.randomInt(100000, 1000000));
      }

      const lastClient = await Client.findOne({
        clientId: { $regex: /^THCLI\d+$/ },
      })
        .sort({ clientId: -1 })
        .select("clientId")
        .lean();

      let nextNumber = 1;
      if (lastClient && lastClient.clientId) {
        const lastNumber = parseInt(lastClient.clientId.replace("THCLI", ""), 10);
        if (!Number.isNaN(lastNumber)) {
          nextNumber = lastNumber + 1;
        }
      }
      const clientId = `THCLI${String(nextNumber).padStart(3, "0")}`;

      clientDoc = await Client.create({
        clientId,
        name: normalizedName,
        ...(normalizedDoctor ? { doctorName: normalizedDoctor } : {}),
        mobile: normalizedMobile,
        companyName: normalizedClinic,
        city: normalizedCity,
        ...(normalizedEmail ? { email: normalizedEmail } : {}),
        ...(generatedPassword ? { password: generatedPassword } : {}),
        isOnboarded: shouldOnboard,
        status: normalizedApprovalStatus,
        paymentStatus: normalizedPaymentStatus,
      });
    }

    const isPaid = normalizedPaymentStatus === "paid";
    let order = null;

    if (hasPlan && plan) {
      const orderNumber = generateOrderNumber();
      const startDate = isPaid ? new Date() : null;
      const endDate = isPaid ? new Date(startDate) : null;
      if (endDate) {
        endDate.setMonth(endDate.getMonth() + periodMonths);
      }

      order = await PricingOrder.create({
        clientId: clientDoc.clientId,
        orderNumber,
        planId: plan.planId,
        planName: plan.name,
        periodMonths,
        customerName: clientDoc.name,
        mobile: clientDoc.mobile,
        email: clientDoc.email || "",
        clinicName: clientDoc.companyName || "",
        city: clientDoc.city || "",
        pricing,
        products,
        paymentMethod: "admin",
        paymentStatus: normalizedPaymentStatus,
        status: isPaid ? "active" : "pending",
        startDate,
        endDate,
        notes: notes ? String(notes).trim() : "Created from Admin Panel",
      });

      if (isPaid && coupon) {
        await PricingCoupon.updateOne(
          { code: coupon.code },
          { $inc: { usedCount: 1 } }
        );
      }
    }

    const safeClient = clientDoc.toObject();
    delete safeClient.password;

    return res.status(201).json({
      success: true,
      message: order
        ? `Client ${clientDoc.clientId} & plan order ${order.orderNumber} created successfully.`
        : `Client ${clientDoc.clientId} created successfully.`,
      client: safeClient,
      ...(order ? { order } : {}),
      ...(generatedPassword ? { generatedPassword } : {}),
    });
  } catch (error) {
    console.error("Error in adminCreateClientOrder:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create client and plan order",
      error: error.message,
    });
  }
};