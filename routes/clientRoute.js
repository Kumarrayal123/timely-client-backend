// const express = require("express");
// const router = express.Router();
// const {
//   registerClient,
//   getClients,
//   getClientById,
//   getClientByClientId,
//   updateClientStatus,
//   onboardClient,
//   loginClient,
// } = require("../controller/clientController");

// // Public
// router.post("/client-register", registerClient);
// router.post("/client-login", loginClient);



// // Admin
// router.get("/clients", getClients);
// // router.patch("/client-onboard/:id", onboardClient);
// router.put("/clients/:id/onboard", onboardClient);
// router.patch("/clients/:id/status", updateClientStatus);
// router.get("/clients/by-client-id/:clientId", getClientByClientId); // 🔍 search by CLI-XXXX
// router.get("/clients/:id", getClientById);

// module.exports = router;




const express = require("express");
const router = express.Router();
const {
  registerClient,
  getClients,
  getClientById,
  getClientByClientId,
  updateClientStatus,
  onboardClient,
  loginClient,
  getMyPlan,
  getMyProfile,
} = require("../controller/clientController");

// Public
router.post("/client-register", registerClient);
router.post("/client-auth/login", loginClient);

// Admin
router.get("/clients", getClients);
router.put("/clients/:id/onboard", onboardClient);
router.patch("/clients/:id/status", updateClientStatus);
router.get("/clients/by-client-id/:clientId", getClientByClientId);
router.get("/clients/:id", getClientById);

router.get("/clients/myplan/:clientId", getMyPlan);
router.get("/clients/myprofile/:clientId", getMyProfile);


module.exports = router;