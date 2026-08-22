require('dotenv').config();
const fs = require('fs');
const sosModel = require('../src/models/sosEvent');
const sachetClient = require('../src/services/sachetClient');
const { matchingAlertsForUser } = require('../src/services/disasterSos');

const xml = fs.readFileSync(require('path').join(__dirname, '../data/fixtures/sample-cap.xml'), 'utf8');
const alert = sachetClient.ingestCapXml(xml);
const users = sosModel.listSosEnabledUsersWithLocation();
if (!users.length) {
  console.error('No seeded users. Run: node src/seed.js');
  process.exitCode = 1;
} else {
  const matches = matchingAlertsForUser(users[0], [alert]);
  if (!matches.length) {
    console.error('Expected Bidar demo user to match sample CAP');
    process.exitCode = 1;
  } else {
    console.log('ok: Sachet match for', users[0].id, matches[0].identifier);
  }
}
