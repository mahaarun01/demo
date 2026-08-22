# Disaster + fall SOS backend

Backend for a safety app that:

1. **Polls [Sachet / NDMA](https://sachet.ndma.gov.in)** CAP alerts (RSS index + per-alert XML with ETag caching).
2. **Matches alerts to the user's last GPS** (CAP polygon / circle, or district name).
3. **Starts an SOS countdown.** If the user does not confirm they are safe in time, **SMS with a maps link** goes to family contacts, **rescuers**, and **NGOs**.
4. **Accepts on-device freefall/impact events** the same way: countdown, then share location if there is no cancel.

Freefall detection itself stays on the phone (accelerometer / gyroscope). This service only handles what happens after the phone (or Sachet) says something is wrong.

This is **not** a certified 112/911 dispatch integration. It notifies the numbers you configure.

## Flow

```
Phone heartbeat (GPS)
        │
        ▼
Sachet poll (every few minutes) ──► CAP XML (ETag) ──► point-in-polygon
        │
        ▼
Pending SOS (90s disaster / 60s fall, configurable)
        │
        ├── POST .../cancel  ("I'm OK") ──► stop
        └── timer / cron sweep ──► SMS to contacts + rescuers + NGOs
```

Escalation uses an in-memory timer plus a 15s database sweep so a process restart cannot swallow an overdue alert.

## Setup

```bash
cp .env.example .env      # set API_KEY; Twilio optional (SMS_DRY_RUN=true logs instead)
npm install
node src/seed.js          # demo user in Bidar + family / rescuer / NGO numbers
npm start
```

## API

All routes except `/health` need header `x-api-key: <API_KEY>`.

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/users/:id/location` | Heartbeat GPS. If a cached Sachet alert covers this point, start disaster SOS. |
| GET | `/api/users/:id/pending-sos` | Poll countdowns the app should show ("Are you safe?") |
| GET | `/api/users/:id/alerts` | Active Sachet alerts matching the user's last location |
| GET | `/api/sachet/alerts?lat=&lon=` | Active alerts for a coordinate |
| POST | `/api/sachet/refresh` | Pull Sachet now and trigger matching SOS |
| POST | `/api/sachet/simulate` | Ingest `data/fixtures/sample-cap.xml` (demo flood over Bidar) |
| POST | `/api/fall-events` | Phone freefall/impact + GPS → fall SOS countdown |
| POST | `/api/sos-events` | Same; `triggerType` can be `fall` or `disaster` |
| POST | `/api/sos-events/:id/cancel` | User responded in time |
| PATCH | `/api/sos-events/:id/location` | Update GPS while pending/alerted |
| GET | `/api/sos-events/:id` | Status: `pending` \| `cancelled` \| `alerted` |

**Heartbeat**

```bash
curl -X POST http://localhost:3000/api/users/$USER_ID/location \
  -H "x-api-key: $API_KEY" -H "Content-Type: application/json" \
  -d '{"latitude":17.9133,"longitude":77.5199,"accuracyMeters":10}'
```

**Freefall**

```bash
curl -X POST http://localhost:3000/api/fall-events \
  -H "x-api-key: $API_KEY" -H "Content-Type: application/json" \
  -d '{"userId":"'"$USER_ID"'","latitude":17.9133,"longitude":77.5199,"accuracyMeters":5}'
```

**I'm OK**

```bash
curl -X POST http://localhost:3000/api/sos-events/$SOS_ID/cancel \
  -H "x-api-key: $API_KEY"
```

**Demo disaster without waiting for a live NDMA alert**

```bash
curl -X POST http://localhost:3000/api/sachet/simulate \
  -H "x-api-key: $API_KEY" -H "Content-Type: application/json" -d '{}'
```

Then cancel within `DISASTER_GRACE_PERIOD_SECONDS` or let it lapse (with `SMS_DRY_RUN=true` messages print to the server log).

## Sachet integration notes

- Index: `SACHET_RSS_URL` (India CAP RSS; each item links to a CAP 1.2 XML).
- Detail: `GET .../FetchXMLFile?identifier=...` with `If-None-Match` as required by [NDMA's agency guide](https://sachet.ndma.gov.in/docs/Integration_Guide_For_Agencies.pdf).
- Matching: CAP `polygon` (lat,lon pairs), `circle` (lat,lon radiusKm), then district substring on `areaDesc`.
- Filter: `SACHET_MIN_SEVERITY` (default `Moderate`). Inactive / expired / Cancel messages are skipped.
- Some networks block sachet.ndma.gov.in (WAF). Cached alerts and `/api/sachet/simulate` still let you develop. Confirm the RSS URL if NDMA changes the public feed path.

## App responsibilities

- Detect freefall/impact on device, then `POST /api/fall-events`.
- Send GPS often (`POST /api/users/:id/location`) so disaster matching has a fresh point.
- Poll `pending-sos` (or push later) and show a full-screen "Are you safe?" with a cancel call.
- Keep sending `PATCH .../location` while an SOS is pending.

## Files

```
src/
  config/db.js              SQLite schema
  config/auth.js            API key
  models/sosEvent.js        Users, SOS rows, recipients
  utils/geo.js              Point in polygon / circle
  services/sachetParser.js  CAP + RSS XML
  services/sachetClient.js  ETag fetch + cache
  services/disasterSos.js   Match alerts → start countdown
  services/notifier.js      SMS (Twilio or dry-run)
  services/escalation.js    Notify contacts, rescuers, NGOs
  jobs/scheduler.js         Timers, overdue sweep, Sachet cron
  routes/                   HTTP
  seed.js
data/fixtures/sample-cap.xml
```
