const express = require("express");
const router = express.Router();
const {
  getPlans,
  upsertPlan,
  validateCoupon,
  calculateQuote,
  createOrder,
  verifyPayment,
  markPaymentFailed,
  createCallbackRequest,
  getOrders,
  getOrderById,
  getCoupons,
  upsertCoupon,
  createRazorpayOrder,
  verifyAndIncreaseEmployeeLimit,
  renewOrder,
  adminCreateClientOrder,
} = require("../controller/pricing.controller");

// Plans
router.get("/plans", getPlans);
router.post("/plans", upsertPlan);

// Coupons & Quotes
router.get("/coupons", getCoupons);
router.post("/coupons", upsertCoupon);
router.post("/validate-coupon", validateCoupon);
router.post("/calculate", calculateQuote);

// Checkout & Orders
router.post("/create-order", createOrder);
router.post("/verify-payment", verifyPayment);
router.post("/payment-failed", markPaymentFailed);
router.post("/callback-request", createCallbackRequest);
router.get("/orders", getOrders);
router.get("/orders/:id", getOrderById);

router.post("/create-razorpay-order", createRazorpayOrder);

router.post("/increase-employee-limit", verifyAndIncreaseEmployeeLimit);

router.post("/orders/:id/renew", renewOrder);
router.post("/admin-order", adminCreateClientOrder);

module.exports = router;
