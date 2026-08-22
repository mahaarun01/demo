require('dotenv').config();

let twilioClient = null;
function getClient() {
  if (!twilioClient) {
    const twilio = require('twilio');
    twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  }
  return twilioClient;
}

/**
 * Sends an SMS alert. Swap this out for push notifications, email,
 * or a certified emergency-dispatch API (e.g. RapidSOS/Noonlight) —
 * the calling code doesn't need to change, just this function's internals.
 */
async function sendSms(toPhone, body) {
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

function buildAlertMessage({ userName, latitude, longitude, detectedAt }) {
  const mapsLink = `https://maps.google.com/?q=${latitude},${longitude}`;
  return (
    `⚠️ Fall Alert: ${userName} may have fallen and hasn't responded ` +
    `(detected ${detectedAt}). Last known location: ${mapsLink}. ` +
    `Please check on them or contact emergency services if needed.`
  );
}

module.exports = { sendSms, buildAlertMessage };
