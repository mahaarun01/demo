const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const dbPath = process.env.DB_PATH || './data/app.db';
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT,
    last_latitude REAL,
    last_longitude REAL,
    last_accuracy_meters REAL,
    last_location_at TEXT,
    district TEXT,
    state TEXT,
    sos_enabled INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS emergency_contacts (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    priority INTEGER DEFAULT 1,
    kind TEXT NOT NULL DEFAULT 'contact', -- contact | rescuer | ngo
    district TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS sos_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    trigger_type TEXT NOT NULL DEFAULT 'fall', -- fall | disaster
    latitude REAL,
    longitude REAL,
    accuracy_meters REAL,
    detected_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending', -- pending | cancelled | alerted | expired
    grace_period_seconds INTEGER NOT NULL,
    resolved_at TEXT,
    cap_identifier TEXT,
    headline TEXT,
    severity TEXT,
    event_name TEXT,
    area_desc TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  -- Legacy table kept so older DBs still open; new writes go to sos_events.
  CREATE TABLE IF NOT EXISTS fall_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    accuracy_meters REAL,
    detected_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    grace_period_seconds INTEGER NOT NULL,
    resolved_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS alert_log (
    id TEXT PRIMARY KEY,
    sos_event_id TEXT,
    fall_event_id TEXT,
    contact_id TEXT NOT NULL,
    channel TEXT NOT NULL,
    sent_at TEXT NOT NULL,
    success INTEGER NOT NULL,
    error TEXT
  );

  CREATE TABLE IF NOT EXISTS sachet_feed_meta (
    url TEXT PRIMARY KEY,
    etag TEXT,
    fetched_at TEXT
  );

  CREATE TABLE IF NOT EXISTS sachet_alerts (
    identifier TEXT PRIMARY KEY,
    etag TEXT,
    sender TEXT,
    sent_at TEXT,
    status TEXT,
    msg_type TEXT,
    event_name TEXT,
    category TEXT,
    urgency TEXT,
    severity TEXT,
    certainty TEXT,
    headline TEXT,
    description TEXT,
    instruction TEXT,
    effective_at TEXT,
    expires_at TEXT,
    area_desc TEXT,
    polygons_json TEXT,
    circles_json TEXT,
    xml TEXT,
    fetched_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sos_pending ON sos_events(status, detected_at);
  CREATE INDEX IF NOT EXISTS idx_sos_user_cap ON sos_events(user_id, cap_identifier);
  CREATE INDEX IF NOT EXISTS idx_contacts_kind ON emergency_contacts(kind);
`);

function addColumnIfMissing(table, column, ddl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
  }
}

addColumnIfMissing('users', 'last_latitude', 'last_latitude REAL');
addColumnIfMissing('users', 'last_longitude', 'last_longitude REAL');
addColumnIfMissing('users', 'last_accuracy_meters', 'last_accuracy_meters REAL');
addColumnIfMissing('users', 'last_location_at', 'last_location_at TEXT');
addColumnIfMissing('users', 'district', 'district TEXT');
addColumnIfMissing('users', 'state', 'state TEXT');
addColumnIfMissing('users', 'sos_enabled', 'sos_enabled INTEGER NOT NULL DEFAULT 1');
addColumnIfMissing('emergency_contacts', 'kind', "kind TEXT NOT NULL DEFAULT 'contact'");
addColumnIfMissing('emergency_contacts', 'district', 'district TEXT');
addColumnIfMissing('alert_log', 'sos_event_id', 'sos_event_id TEXT');

module.exports = db;
