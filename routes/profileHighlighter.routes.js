const express = require('express');
const router = express.Router();
const {
  getHighlightedDoctors,
  toggleDoctorStar,
  updateHighlighterStatus,
} = require('../controller/profileHighlighter.controller');

// GET /api/profile-highlighter
router.get('/', getHighlightedDoctors);

// PATCH /api/profile-highlighter/:id/star
router.patch('/:id/star', toggleDoctorStar);

// PATCH /api/profile-highlighter/:id/status
router.patch('/:id/status', updateHighlighterStatus);

module.exports = router;
