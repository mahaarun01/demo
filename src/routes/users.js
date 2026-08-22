const express = require('express');
const router = express.Router();
const sosModel = require('../models/sosEvent');
const disasterSos = require('../services/disasterSos');
const sachetClient = require('../services/sachetClient');
const { isAlertActive, severityAtLeast } = require('../services/sachetParser');
const { pointInAlert } = require('../utils/geo');

require('dotenv').config();
const MIN_SEVERITY = process.env.SACHET_MIN_SEVERITY || 'Moderate';

router.post('/:id/location', (req, res) => {
  const { latitude, longitude, accuracyMeters } = req.body;
  if (latitude == null || longitude == null) {
    return res.status(400).json({ error: 'latitude and longitude are required' });
  }
  const user = sosModel.getUser(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const updated = sosModel.updateUserLocation(user.id, latitude, longitude, accuracyMeters);
  const started = disasterSos.evaluateUserAgainstCache(updated);

  res.json({
    userId: updated.id,
    lastLatitude: updated.last_latitude,
    lastLongitude: updated.last_longitude,
    lastLocationAt: updated.last_location_at,
    pendingSos: sosModel.getPendingForUser(user.id),
    newlyStarted: started.map((e) => e.id),
  });
});

router.get('/:id/pending-sos', (req, res) => {
  const user = sosModel.getUser(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ pending: sosModel.getPendingForUser(user.id) });
});

router.get('/:id/alerts', (req, res) => {
  const user = sosModel.getUser(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const loc = {
    lat: user.last_latitude,
    lon: user.last_longitude,
  };
  const alerts = sachetClient.listCachedAlerts().filter((alert) => {
    if (!isAlertActive(alert)) return false;
    if (!severityAtLeast(alert.severity, MIN_SEVERITY)) return false;
    if (loc.lat == null || loc.lon == null) return false;
    return pointInAlert(loc.lat, loc.lon, alert, user.district);
  });

  res.json({
    count: alerts.length,
    alerts: alerts.map(publicAlert),
  });
});

function publicAlert(alert) {
  return {
    identifier: alert.identifier,
    sender: alert.sender,
    eventName: alert.event_name,
    severity: alert.severity,
    urgency: alert.urgency,
    headline: alert.headline,
    instruction: alert.instruction,
    areaDesc: alert.area_desc,
    effectiveAt: alert.effective_at,
    expiresAt: alert.expires_at,
    sentAt: alert.sent_at,
  };
}

module.exports = router;
