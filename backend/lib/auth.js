// lib/auth.js — shared authentication middleware
const jwt = require('jsonwebtoken');
const { getPool, sql } = require('../db');

function readToken(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return null;
  }
}

// Attaches req.user if a valid token is present; never blocks.
function optionalAuth(req, _res, next) {
  req.user = readToken(req);
  next();
}

// Requires a valid token (user or admin).
function requireAuth(req, res, next) {
  const decoded = readToken(req);
  if (!decoded) {
    const hasHeader = !!req.headers.authorization;
    return res.status(401).json({ message: hasHeader ? 'Your session has expired. Please sign in again.' : 'Please sign in first.' });
  }
  req.user = decoded;
  next();
}

// Requires a signed-in account that has a Users row and is not suspended.
// Sets req.userId (Users.user_id).
async function requireUser(req, res, next) {
  requireAuth(req, res, async () => {
    try {
      const pool = await getPool();
      const r = await pool.request()
        .input('login_id', sql.Int, req.user.login_id)
        .query('SELECT user_id, is_active FROM Users WHERE login_id = @login_id');
      const row = r.recordset[0];
      if (!row) return res.status(404).json({ message: 'Account not found.' });
      if (!row.is_active) return res.status(403).json({ message: 'Your account has been suspended.' });
      req.userId = row.user_id;
      next();
    } catch (err) {
      console.error('requireUser error:', err);
      res.status(500).json({ message: 'Server error.' });
    }
  });
}

function requireAdmin(req, res, next) {
  const decoded = readToken(req);
  if (!decoded) return res.status(401).json({ message: 'Please sign in first.' });
  if (decoded.role !== 'admin') return res.status(403).json({ message: 'Admin access required.' });
  req.user = decoded;
  next();
}

module.exports = { readToken, optionalAuth, requireAuth, requireUser, requireAdmin };
