const { v4: uuid } = require('uuid');
const db = require('./config/db');

const userId = uuid();
db.prepare(`
  INSERT INTO users (id, name, phone, last_latitude, last_longitude, last_accuracy_meters, last_location_at, district, state, sos_enabled)
  VALUES (?, ?, ?, ?, ?, ?, datetime('now'), ?, ?, 1)
`).run(userId, 'Demo Owner', '+15550001111', 17.9133, 77.5199, 12, 'Bidar', 'Karnataka');

const recipients = [
  { name: 'Mom', phone: '+15550002222', priority: 1, kind: 'contact', district: null },
  { name: 'District Rescue Desk', phone: '+15550004444', priority: 1, kind: 'rescuer', district: 'Bidar' },
  { name: 'Local Relief NGO', phone: '+15550005555', priority: 2, kind: 'ngo', district: 'Bidar' },
];

for (const c of recipients) {
  db.prepare(`
    INSERT INTO emergency_contacts (id, user_id, name, phone, priority, kind, district)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(uuid(), userId, c.name, c.phone, c.priority, c.kind, c.district);
}

console.log('Seeded user:', userId);
console.log('Demo GPS: Bidar, Karnataka (17.9133, 77.5199)');
console.log('POST /api/fall-events for freefall, or POST /api/sachet/simulate for a disaster SOS.');
