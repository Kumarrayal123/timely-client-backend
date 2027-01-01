const Doctor = require('../models/Doctor');

// GET /api/profile-highlighter
const getHighlightedDoctors = async (req, res) => {
  try {
    const {
      clientId,
      specialization,
      status,
      highlighterStatus,
      isHighlighted,
      search,
      limit = 200,
      page = 1,
    } = req.query;

    const filter = {};
    const effectiveClientId = clientId || req.clientId;
    if (effectiveClientId) filter.clientId = effectiveClientId;
    if (specialization) filter.specialization = specialization;
    if (status) filter.status = status;
    if (highlighterStatus) filter.highlighterStatus = highlighterStatus;
    if (isHighlighted === 'true') filter.isHighlighted = true;
    if (isHighlighted === 'false') filter.isHighlighted = false;

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { specialization: { $regex: search, $options: 'i' } },
        { clientId: { $regex: search, $options: 'i' } },
      ];
    }

    const parsedLimit = Math.max(1, parseInt(limit, 10) || 200);
    const parsedPage = Math.max(1, parseInt(page, 10) || 1);
    const skip = (parsedPage - 1) * parsedLimit;

    const [doctors, totalCount] = await Promise.all([
      Doctor.find(filter)
        .sort({ isHighlighted: -1, createdAt: -1 })
        .skip(skip)
        .limit(parsedLimit),
      Doctor.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Profile highlighter doctors fetched successfully',
      data: doctors,
      pagination: {
        total: totalCount,
        page: parsedPage,
        limit: parsedLimit,
        totalPages: Math.ceil(totalCount / parsedLimit),
      },
    });
  } catch (error) {
    console.error('Error fetching profile highlighter doctors:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch profile highlighter doctors',
      error: error.message,
    });
  }
};

// PATCH /api/profile-highlighter/:id/star
const toggleDoctorStar = async (req, res) => {
  try {
    const { id } = req.params;
    const doctor = await Doctor.findById(id);
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found',
      });
    }

    const nextStar =
      typeof req.body?.isHighlighted === 'boolean'
        ? req.body.isHighlighted
        : !doctor.isHighlighted;

    doctor.isHighlighted = nextStar;
    if (req.body?.highlighterStatus && ['active', 'inactive'].includes(req.body.highlighterStatus)) {
      doctor.highlighterStatus = req.body.highlighterStatus;
    } else if (nextStar && doctor.highlighterStatus !== 'active') {
      doctor.highlighterStatus = 'active';
    } else if (!nextStar) {
      doctor.highlighterStatus = 'inactive';
    }

    await doctor.save();

    return res.status(200).json({
      success: true,
      message: nextStar ? 'Doctor highlighted' : 'Doctor unhighlighted',
      data: doctor,
    });
  } catch (error) {
    console.error('Error toggling doctor star:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update doctor highlight star',
      error: error.message,
    });
  }
};

// PATCH /api/profile-highlighter/:id/status
const updateHighlighterStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const nextStatus = req.body?.highlighterStatus || req.body?.status;

    if (!['active', 'inactive'].includes(nextStatus)) {
      return res.status(400).json({
        success: false,
        message: "highlighterStatus must be 'active' or 'inactive'",
      });
    }

    const doctor = await Doctor.findById(id);
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found',
      });
    }

    doctor.highlighterStatus = nextStatus;
    if (nextStatus === 'active' && !doctor.isHighlighted) {
      doctor.isHighlighted = true;
    } else if (nextStatus === 'inactive' && doctor.isHighlighted) {
      doctor.isHighlighted = false;
    }

    await doctor.save();

    return res.status(200).json({
      success: true,
      message: `Profile highlighter marked as ${nextStatus}`,
      data: doctor,
    });
  } catch (error) {
    console.error('Error updating highlighter status:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update profile highlighter status',
      error: error.message,
    });
  }
};

module.exports = {
  getHighlightedDoctors,
  toggleDoctorStar,
  updateHighlighterStatus,
};
