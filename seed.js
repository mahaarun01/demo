// Run with: node src/seed.js
// Creates a demo user + emergency contacts so you can test the flow end-to-end.
const { v4: uuid } = require('uuid');
const db = require('./config/db');

const userId = uuid();
db.prepare(`INSERT INTO users (id, name, phone) VALUES (?, ?, ?)`)
  .run(userId, 'Demo Owner', '+15550001111');

const contacts = [
  { name: 'Mom', phone: '+15550002222', priority: 1 },
  { name: 'Best Friend', phone: '+15550003333', priority: 2 },
];

for (const c of contacts) {
  db.prepare(`
    INSERT INTO emergency_contacts (id, user_id, name, phone, priority)
    VALUES (?, ?, ?, ?, ?)
  `).run(uuid(), userId, c.name, c.phone, c.priority);
}

console.log('Seeded user:', userId);
console.log('Use this userId when POSTing to /api/fall-events');
