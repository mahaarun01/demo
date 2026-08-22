const { v4: uuid } = require('uuid');
const db = require('../config/db');

function createSosEvent({
  userId,
  triggerType = 'fall',
  latitude,
  longitude,
  accuracyMeters,
  gracePeriodSeconds,
  capIdentifier = null,
  headline = null,
  severity = null,
  eventName = null,
  areaDesc = null,
}) {
  const id = uuid();
  db.prepare(`
    INSERT INTO sos_events (
      id, user_id, trigger_type, latitude, longitude, accuracy_meters,
      detected_at, status, grace_period_seconds,
      cap_identifier, headline, severity, event_name, area_desc
    ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'), 'pending', ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    userId,
    triggerType,
    latitude,
    longitude,
    accuracyMeters,
    gracePeriodSeconds,
    capIdentifier,
    headline,
    severity,
    eventName,
    areaDesc
  );
  return getSosEvent(id);
}

function getSosEvent(id) {
  return db.prepare(`SELECT * FROM sos_events WHERE id = ?`).get(id);
}

function updateStatus(id, status) {
  db.prepare(`
    UPDATE sos_events
    SET status = ?, resolved_at = CASE WHEN ? != 'pending' THEN datetime('now') ELSE resolved_at END
    WHERE id = ?
  `).run(status, status, id);
  return getSosEvent(id);
}

function updateLocation(id, latitude, longitude, accuracyMeters) {
  db.prepare(`
    UPDATE sos_events SET latitude = ?, longitude = ?, accuracy_meters = ? WHERE id = ?
  `).run(latitude, longitude, accuracyMeters, id);
}

function getPendingForUser(userId) {
  return db.prepare(`
    SELECT * FROM sos_events WHERE user_id = ? AND status = 'pending' ORDER BY detected_at DESC
  `).all(userId);
}

function findOpenDisasterEvent(userId, capIdentifier) {
  return db.prepare(`
    SELECT * FROM sos_events
    WHERE user_id = ? AND cap_identifier = ? AND status IN ('pending', 'alerted')
    ORDER BY detected_at DESC
    LIMIT 1
  `).get(userId, capIdentifier);
}

function getOverduePending() {
  return db.prepare(`
    SELECT id FROM sos_events
    WHERE status = 'pending'
      AND datetime(detected_at, '+' || grace_period_seconds || ' seconds') <= datetime('now')
  `).all();
}

function getUser(userId) {
  return db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
}

function listSosEnabledUsersWithLocation() {
  return db.prepare(`
    SELECT * FROM users
    WHERE sos_enabled = 1
      AND last_latitude IS NOT NULL
      AND last_longitude IS NOT NULL
  `).all();
}

function updateUserLocation(userId, latitude, longitude, accuracyMeters) {
  db.prepare(`
    UPDATE users
    SET last_latitude = ?, last_longitude = ?, last_accuracy_meters = ?, last_location_at = datetime('now')
    WHERE id = ?
  `).run(latitude, longitude, accuracyMeters ?? null, userId);
  return getUser(userId);
}

function getRecipients(user) {
  const userId = user.id;
  const district = user.district || null;
  return db.prepare(`
    SELECT DISTINCT id, user_id, name, phone, priority, kind, district
    FROM emergency_contacts
    WHERE (user_id = ?)
       OR (kind IN ('rescuer', 'ngo') AND district IS NOT NULL AND district = ?)
       OR (kind IN ('rescuer', 'ngo') AND district IS NULL)
    ORDER BY
      CASE kind WHEN 'contact' THEN 0 WHEN 'rescuer' THEN 1 ELSE 2 END,
      priority ASC
  `).all(userId, district);
}

function logAlert({ sosEventId, contactId, channel, success, error }) {
  const id = uuid();
  db.prepare(`
    INSERT INTO alert_log (id, sos_event_id, fall_event_id, contact_id, channel, sent_at, success, error)
    VALUES (?, ?, NULL, ?, ?, datetime('now'), ?, ?)
  `).run(id, sosEventId, contactId, channel, success ? 1 : 0, error || null);
}

module.exports = {
  createSosEvent,
  getSosEvent,
  updateStatus,
  updateLocation,
  getPendingForUser,
  findOpenDisasterEvent,
  getOverduePending,
  getUser,
  listSosEnabledUsersWithLocation,
  updateUserLocation,
  getRecipients,
  logAlert,
  // Back-compat names used by older fall-event routes
  createFallEvent: (args) => createSosEvent({ ...args, triggerType: 'fall' }),
  getFallEvent: getSosEvent,
  getEmergencyContacts: (userId) => {
    const user = getUser(userId);
    return user ? getRecipients(user).filter((c) => c.kind === 'contact' || c.user_id === userId) : [];
  },
};
