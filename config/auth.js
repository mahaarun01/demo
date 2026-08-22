require('dotenv').config();

// NOTE: This is a placeholder. In production, authenticate each device/user
// with a real per-user token (e.g. JWT issued at login) instead of one
// shared API key, so you know WHICH user is sending the event.
function requireApiKey(req, res, next) {
  const key = req.header('x-api-key');
  if (!key || key !== process.env.API_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

module.exports = { requireApiKey };
