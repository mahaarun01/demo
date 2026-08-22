const express = require('express');
const fs = require('fs');
const path = require('path');
const router = express.Router();
const sachetClient = require('../services/sachetClient');
const disasterSos = require('../services/disasterSos');
const sosModel = require('../models/sosEvent');
const { isAlertActive, severityAtLeast } = require('../services/sachetParser');
const { pointInAlert } = require('../utils/geo');

require('dotenv').config();
const MIN_SEVERITY = process.env.SACHET_MIN_SEVERITY || 'Moderate';

router.get('/alerts', (req, res) => {
  const lat = req.query.lat != null ? Number(req.query.lat) : null;
  const lon = req.query.lon != null ? Number(req.query.lon) : null;
  const district = req.query.district || null;

  let alerts = sachetClient.listCachedAlerts().filter(isAlertActive);
  alerts = alerts.filter((a) => severityAtLeast(a.severity, MIN_SEVERITY));

  if (lat != null && lon != null && !Number.isNaN(lat) && !Number.isNaN(lon)) {
    alerts = alerts.filter((a) => pointInAlert(lat, lon, a, district));
  }

  res.json({
    source: 'sachet.ndma.gov.in (CAP)',
    count: alerts.length,
    alerts: alerts.map((alert) => ({
      identifier: alert.identifier,
      sender: alert.sender,
      eventName: alert.event_name,
      severity: alert.severity,
      headline: alert.headline,
      instruction: alert.instruction,
      areaDesc: alert.area_desc,
      expiresAt: alert.expires_at,
    })),
  });
});

router.post('/refresh', async (req, res) => {
  try {
    const result = await disasterSos.pollAndTrigger();
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: 'Failed to refresh Sachet feed', detail: err.message });
  }
});

/**
 * Load a local CAP XML (or the bundled sample) so you can demo SOS without
 * waiting for a live NDMA alert. Places the alert in cache, then matches users.
 */
router.post('/simulate', (req, res) => {
  const fixturePath =
    req.body.xmlPath ||
    path.join(__dirname, '../../data/fixtures/sample-cap.xml');
  if (!fs.existsSync(fixturePath)) {
    return res.status(400).json({ error: `Fixture not found: ${fixturePath}` });
  }
  const xml = fs.readFileSync(fixturePath, 'utf8');
  const alert = sachetClient.ingestCapXml(xml);
  const started = [];
  for (const user of sosModel.listSosEnabledUsersWithLocation()) {
    started.push(...disasterSos.evaluateUser(user, [alert]));
  }
  res.json({
    alert: {
      identifier: alert.identifier,
      eventName: alert.event_name,
      severity: alert.severity,
      areaDesc: alert.area_desc,
    },
    startedSos: started.map((e) => ({ id: e.id, userId: e.user_id, gracePeriodSeconds: e.grace_period_seconds })),
  });
});

module.exports = router;
