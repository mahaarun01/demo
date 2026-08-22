const { v4: uuid } = require('uuid');
const db = require('../config/db');

function createFallEvent({ userId, latitude, longitude, accuracyMeters, gracePeriodSeconds }) {
  const id = uuid();
  db.prepare(`
    INSERT INTO fall_events (id, user_id, latitude, longitude, accuracy_meters, detected_at, status, grace_period_seconds)
    VALUES (?, ?, ?, ?, ?, datetime('now'), 'pending', ?)
  `).run(id, userId, latitude, longitude, accuracyMeters, gracePeriodSeconds);
  return getFallEvent(id);
}

function getFallEvent(id) {
  return db.prepare(`SELECT * FROM fall_events WHERE id = ?`).get(id);
}

function updateStatus(id, status) {
  db.prepare(`
    UPDATE fall_events
    SET status = ?, resolved_at = CASE WHEN ? != 'pending' THEN datetime('now') ELSE resolved_at END
    WHERE id = ?
  `).run(status, status, id);
  return getFallEvent(id);
}

function updateLocation(id, latitude, longitude, accuracyMeters) {
  db.prepare(`
    UPDATE fall_events SET latitude = ?, longitude = ?, accuracy_meters = ? WHERE id = ?
  `).run(latitude, longitude, accuracyMeters, id);
}

function getEmergencyContacts(userId) {
  return db.prepare(`
    SELECT * FROM emergency_contacts WHERE user_id = ? ORDER BY priority ASC
  `).all(userId);
}

function getUser(userId) {
  return db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
}

function logAlert({ fallEventId, contactId, channel, success, error }) {
  const id = uuid();
  db.prepare(`
    INSERT INTO alert_log (id, fall_event_id, contact_id, channel, sent_at, success, error)
    VALUES (?, ?, ?, ?, datetime('now'), ?, ?)
  `).run(id, fallEventId, contactId, channel, success ? 1 : 0, error || null);
}

module.exports = {
  createFallEvent,
  getFallEvent,
  updateStatus,
  updateLocation,
  getEmergencyContacts,
  getUser,
  logAlert,
};
