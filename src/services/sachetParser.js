const { XMLParser } = require('fast-xml-parser');
const { parsePolygon, parseCircle } = require('../utils/geo');

const parser = new XMLParser({
  ignoreAttributes: false,
  removeNSPrefix: true,
  isArray: (name) => ['item', 'info', 'area', 'polygon', 'circle', 'geocode'].includes(name),
});

function asArray(value) {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function text(value) {
  if (value == null) return null;
  if (typeof value === 'string') return value.trim() || null;
  if (typeof value === 'object' && '#text' in value) return String(value['#text']).trim() || null;
  return String(value).trim() || null;
}

function pickEnglishInfo(infos) {
  const list = asArray(infos);
  return (
    list.find((i) => /^en/i.test(text(i.language) || '')) ||
    list[0] ||
    null
  );
}

function parseCapXml(xml) {
  const doc = parser.parse(xml);
  const alert = doc.alert || doc;
  const info = pickEnglishInfo(alert.info);
  const areas = info ? asArray(info.area) : [];

  const polygons = [];
  const circles = [];
  const areaDescs = [];

  for (const area of areas) {
    const desc = text(area.areaDesc);
    if (desc) areaDescs.push(desc);
    for (const p of asArray(area.polygon)) {
      const parsed = parsePolygon(text(p) || p);
      if (parsed) polygons.push(parsed);
    }
    for (const c of asArray(area.circle)) {
      const parsed = parseCircle(text(c) || c);
      if (parsed) circles.push(parsed);
    }
  }

  return {
    identifier: text(alert.identifier),
    sender: text(alert.sender),
    sentAt: text(alert.sent),
    status: text(alert.status),
    msgType: text(alert.msgType),
    eventName: info ? text(info.event) : null,
    category: info ? text(info.category) : null,
    urgency: info ? text(info.urgency) : null,
    severity: info ? text(info.severity) : null,
    certainty: info ? text(info.certainty) : null,
    headline: info ? text(info.headline) : null,
    description: info ? text(info.description) : null,
    instruction: info ? text(info.instruction) : null,
    effectiveAt: info ? text(info.effective) : null,
    expiresAt: info ? text(info.expires) : null,
    areaDesc: areaDescs.join('; ') || null,
    polygons,
    circles,
  };
}

function extractIdentifierFromUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(String(url).trim());
    return u.searchParams.get('identifier') || u.searchParams.get('id');
  } catch {
    const m = String(url).match(/identifier=([^&\s]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  }
}

function parseRssIdentifiers(xml) {
  const doc = parser.parse(xml);
  const channel = doc.rss?.channel || doc.feed || doc;
  const items = asArray(channel.item || channel.entry);
  const ids = [];
  for (const item of items) {
    const link = text(item.link) || item.link?.['@_href'] || text(item.guid) || text(item.id);
    const id = extractIdentifierFromUrl(link) || text(item.guid) || text(item.id);
    if (id) ids.push(id);
  }
  return [...new Set(ids)];
}

const SEVERITY_RANK = { Unknown: 0, Minor: 1, Moderate: 2, Severe: 3, Extreme: 4 };

function severityAtLeast(actual, minimum) {
  const a = SEVERITY_RANK[actual] ?? 0;
  const m = SEVERITY_RANK[minimum] ?? 2;
  return a >= m;
}

function isAlertActive(alert, now = new Date()) {
  if (alert.status && !/^actual$/i.test(alert.status)) return false;
  const msgType = alert.msgType || alert.msg_type;
  if (msgType && /cancel/i.test(msgType)) return false;
  const expiresAt = alert.expiresAt || alert.expires_at;
  if (expiresAt) {
    const exp = new Date(expiresAt);
    if (!Number.isNaN(exp.getTime()) && exp < now) return false;
  }
  return true;
}

module.exports = {
  parseCapXml,
  parseRssIdentifiers,
  extractIdentifierFromUrl,
  severityAtLeast,
  isAlertActive,
};
