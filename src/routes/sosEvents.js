const express = require('express');
const router = express.Router();
const sosModel = require('../models/sosEvent');
const scheduler = require('../jobs/scheduler');

require('dotenv').config();
const DEFAULT_GRACE_PERIOD = parseInt(process.env.GRACE_PERIOD_SECONDS || '60', 10);

function createEvent(req, res, triggerType = 'fall') {
  const { userId, latitude, longitude, accuracyMeters, gracePeriodSeconds } = req.body;

  if (!userId || latitude == null || longitude == null) {
    return res.status(400).json({ error: 'userId, latitude, and longitude are required' });
  }

  const user = sosModel.getUser(userId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  sosModel.updateUserLocation(userId, latitude, longitude, accuracyMeters);

  const grace =
    gracePeriodSeconds ||
    (triggerType === 'disaster'
      ? parseInt(process.env.DISASTER_GRACE_PERIOD_SECONDS || String(DEFAULT_GRACE_PERIOD), 10)
      : DEFAULT_GRACE_PERIOD);
  const event = sosModel.createSosEvent({
    userId,
    triggerType,
    latitude,
    longitude,
    accuracyMeters,
    gracePeriodSeconds: grace,
  });

  scheduler.scheduleEscalation(event.id, grace);

  const waitMsg =
    triggerType === 'fall'
      ? 'If we don\'t hear from you, location will be sent to rescuers, NGOs, and emergency contacts.'
      : 'If we don\'t hear from you, your location will be sent to rescuers and NGOs.';

  res.status(201).json({
    sosEventId: event.id,
    fallEventId: event.id,
    status: event.status,
    triggerType,
    gracePeriodSeconds: grace,
    message: `You have ${grace}s to confirm you are safe. ${waitMsg}`,
  });
}

router.post('/', (req, res) => {
  const type = req.body.triggerType === 'disaster' ? 'disaster' : 'fall';
  return createEvent(req, res, type);
});

router.post('/:id/cancel', (req, res) => {
  const event = sosModel.getSosEvent(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });

  if (event.status !== 'pending') {
    return res.status(409).json({ error: `Cannot cancel — event is already '${event.status}'` });
  }

  scheduler.cancelEscalation(event.id);
  const updated = sosModel.updateStatus(event.id, 'cancelled');
  res.json(updated);
});

router.patch('/:id/location', (req, res) => {
  const { latitude, longitude, accuracyMeters } = req.body;
  const event = sosModel.getSosEvent(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  if (latitude == null || longitude == null) {
    return res.status(400).json({ error: 'latitude and longitude are required' });
  }

  sosModel.updateLocation(event.id, latitude, longitude, accuracyMeters);
  sosModel.updateUserLocation(event.user_id, latitude, longitude, accuracyMeters);
  res.json({ ok: true });
});

router.get('/:id', (req, res) => {
  const event = sosModel.getSosEvent(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  res.json(event);
});

module.exports = { router, createEvent };
