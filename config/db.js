const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const dbPath = process.env.DB_PATH || './data/app.db';
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT
  );

  CREATE TABLE IF NOT EXISTS emergency_contacts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    priority INTEGER DEFAULT 1,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS fall_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    accuracy_meters REAL,
    detected_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',  -- pending | cancelled | alerted | expired
    grace_period_seconds INTEGER NOT NULL,
    resolved_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS alert_log (
    id TEXT PRIMARY KEY,
    fall_event_id TEXT NOT NULL,
    contact_id TEXT NOT NULL,
    channel TEXT NOT NULL, -- sms | push | email
    sent_at TEXT NOT NULL,
    success INTEGER NOT NULL,
    error TEXT,
    FOREIGN KEY (fall_event_id) REFERENCES fall_events(id),
    FOREIGN KEY (contact_id) REFERENCES emergency_contacts(id)
  );
`);

module.exports = db;
