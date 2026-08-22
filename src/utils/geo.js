/**
 * CAP polygons are space-separated "lat,lon" pairs (WGS84).
 * Circles are "lat,lon radiusKm".
 */

function parsePolygon(polygonStr) {
  if (!polygonStr || typeof polygonStr !== 'string') return null;
  const points = polygonStr
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const [lat, lon] = pair.split(',').map(Number);
      return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
    })
    .filter(Boolean);
  if (points.length < 3) return null;
  const first = points[0];
  const last = points[points.length - 1];
  if (first.lat !== last.lat || first.lon !== last.lon) points.push({ ...first });
  return points;
}

function parseCircle(circleStr) {
  if (!circleStr || typeof circleStr !== 'string') return null;
  const m = circleStr.trim().match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)/);
  if (!m) return null;
  return { lat: Number(m[1]), lon: Number(m[2]), radiusKm: Number(m[3]) };
}

function pointInPolygon(lat, lon, polygon) {
  if (!polygon || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const yi = polygon[i].lat;
    const xi = polygon[i].lon;
    const yj = polygon[j].lat;
    const xj = polygon[j].lon;
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 0.0) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function pointInCircle(lat, lon, circle) {
  if (!circle) return false;
  return haversineKm(lat, lon, circle.lat, circle.lon) <= circle.radiusKm;
}

function pointInAlert(lat, lon, alert, userDistrict) {
  const polygons = alert.polygons || [];
  if (polygons.some((p) => pointInPolygon(lat, lon, p))) return true;

  const circles = alert.circles || [];
  if (circles.some((c) => pointInCircle(lat, lon, c))) return true;

  const areaDesc = alert.areaDesc || alert.area_desc;
  if (userDistrict && areaDesc) {
    const area = areaDesc.toLowerCase();
    const district = userDistrict.toLowerCase();
    if (area.includes(district)) return true;
  }
  return false;
}

module.exports = {
  parsePolygon,
  parseCircle,
  pointInPolygon,
  pointInCircle,
  pointInAlert,
  haversineKm,
};
