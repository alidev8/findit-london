// FindIt London API
const express = require('express');
const cors    = require('cors');
const path    = require('path');
const multer  = require('multer');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.warn('WARNING: JWT_SECRET is missing or shorter than 32 characters. Set a long random value in .env');
}

// Connect to the database, apply pending migrations, then check the claims schema
const { getPool } = require('./db');
const { ensureClaimsSchema } = require('./lib/claimsDb');
const { runMigrations } = require('./lib/migrations');
getPool()
  .then(async (pool) => {
    await runMigrations(pool);
    await ensureClaimsSchema(pool);
  })
  .then(() => console.log('Database ready'))
  .catch((err) => console.error('DB startup failed:', err.message));

const authRoutes    = require('./routes/auth');
const userRoutes    = require('./routes/user');
const itemsRoutes   = require('./routes/Items');
const adminRoutes   = require('./routes/admin');
const contactRoutes = require('./routes/contact');
const matchesRoutes = require('./routes/matches');
const app  = express();
const PORT = process.env.PORT || 5000;

// Middleware
// CORS_ORIGINS can list several origins, comma separated (e.g. your hosted site)
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000')
  .split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    return cb(null, false);
  },
}));
app.use(express.json({ limit: '100kb' }));
app.disable('x-powered-by');

// Serve uploaded images as static files
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { maxAge: '7d' }));

// Routes
app.use('/api/auth',    authRoutes);
app.use('/api/user',    userRoutes);
app.use('/api/items',   itemsRoutes);
app.use('/api/admin',   adminRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/matches', matchesRoutes);

// Health check
app.get('/api/health', (_req, res) => res.json({ status: 'ok', region: 'UK' }));

// Unknown API route → JSON 404
app.use('/api', (_req, res) => res.status(404).json({ message: 'Not found.' }));

// Error handler → always JSON (upload limits, bad JSON, etc.)
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE'
      ? 'Each photo must be 5 MB or smaller.'
      : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE'
        ? 'You can upload up to 10 photos.'
        : err.message;
    return res.status(400).json({ message: msg });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid request body.' });
  }
  if (err && /Only image files/i.test(err.message)) {
    return res.status(400).json({ message: 'Only image files (JPG, PNG, WebP, GIF) can be uploaded.' });
  }
  console.error('Unhandled error:', err);
  res.status(500).json({ message: 'Server error.' });
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
