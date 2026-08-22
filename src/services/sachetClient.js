const db = require('../config/db');
const { parseCapXml, parseRssIdentifiers } = require('./sachetParser');

require('dotenv').config();

const RSS_URL = process.env.SACHET_RSS_URL || 'https://sachet.ndma.gov.in/cap_public_website/rss/rss.xml';
const CAP_URL = process.env.SACHET_CAP_URL || 'https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile';
const USER_AGENT = process.env.SACHET_USER_AGENT || 'DisasterSOSBackend/1.0 (NDMA Sachet consumer; ETag cache)';

function getFeedMeta(url) {
  return db.prepare(`SELECT * FROM sachet_feed_meta WHERE url = ?`).get(url);
}

function upsertFeedMeta(url, etag) {
  db.prepare(`
    INSERT INTO sachet_feed_meta (url, etag, fetched_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(url) DO UPDATE SET etag = excluded.etag, fetched_at = excluded.fetched_at
  `).run(url, etag || null);
}

function getCachedAlert(identifier) {
  const row = db.prepare(`SELECT * FROM sachet_alerts WHERE identifier = ?`).get(identifier);
  if (!row) return null;
  return hydrateAlert(row);
}

function listCachedAlerts() {
  return db.prepare(`SELECT * FROM sachet_alerts ORDER BY sent_at DESC`).all().map(hydrateAlert);
}

function hydrateAlert(row) {
  const polygons = row.polygons_json ? JSON.parse(row.polygons_json) : row.polygons || [];
  const circles = row.circles_json ? JSON.parse(row.circles_json) : row.circles || [];
  return {
    ...row,
    identifier: row.identifier,
    sender: row.sender,
    status: row.status,
    msgType: row.msg_type || row.msgType,
    eventName: row.event_name || row.eventName,
    event_name: row.event_name || row.eventName,
    category: row.category,
    urgency: row.urgency,
    severity: row.severity,
    certainty: row.certainty,
    headline: row.headline,
    description: row.description,
    instruction: row.instruction,
    effectiveAt: row.effective_at || row.effectiveAt,
    expiresAt: row.expires_at || row.expiresAt,
    expires_at: row.expires_at || row.expiresAt,
    areaDesc: row.area_desc || row.areaDesc,
    area_desc: row.area_desc || row.areaDesc,
    polygons,
    circles,
  };
}

function saveAlert(parsed, xml, etag) {
  const id = parsed.identifier;
  if (!id) return null;
  db.prepare(`
    INSERT INTO sachet_alerts (
      identifier, etag, sender, sent_at, status, msg_type, event_name, category,
      urgency, severity, certainty, headline, description, instruction,
      effective_at, expires_at, area_desc, polygons_json, circles_json, xml, fetched_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(identifier) DO UPDATE SET
      etag = excluded.etag,
      sender = excluded.sender,
      sent_at = excluded.sent_at,
      status = excluded.status,
      msg_type = excluded.msg_type,
      event_name = excluded.event_name,
      category = excluded.category,
      urgency = excluded.urgency,
      severity = excluded.severity,
      certainty = excluded.certainty,
      headline = excluded.headline,
      description = excluded.description,
      instruction = excluded.instruction,
      effective_at = excluded.effective_at,
      expires_at = excluded.expires_at,
      area_desc = excluded.area_desc,
      polygons_json = excluded.polygons_json,
      circles_json = excluded.circles_json,
      xml = excluded.xml,
      fetched_at = excluded.fetched_at
  `).run(
    id,
    etag || null,
    parsed.sender,
    parsed.sentAt,
    parsed.status,
    parsed.msgType,
    parsed.eventName,
    parsed.category,
    parsed.urgency,
    parsed.severity,
    parsed.certainty,
    parsed.headline,
    parsed.description,
    parsed.instruction,
    parsed.effectiveAt,
    parsed.expiresAt,
    parsed.areaDesc,
    JSON.stringify(parsed.polygons || []),
    JSON.stringify(parsed.circles || []),
    xml
  );
  return getCachedAlert(id);
}

async function fetchText(url, etag) {
  const headers = { 'User-Agent': USER_AGENT, Accept: 'application/xml, text/xml, */*' };
  if (etag) headers['If-None-Match'] = etag;
  const res = await fetch(url, { headers });
  return res;
}

async function fetchRssIdentifiers() {
  const meta = getFeedMeta(RSS_URL);
  try {
    const res = await fetchText(RSS_URL, meta?.etag);
    if (res.status === 304) {
      return { identifiers: listCachedAlerts().map((a) => a.identifier), unchanged: true };
    }
    if (!res.ok) {
      const err = `RSS HTTP ${res.status}`;
      console.warn(`[sachet] ${err} — using cached alerts if any`);
      return { identifiers: listCachedAlerts().map((a) => a.identifier), error: err };
    }
    const xml = await res.text();
    upsertFeedMeta(RSS_URL, res.headers.get('etag'));
    return { identifiers: parseRssIdentifiers(xml), unchanged: false };
  } catch (err) {
    console.warn('[sachet] RSS fetch failed:', err.message);
    return { identifiers: listCachedAlerts().map((a) => a.identifier), error: err.message };
  }
}

async function fetchCapAlert(identifier) {
  const cached = getCachedAlert(identifier);
  const url = `${CAP_URL}?identifier=${encodeURIComponent(identifier)}`;
  try {
    const res = await fetchText(url, cached?.etag);
    if (res.status === 304 && cached) return cached;
    if (!res.ok) {
      console.warn(`[sachet] CAP ${identifier} HTTP ${res.status}`);
      return cached;
    }
    const xml = await res.text();
    const parsed = parseCapXml(xml);
    if (!parsed.identifier) parsed.identifier = identifier;
    return saveAlert(parsed, xml, res.headers.get('etag'));
  } catch (err) {
    console.warn(`[sachet] CAP ${identifier} failed:`, err.message);
    return cached;
  }
}

function ingestCapXml(xml) {
  const parsed = parseCapXml(xml);
  return saveAlert(parsed, xml, null);
}

async function refreshAlerts({ maxAlerts } = {}) {
  const limit = maxAlerts || parseInt(process.env.SACHET_MAX_ALERTS_PER_POLL || '40', 10);
  const { identifiers, error } = await fetchRssIdentifiers();
  const slice = identifiers.slice(0, limit);
  const alerts = [];
  for (const id of slice) {
    const alert = await fetchCapAlert(id);
    if (alert) alerts.push(alert);
  }
  return { alerts, error, count: alerts.length };
}

module.exports = {
  RSS_URL,
  CAP_URL,
  listCachedAlerts,
  getCachedAlert,
  ingestCapXml,
  refreshAlerts,
  fetchCapAlert,
};
