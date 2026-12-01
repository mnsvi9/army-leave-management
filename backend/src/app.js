const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const applicationRoutes = require('./routes/applicationRoutes');
const staffRoutes = require('./routes/staffRoutes');
const officerRoutes = require('./routes/officerRoutes');
const reportRoutes = require('./routes/reportRoutes');

const app = express();

// Trust local reverse proxy (Apache 2.4 on 127.0.0.1) for X-Forwarded-* headers
app.set('trust proxy', 'loopback');

const corsOrigin = process.env.CORS_ORIGIN || '*';
const allowedOrigins =
  corsOrigin === '*'
    ? true
    : corsOrigin.split(',').map((o) => o.trim()).filter(Boolean);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    // Plain-HTTP LAN deployment: don't force browsers to upgrade asset
    // requests to HTTPS or pin HTTPS via HSTS (breaks http://192.168.x.x).
    contentSecurityPolicy: {
      directives: { upgradeInsecureRequests: null },
    },
    strictTransportSecurity: false,
    crossOriginOpenerPolicy: false,
    originAgentCluster: false,
  })
);
app.use(
  cors({
    origin: allowedOrigins,
    credentials: false,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    prototype: true,
    notice: 'Internal Administrative Leave Management Prototype (Fictional Data Only)',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/officer', officerRoutes);
app.use('/api/reports', reportRoutes);

// Serve the built React frontend from the same server/port, so LAN clients
// only need http://<host-ip>:<PORT> and API calls stay same-origin.
const FRONTEND_DIST = path.resolve(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(path.join(FRONTEND_DIST, 'index.html'))) {
  app.use(express.static(FRONTEND_DIST));
  app.get(/^\/(?!api(\/|$)).*/, (req, res) => {
    res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  });
}

app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

app.use((err, req, res, next) => {
  console.error('Unhandled backend error:', err);
  res.status(err.statusCode || 500).json({
    error: err.message || 'Internal server error.',
  });
});

module.exports = app;
