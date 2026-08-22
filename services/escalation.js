const fallEventModel = require('../models/fallEvent');
const { sendSms, buildAlertMessage } = require('./notifier');

/**
 * Called when the grace period has expired with no cancellation from the owner.
 * Marks the event alerted and notifies every emergency contact in priority order.
 */
async function escalate(fallEventId) {
  const event = fallEventModel.getFallEvent(fallEventId);
  if (!event) return;

  // Re-check status right before acting — the owner may have just cancelled it.
  if (event.status !== 'pending') return;

  fallEventModel.updateStatus(fallEventId, 'alerted');

  const user = fallEventModel.getUser(event.user_id);
  const contacts = fallEventModel.getEmergencyContacts(event.user_id);

  const message = buildAlertMessage({
    userName: user ? user.name : 'A user',
    latitude: event.latitude,
    longitude: event.longitude,
    detectedAt: event.detected_at,
  });

  for (const contact of contacts) {
    const result = await sendSms(contact.phone, message);
    fallEventModel.logAlert({
      fallEventId,
      contactId: contact.id,
      channel: 'sms',
      success: result.success,
      error: result.error,
    });
  }
}

module.exports = { escalate };
