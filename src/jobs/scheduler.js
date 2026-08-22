const cron = require('node-cron');
const sosModel = require('../models/sosEvent');
const { escalate } = require('../services/escalation');

const timers = new Map();

function scheduleEscalation(sosEventId, gracePeriodSeconds) {
  cancelEscalation(sosEventId);
  const timeout = setTimeout(() => {
    timers.delete(sosEventId);
    escalate(sosEventId).catch((err) => console.error('Escalation failed:', err));
  }, gracePeriodSeconds * 1000);
  timers.set(sosEventId, timeout);
}

function cancelEscalation(sosEventId) {
  const t = timers.get(sosEventId);
  if (t) {
    clearTimeout(t);
    timers.delete(sosEventId);
  }
}

function startSweep() {
  cron.schedule('*/15 * * * * *', () => {
    const overdue = sosModel.getOverduePending();
    for (const row of overdue) {
      escalate(row.id).catch((err) => console.error('Sweep escalation failed:', err));
    }
  });
}

function startSachetPoll() {
  const minutes = Math.max(1, parseInt(process.env.SACHET_POLL_MINUTES || '2', 10));
  const expr = `*/${minutes} * * * *`;
  cron.schedule(expr, () => {
    const disasterSos = require('../services/disasterSos');
    disasterSos.pollAndTrigger().catch((err) => console.error('Sachet poll failed:', err));
  });

  const delayMs = parseInt(process.env.SACHET_POLL_ON_BOOT_MS || '3000', 10);
  setTimeout(() => {
    const disasterSos = require('../services/disasterSos');
    disasterSos.pollAndTrigger().catch((err) => console.error('Sachet boot poll failed:', err));
  }, delayMs);
}

module.exports = { scheduleEscalation, cancelEscalation, startSweep, startSachetPoll };
