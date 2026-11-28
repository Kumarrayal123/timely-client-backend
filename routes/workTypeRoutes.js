const express = require("express");
const router = express.Router();

const {
  createWorkType,
  getAllWorkTypes,
  getWorkTypeById,
  updateWorkType,
  deleteWorkType,
  assignWorkToEmployee,
  getWorkAssignments,
  updateWorkAssignment,
  deleteWorkAssignment,
  getUnifiedWorkspaceData,
  clearWorkspaceCacheEndpoint,
} = require("../controller/workTypeController");

// ═══════════════════════════════════════════════
// ⚡ STATIC / SPECIFIC ROUTES — SABSE PEHLE
// (ye /:id se upar hone chahiye, warna conflict)
// ═══════════════════════════════════════════════
router.get("/workspace-data", getUnifiedWorkspaceData);
router.post("/clear-cache", clearWorkspaceCacheEndpoint);

// ═══════════════════════════════════════════════
// COLLECTION ROUTES
// ═══════════════════════════════════════════════
router.post("/", createWorkType);
router.get("/all", getAllWorkTypes);
router.get("/assignments", getWorkAssignments); // ⚠️ /:id se pehle

// ═══════════════════════════════════════════════
// DYNAMIC /:id ROUTES — SABSE NEECHE
// ═══════════════════════════════════════════════
router.get("/:id", getWorkTypeById);
router.put("/:id", updateWorkType);
router.delete("/:id", deleteWorkType);

// ── Work Assignment sub-routes ──
router.post("/:id/assign", assignWorkToEmployee);
router.put("/:id/assignments/:assignmentId", updateWorkAssignment);
router.delete("/:id/assignments/:assignmentId", deleteWorkAssignment);

module.exports = router;