const cron = require('node-cron');
const db = require('../config/db');
const { escalate } = require('../services/escalation');

// In-memory timers for fast, precise countdowns while the process is alive.
const timers = new Map(); // fallEventId -> Timeout

function scheduleEscalation(fallEventId, gracePeriodSeconds) {
  const timeout = setTimeout(() => {
    timers.delete(fallEventId);
    escalate(fallEventId).catch((err) => console.error('Escalation failed:', err));
  }, gracePeriodSeconds * 1000);
  timers.set(fallEventId, timeout);
}

function cancelEscalation(fallEventId) {
  const t = timers.get(fallEventId);
  if (t) {
    clearTimeout(t);
    timers.delete(fallEventId);
  }
}

// Safety net: if the server restarts mid-grace-period, in-memory timers are lost.
// This sweep runs every 15s and escalates anything that's overdue in the DB.
function startSweep() {
  cron.schedule('*/15 * * * * *', () => {
    const overdue = db.prepare(`
      SELECT id FROM fall_events
      WHERE status = 'pending'
        AND datetime(detected_at, '+' || grace_period_seconds || ' seconds') <= datetime('now')
    `).all();

    for (const row of overdue) {
      escalate(row.id).catch((err) => console.error('Sweep escalation failed:', err));
    }
  });
}

module.exports = { scheduleEscalation, cancelEscalation, startSweep };
