// routes/auth.js
const express = require('express');
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const { getPool, sql, withTransaction } = require('../db');
const { isEmail, normaliseEmail, isUkPhone, normalisePhone } = require('../lib/validate');
const router  = express.Router();

const MIN_PASSWORD = 8;

// Sign up
router.post('/signup', async (req, res) => {
  const name     = String(req.body.name || '').trim().replace(/\s+/g, ' ');
  const email    = normaliseEmail(req.body.email);
  const password = String(req.body.password || '');
  const phone    = req.body.phone ? normalisePhone(req.body.phone) : '';
  const city     = String(req.body.city || '').trim() || null;

  if (name.length < 2 || name.length > 100)
    return res.status(400).json({ message: 'Please enter your full name.' });
  if (!isEmail(email))
    return res.status(400).json({ message: 'Please enter a valid email address.' });
  if (password.length < MIN_PASSWORD)
    return res.status(400).json({ message: `Password must be at least ${MIN_PASSWORD} characters.` });
  if (phone && !isUkPhone(phone))
    return res.status(400).json({ message: 'Please enter a valid UK phone number, e.g. 07700 900123.' });

  const parts     = name.split(' ');
  const firstName = parts[0];
  const lastName  = parts.slice(1).join(' ') || '';

  try {
    // Hash password BEFORE the transaction (CPU-intensive work, no need to hold locks)
    const hashed = await bcrypt.hash(password, 10);

    await withTransaction(sql.ISOLATION_LEVEL.SERIALIZABLE, async (txn) => {
      // SERIALIZABLE prevents two sign-ups with the same email racing each other
      const existing = await new sql.Request(txn)
        .input('email', sql.VarChar, email)
        .query('SELECT login_id FROM Logins WHERE LOWER(email) = @email');
      if (existing.recordset.length > 0) {
        const err = new Error('An account with this email already exists. Try signing in.');
        err.statusCode = 409;
        throw err;
      }

      const roleResult = await new sql.Request(txn)
        .query("SELECT role_id FROM Roles WHERE role_name = 'user'");
      if (roleResult.recordset.length === 0) {
        const err = new Error('User role not configured in database.');
        err.statusCode = 500;
        throw err;
      }
      const roleId = roleResult.recordset[0].role_id;

      const loginResult = await new sql.Request(txn)
        .input('email',    sql.VarChar, email)
        .input('username', sql.VarChar, email)
        .input('password', sql.VarChar, hashed)
        .input('role_id',  sql.Int,     roleId)
        .query(`INSERT INTO Logins (email, username, password, role_id)
                OUTPUT INSERTED.login_id
                VALUES (@email, @username, @password, @role_id)`);
      const loginId = loginResult.recordset[0].login_id;

      const userResult = await new sql.Request(txn)
        .input('login_id',   sql.Int,     loginId)
        .input('first_name', sql.VarChar, firstName)
        .input('last_name',  sql.VarChar, lastName)
        .input('city',       sql.VarChar, city)
        .query(`INSERT INTO Users (login_id, first_name, last_name, city)
                OUTPUT INSERTED.user_id
                VALUES (@login_id, @first_name, @last_name, @city)`);
      const userId = userResult.recordset[0].user_id;

      if (phone) {
        await new sql.Request(txn)
          .input('user_id',      sql.Int,     userId)
          .input('phone_number', sql.VarChar, phone)
          .query('INSERT INTO User_Phone_Numbers (user_id, phone_number, is_primary) VALUES (@user_id, @phone_number, 1)');
      }
    });

    res.status(201).json({ message: 'Account created successfully.' });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ message: err.message });
    console.error('Signup error:', err);
    res.status(500).json({ message: 'Server error during sign up.' });
  }
});

// Login
router.post('/login', async (req, res) => {
  const email    = normaliseEmail(req.body.email);
  const password = String(req.body.password || '');

  if (!email || !password)
    return res.status(400).json({ message: 'Email and password are required.' });

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('email', sql.VarChar, email)
      .query(`
        SELECT l.login_id, l.email, l.password, r.role_name
        FROM   Logins l
        JOIN   Roles  r ON r.role_id = l.role_id
        WHERE  LOWER(l.email) = @email
      `);

    if (result.recordset.length === 0)
      return res.status(401).json({ message: 'Incorrect email or password.' });

    const login = result.recordset[0];
    const match = await bcrypt.compare(password, login.password);
    if (!match)
      return res.status(401).json({ message: 'Incorrect email or password.' });

    let profile = {};

    if (login.role_name === 'admin') {
      const a = await pool.request()
        .input('login_id', sql.Int, login.login_id)
        .query(`SELECT a.first_name, a.last_name, a.department, a.is_active,
                       (SELECT user_id FROM Users WHERE login_id = a.login_id) AS user_id
                FROM Admins a WHERE a.login_id = @login_id`);
      if (a.recordset.length > 0) {
        const ad = a.recordset[0];
        if (!ad.is_active)
          return res.status(403).json({ message: 'This admin account is suspended.' });
        profile = {
          user_id:    ad.user_id || null,
          name:       `${ad.first_name} ${ad.last_name}`.trim(),
          department: ad.department || '',
        };
      }
    } else {
      const u = await pool.request()
        .input('login_id', sql.Int, login.login_id)
        .query(`SELECT u.user_id, u.first_name, u.last_name, u.city, u.is_active,
                       (SELECT TOP 1 phone_number FROM User_Phone_Numbers WHERE user_id = u.user_id) AS phone
                FROM Users u WHERE u.login_id = @login_id`);
      if (u.recordset.length > 0) {
        const usr = u.recordset[0];
        if (!usr.is_active)
          return res.status(403).json({ message: 'Your account has been suspended. Please contact us.' });
        profile = {
          user_id: usr.user_id,
          name:    `${usr.first_name} ${usr.last_name}`.trim(),
          city:    usr.city  || '',
          phone:   usr.phone || '',
        };
      }
    }

    await pool.request()
      .input('login_id', sql.Int, login.login_id)
      .query('UPDATE Logins SET last_login = GETDATE() WHERE login_id = @login_id');

    const token = jwt.sign(
      { login_id: login.login_id, role: login.role_name },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({ token, role: login.role_name, email: login.email, profile });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Server error during sign in.' });
  }
});

module.exports = router;
