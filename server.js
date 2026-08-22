require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const { requireApiKey } = require('./config/auth');
const fallEventRoutes = require('./routes/fallEvents');
const { startSweep } = require('./jobs/scheduler');

require('./config/db'); // ensures tables exist on boot

const app = express();
app.use(helmet());
app.use(express.json());

// Basic abuse protection — tune for real traffic.
app.use(rateLimit({ windowMs: 60 * 1000, max: 60 }));

app.get('/health', (req, res) => res.json({ ok: true }));

app.use('/api/fall-events', requireApiKey, fallEventRoutes);

// Catch-all error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Fall-detection backend listening on port ${PORT}`);
  startSweep(); // restart-safe escalation check
});
