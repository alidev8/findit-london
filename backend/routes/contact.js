// routes/contact.js — public contact form
const express = require('express');
const { getPool, sql } = require('../db');
const { optionalAuth } = require('../lib/auth');
const { isEmail, normaliseEmail } = require('../lib/validate');
const router  = express.Router();

// POST /api/contact  body: { name, email, subject, message }
router.post('/', optionalAuth, async (req, res) => {
  const name    = String(req.body.name || '').trim().slice(0, 100);
  const email   = normaliseEmail(req.body.email).slice(0, 255);
  const subject = String(req.body.subject || 'General enquiry').trim().slice(0, 200) || 'General enquiry';
  const message = String(req.body.message || '').trim().slice(0, 5000);

  if (!name) return res.status(400).json({ message: 'Please enter your name.' });
  if (!isEmail(email)) return res.status(400).json({ message: 'Please enter a valid email address.' });
  if (message.length < 5) return res.status(400).json({ message: 'Please write a short message.' });

  try {
    const pool = await getPool();
    let userId = null;
    if (req.user) {
      const ur = await pool.request()
        .input('lid', sql.Int, req.user.login_id)
        .query('SELECT user_id FROM Users WHERE login_id = @lid');
      userId = ur.recordset[0]?.user_id || null;
    }
    if (!userId) {
      const ur = await pool.request()
        .input('email', sql.VarChar, email)
        .query('SELECT u.user_id FROM Users u JOIN Logins l ON l.login_id = u.login_id WHERE LOWER(l.email) = @email');
      userId = ur.recordset[0]?.user_id || null;
    }

    await pool.request()
      .input('name',    sql.VarChar,  name)
      .input('email',   sql.VarChar,  email)
      .input('subject', sql.VarChar,  subject)
      .input('msg',     sql.NVarChar, message)
      .input('uid',     sql.Int,      userId)
      .query(`INSERT INTO Contact_Messages (sender_name, sender_email, subject, message, user_id)
              VALUES (@name, @email, @subject, @msg, @uid)`);

    res.json({ message: 'Thanks — your message has been sent. We usually reply within one working day.' });
  } catch (err) {
    console.error('POST /contact error:', err);
    res.status(500).json({ message: 'Server error. Please try again.' });
  }
});

module.exports = router;
