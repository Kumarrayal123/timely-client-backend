
// Reads clientId from query param (?clientId=CLI-2026-0001)
const attachClientId = (req, res, next) => {
  const clientId = req.query.clientId || req.body?.clientId;
  req.clientId = clientId ? String(clientId).trim().toUpperCase() : null;
  next();
};

module.exports = { attachClientId };