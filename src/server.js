require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const { requireApiKey } = require('./config/auth');
const { router: sosRouter } = require('./routes/sosEvents');
const fallEventRoutes = require('./routes/fallEvents');
const userRoutes = require('./routes/users');
const sachetRoutes = require('./routes/sachet');
const { startSweep, startSachetPoll } = require('./jobs/scheduler');

require('./config/db');

const app = express();
app.use(helmet());
app.use(express.json({ limit: '1mb' }));

app.use(rateLimit({ windowMs: 60 * 1000, max: 120 }));

app.get('/health', (req, res) => res.json({ ok: true, service: 'disaster-sos-backend' }));

app.use('/api/sos-events', requireApiKey, sosRouter);
app.use('/api/fall-events', requireApiKey, fallEventRoutes);
app.use('/api/users', requireApiKey, userRoutes);
app.use('/api/sachet', requireApiKey, sachetRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Disaster SOS backend listening on port ${PORT}`);
  startSweep();
  startSachetPoll();
});
