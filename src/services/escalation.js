const sosModel = require('../models/sosEvent');
const { sendSms, buildAlertMessage } = require('./notifier');

/**
 * Grace period expired with no cancel. Notify family, rescuers, and NGOs.
 */
async function escalate(sosEventId) {
  const event = sosModel.getSosEvent(sosEventId);
  if (!event) return;
  if (event.status !== 'pending') return;

  sosModel.updateStatus(sosEventId, 'alerted');

  const user = sosModel.getUser(event.user_id);
  const recipients = user ? sosModel.getRecipients(user) : [];
  const seen = new Set();

  const message = buildAlertMessage({
    event,
    userName: user ? user.name : 'A user',
  });

  for (const contact of recipients) {
    if (seen.has(contact.phone)) continue;
    seen.add(contact.phone);
    const result = await sendSms(contact.phone, message);
    sosModel.logAlert({
      sosEventId,
      contactId: contact.id,
      channel: 'sms',
      success: result.success,
      error: result.error,
    });
  }
}

module.exports = { escalate };
