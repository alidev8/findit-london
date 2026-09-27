// routes/user.js
const express = require('express');
const bcrypt  = require('bcryptjs');
const { getPool, sql, withTransaction } = require('../db');
const { requireUser } = require('../lib/auth');
const { isUkPhone, normalisePhone, normaliseEmail, isEmail } = require('../lib/validate');
const { LOST, FOUND } = require('../lib/statuses');
const router  = express.Router();

// GET /api/user/me
router.get('/me', requireUser, async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('uid', sql.Int, req.userId)
      .query(`
        SELECT u.user_id, u.first_name, u.last_name, u.city, u.is_verified,
               l.email, l.username,
               (SELECT TOP 1 phone_number FROM User_Phone_Numbers WHERE user_id = u.user_id) AS phone
        FROM   Users  u
        JOIN   Logins l ON l.login_id = u.login_id
        WHERE  u.user_id = @uid
      `);
    const u = result.recordset[0];
    res.json({
      user_id:     u.user_id,
      name:        `${u.first_name} ${u.last_name}`.trim(),
      email:       u.email,
      username:    u.username,
      city:        u.city  || '',
      phone:       u.phone || '',
      is_verified: u.is_verified,
    });
  } catch (err) {
    console.error('GET /user/me error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// PATCH /api/user/me — update phone / borough-city
router.patch('/me', requireUser, async (req, res) => {
  const { city } = req.body;
  const phone = req.body.phone !== undefined ? normalisePhone(req.body.phone) : undefined;

  if (phone && !isUkPhone(phone))
    return res.status(400).json({ message: 'Please enter a valid UK phone number, e.g. 07700 900123.' });
  if (city !== undefined && String(city).length > 100)
    return res.status(400).json({ message: 'Borough / city is too long.' });

  try {
    const result = await withTransaction(sql.ISOLATION_LEVEL.READ_COMMITTED, async (txn) => {
      if (city !== undefined) {
        await new sql.Request(txn)
          .input('uid',  sql.Int,     req.userId)
          .input('city', sql.VarChar, String(city).trim() || null)
          .query('UPDATE Users SET city = @city WHERE user_id = @uid');
      }

      if (phone !== undefined) {
        const existing = await new sql.Request(txn)
          .input('uid', sql.Int, req.userId)
          .query('SELECT TOP 1 phone_id FROM User_Phone_Numbers WHERE user_id = @uid ORDER BY is_primary DESC, phone_id');
        if (existing.recordset.length > 0 && phone) {
          await new sql.Request(txn)
            .input('pid', sql.Int, existing.recordset[0].phone_id)
            .input('phone', sql.VarChar, phone)
            .query('UPDATE User_Phone_Numbers SET phone_number = @phone WHERE phone_id = @pid');
        } else if (existing.recordset.length > 0 && !phone) {
          await new sql.Request(txn)
            .input('uid', sql.Int, req.userId)
            .query('DELETE FROM User_Phone_Numbers WHERE user_id = @uid');
        } else if (phone) {
          await new sql.Request(txn)
            .input('uid', sql.Int, req.userId)
            .input('phone', sql.VarChar, phone)
            .query('INSERT INTO User_Phone_Numbers (user_id, phone_number, is_primary) VALUES (@uid, @phone, 1)');
        }
      }

      const updated = await new sql.Request(txn)
        .input('uid', sql.Int, req.userId)
        .query(`
          SELECT u.first_name, u.last_name, u.city, l.email,
                 (SELECT TOP 1 phone_number FROM User_Phone_Numbers WHERE user_id = u.user_id) AS phone
          FROM Users u JOIN Logins l ON l.login_id = u.login_id
          WHERE u.user_id = @uid
        `);
      const u = updated.recordset[0];
      return {
        message: 'Profile updated.',
        profile: {
          name:  `${u.first_name} ${u.last_name}`.trim(),
          email: u.email,
          city:  u.city  || '',
          phone: u.phone || '',
        },
      };
    });
    res.json(result);
  } catch (err) {
    console.error('PATCH /user/me error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// POST /api/user/password
router.post('/password', requireUser, async (req, res) => {
  const { oldPassword, newPassword } = req.body;
  if (!oldPassword || !newPassword)
    return res.status(400).json({ message: 'Please enter your current and new password.' });
  if (String(newPassword).length < 8)
    return res.status(400).json({ message: 'New password must be at least 8 characters.' });

  try {
    await withTransaction(sql.ISOLATION_LEVEL.READ_COMMITTED, async (txn) => {
      const result = await new sql.Request(txn)
        .input('login_id', sql.Int, req.user.login_id)
        .query('SELECT password FROM Logins WHERE login_id = @login_id');
      const match = await bcrypt.compare(String(oldPassword), result.recordset[0].password);
      if (!match) {
        const err = new Error('Your current password is incorrect.');
        err.statusCode = 400;
        throw err;
      }
      const newHash = await bcrypt.hash(String(newPassword), 10);
      await new sql.Request(txn)
        .input('login_id', sql.Int,     req.user.login_id)
        .input('password', sql.VarChar, newHash)
        .query('UPDATE Logins SET password = @password WHERE login_id = @login_id');
    });
    res.json({ message: 'Password updated.' });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ message: err.message });
    console.error('POST /user/password error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// GET /api/user/stats
router.get('/stats', requireUser, async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request()
      .input('uid', sql.Int, req.userId)
      .query(`
        SELECT
          (SELECT COUNT(*) FROM Lost_Items  WHERE user_id = @uid) AS lostTotal,
          (SELECT COUNT(*) FROM Found_Items WHERE user_id = @uid) AS foundTotal,
          (SELECT COUNT(*) FROM Lost_Items  WHERE user_id = @uid AND status_id = ${LOST.active})     AS lostActive,
          (SELECT COUNT(*) FROM Found_Items WHERE user_id = @uid AND status_id = ${FOUND.unclaimed}) AS foundActive,
          (SELECT COUNT(*) FROM Lost_Items  WHERE user_id = @uid AND status_id IN (${LOST.matched}, ${LOST.returned}))   AS lostMatched,
          (SELECT COUNT(*) FROM Found_Items WHERE user_id = @uid AND status_id IN (${FOUND.matched}, ${FOUND.returned})) AS foundMatched,
          (SELECT COUNT(*) FROM Lost_Items  WHERE user_id = @uid AND status_id = ${LOST.returned})  AS lostReturned,
          (SELECT COUNT(*) FROM Found_Items WHERE user_id = @uid AND status_id = ${FOUND.returned}) AS foundReturned
      `);
    const s = r.recordset[0];
    res.json({
      totalReports:   s.lostTotal + s.foundTotal,
      activeListings: s.lostActive + s.foundActive,
      matchFound:     s.lostMatched + s.foundMatched,
      returnedItems:  s.lostReturned + s.foundReturned,
    });
  } catch (err) {
    console.error('GET /user/stats error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// GET /api/user/lookup?email=xxx — resolve an email to a user (for "Report a user")
router.get('/lookup', requireUser, async (req, res) => {
  const email = normaliseEmail(req.query.email);
  if (!isEmail(email)) return res.status(400).json({ message: 'Please enter a valid email address.' });
  try {
    const pool = await getPool();
    const r = await pool.request()
      .input('email', sql.VarChar, email)
      .query(`SELECT u.user_id, u.first_name + ' ' + u.last_name AS name
              FROM Users u
              JOIN Logins l ON l.login_id = u.login_id
              JOIN Roles  r ON r.role_id  = l.role_id
              WHERE LOWER(l.email) = @email AND r.role_name = 'user'`);
    if (r.recordset.length === 0)
      return res.status(404).json({ message: 'No user found with that email address.' });
    res.json({ user_id: r.recordset[0].user_id, name: r.recordset[0].name.trim() });
  } catch (err) {
    console.error('GET /user/lookup error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// GET /api/user/notifications
router.get('/notifications', requireUser, async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request()
      .input('uid', sql.Int, req.userId)
      .query(`
        SELECT TOP 30 n.notification_id, n.message, n.is_read,
               n.created_at, n.related_entity, n.related_id,
               nt.type_name AS type
        FROM Notifications n
        JOIN Notif_Types nt ON nt.ntype_id = n.ntype_id
        WHERE n.user_id = @uid
        ORDER BY n.created_at DESC
      `);
    res.json({ notifications: r.recordset });
  } catch (err) {
    console.error('GET /user/notifications error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// POST /api/user/notifications/read — mark all of MY notifications as read
router.post('/notifications/read', requireUser, async (req, res) => {
  try {
    const pool = await getPool();
    await pool.request()
      .input('uid', sql.Int, req.userId)
      .query('UPDATE Notifications SET is_read = 1 WHERE user_id = @uid AND is_read = 0');
    res.json({ message: 'All notifications marked as read.' });
  } catch (err) {
    console.error('POST /user/notifications/read error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// PATCH /api/user/notifications/:id/read — only your own notification
router.patch('/notifications/:id/read', requireUser, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!id) return res.status(400).json({ message: 'Invalid notification.' });
  try {
    const pool = await getPool();
    const r = await pool.request()
      .input('id',  sql.Int, id)
      .input('uid', sql.Int, req.userId)
      .query('UPDATE Notifications SET is_read = 1 WHERE notification_id = @id AND user_id = @uid');
    if (r.rowsAffected[0] === 0) return res.status(404).json({ message: 'Notification not found.' });
    res.json({ message: 'Marked as read.' });
  } catch (err) {
    console.error('PATCH /user/notifications error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

module.exports = router;
