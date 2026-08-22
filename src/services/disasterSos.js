require('dotenv').config();
const sosModel = require('../models/sosEvent');
const sachetClient = require('./sachetClient');
const { pointInAlert } = require('../utils/geo');
const { isAlertActive, severityAtLeast } = require('./sachetParser');
const scheduler = require('../jobs/scheduler');

const DEFAULT_GRACE = parseInt(process.env.DISASTER_GRACE_PERIOD_SECONDS || process.env.GRACE_PERIOD_SECONDS || '90', 10);
const MIN_SEVERITY = process.env.SACHET_MIN_SEVERITY || 'Moderate';

function locationForUser(user) {
  if (user.last_latitude == null || user.last_longitude == null) return null;
  return {
    latitude: user.last_latitude,
    longitude: user.last_longitude,
    accuracyMeters: user.last_accuracy_meters,
  };
}

function matchingAlertsForUser(user, alerts) {
  const loc = locationForUser(user);
  if (!loc) return [];
  return alerts.filter((alert) => {
    if (!isAlertActive(alert)) return false;
    if (!severityAtLeast(alert.severity, MIN_SEVERITY)) return false;
    return pointInAlert(loc.latitude, loc.longitude, alert, user.district);
  });
}

function startDisasterSos(user, alert, { gracePeriodSeconds } = {}) {
  const existing = sosModel.findOpenDisasterEvent(user.id, alert.identifier);
  if (existing) return { event: existing, created: false };

  const loc = locationForUser(user);
  const grace = gracePeriodSeconds || DEFAULT_GRACE;
  const event = sosModel.createSosEvent({
    userId: user.id,
    triggerType: 'disaster',
    latitude: loc.latitude,
    longitude: loc.longitude,
    accuracyMeters: loc.accuracyMeters,
    gracePeriodSeconds: grace,
    capIdentifier: alert.identifier,
    headline: alert.headline,
    severity: alert.severity,
    eventName: alert.event_name || alert.eventName,
    areaDesc: alert.area_desc || alert.areaDesc,
  });
  scheduler.scheduleEscalation(event.id, grace);
  return { event, created: true };
}

function evaluateUser(user, alerts) {
  const started = [];
  for (const alert of matchingAlertsForUser(user, alerts)) {
    const result = startDisasterSos(user, alert);
    if (result.created) started.push(result.event);
  }
  return started;
}

async function pollAndTrigger() {
  const { alerts, error } = await sachetClient.refreshAlerts();
  const users = sosModel.listSosEnabledUsersWithLocation();
  const started = [];
  for (const user of users) {
    started.push(...evaluateUser(user, alerts));
  }
  if (started.length) {
    console.log(`[sachet] started ${started.length} disaster SOS countdown(s)`);
  }
  return { alertCount: alerts.length, started: started.length, error };
}

function evaluateUserAgainstCache(user) {
  return evaluateUser(user, sachetClient.listCachedAlerts());
}

module.exports = {
  matchingAlertsForUser,
  startDisasterSos,
  evaluateUser,
  evaluateUserAgainstCache,
  pollAndTrigger,
};
