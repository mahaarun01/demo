const express = require('express');
const router = express.Router();
const fallEventModel = require('../models/fallEvent');
const scheduler = require('../jobs/scheduler');

require('dotenv').config();
const DEFAULT_GRACE_PERIOD = parseInt(process.env.GRACE_PERIOD_SECONDS || '60', 10);

/**
 * POST /api/fall-events
 * App calls this the moment the accelerometer/gyroscope flags a hard-impact +
 * free-fall pattern. Starts the grace-period countdown.
 * Body: { userId, latitude, longitude, accuracyMeters, gracePeriodSeconds? }
 */
router.post('/', (req, res) => {
  const { userId, latitude, longitude, accuracyMeters, gracePeriodSeconds } = req.body;

  if (!userId || latitude == null || longitude == null) {
    return res.status(400).json({ error: 'userId, latitude, and longitude are required' });
  }

  const grace = gracePeriodSeconds || DEFAULT_GRACE_PERIOD;
  const event = fallEventModel.createFallEvent({
    userId,
    latitude,
    longitude,
    accuracyMeters,
    gracePeriodSeconds: grace,
  });

  scheduler.scheduleEscalation(event.id, grace);

  res.status(201).json({
    fallEventId: event.id,
    status: event.status,
    gracePeriodSeconds: grace,
    message: `If we don't hear from you in ${grace}s, your emergency contacts will be alerted.`,
  });
});

/**
 * POST /api/fall-events/:id/cancel
 * App calls this when the owner taps "I'm OK" / enters their PIN / etc.
 * within the grace period.
 */
router.post('/:id/cancel', (req, res) => {
  const event = fallEventModel.getFallEvent(req.params.id);
  if (!event) return res.status(404).json({ error: 'Fall event not found' });

  if (event.status !== 'pending') {
    return res.status(409).json({ error: `Cannot cancel — event is already '${event.status}'` });
  }

  scheduler.cancelEscalation(event.id);
  const updated = fallEventModel.updateStatus(event.id, 'cancelled');
  res.json(updated);
});

/**
 * PATCH /api/fall-events/:id/location
 * Optional: app can keep pushing updated GPS coords during the grace period
 * (and after alerting, e.g. if the person is moving) so contacts see the latest spot.
 */
router.patch('/:id/location', (req, res) => {
  const { latitude, longitude, accuracyMeters } = req.body;
  const event = fallEventModel.getFallEvent(req.params.id);
  if (!event) return res.status(404).json({ error: 'Fall event not found' });

  fallEventModel.updateLocation(event.id, latitude, longitude, accuracyMeters);
  res.json({ ok: true });
});

/**
 * GET /api/fall-events/:id
 * Poll this to check status (pending | cancelled | alerted | expired).
 */
router.get('/:id', (req, res) => {
  const event = fallEventModel.getFallEvent(req.params.id);
  if (!event) return res.status(404).json({ error: 'Fall event not found' });
  res.json(event);
});

module.exports = router;
