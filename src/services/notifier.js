require('dotenv').config();

let twilioClient = null;
function getClient() {
  if (!twilioClient) {
    const twilio = require('twilio');
    twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  }
  return twilioClient;
}

async function sendSms(toPhone, body) {
  if (process.env.SMS_DRY_RUN === 'true' || !process.env.TWILIO_ACCOUNT_SID || process.env.TWILIO_ACCOUNT_SID === 'your_sid') {
    console.log(`[sms:dry-run] to=${toPhone} body=${body}`);
    return { success: true, dryRun: true };
  }
  try {
    const client = getClient();
    await client.messages.create({
      to: toPhone,
      from: process.env.TWILIO_FROM_NUMBER,
      body,
    });
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

function mapsLink(latitude, longitude) {
  return `https://maps.google.com/?q=${latitude},${longitude}`;
}

function buildAlertMessage({ event, userName }) {
  const loc = mapsLink(event.latitude, event.longitude);
  if (event.trigger_type === 'disaster') {
    const hazard = event.event_name || 'a natural disaster alert';
    return (
      `🆘 Disaster SOS: ${userName} is in an NDMA/SACHET alert area ` +
      `(${hazard}${event.severity ? `, ${event.severity}` : ''}) ` +
      `and did not respond in time. Location: ${loc}. ` +
      `${event.headline ? event.headline.slice(0, 140) : ''} ` +
      `Please dispatch help.`
    ).replace(/\s+/g, ' ').trim();
  }
  return (
    `⚠️ Fall Alert: ${userName} may have fallen (phone freefall/impact) ` +
    `and hasn't responded (detected ${event.detected_at}). Location: ${loc}. ` +
    `Please check on them or contact emergency services.`
  );
}

module.exports = { sendSms, buildAlertMessage, mapsLink };
