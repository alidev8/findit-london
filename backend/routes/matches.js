// routes/matches.js — a user's confirmed matches + handover confirmation
const express = require('express');
const { getPool, sql, withTransaction } = require('../db');
const { requireUser } = require('../lib/auth');
const { notify, notifyAdmins, NTYPE } = require('../lib/notify');
const { MATCH } = require('../lib/statuses');
const router  = express.Router();

// GET /api/matches/mine — confirmed and completed matches I'm part of
router.get('/mine', requireUser, async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('uid', sql.Int, req.userId)
      .query(`
        SELECT m.match_id, m.match_date, CAST(m.similarity_score AS INT) AS similarity_score,
               CASE m.mstatus_id WHEN ${MATCH.completed} THEN 'completed' ELSE 'confirmed' END AS status,
               li.lost_id,  li.item_name AS lost_item_name,  li.lost_date,
               fi.found_id, fi.item_name AS found_item_name, fi.found_date,
               lostLoc.city AS lost_city, lostLoc.area AS lost_area,
               foundLoc.city AS found_city, foundLoc.area AS found_area,
               lu.user_id AS lost_user_id,  LTRIM(RTRIM(lu.first_name + ' ' + lu.last_name)) AS lost_user_name,  ll.email AS lost_user_email,
               fu.user_id AS found_user_id, LTRIM(RTRIM(fu.first_name + ' ' + fu.last_name)) AS found_user_name, fl.email AS found_user_email,
               CASE WHEN li.user_id = @uid THEN 'lost_owner' ELSE 'finder' END AS my_role,
               (SELECT TOP 1 image_url FROM Item_Images WHERE item_type_id = 1 AND item_id = li.lost_id  AND is_primary = 1) AS lost_image,
               (SELECT TOP 1 image_url FROM Item_Images WHERE item_type_id = 2 AND item_id = fi.found_id AND is_primary = 1) AS found_image,
               CASE WHEN EXISTS (SELECT 1 FROM Notifications n WHERE n.related_entity = 'handover' AND n.related_id = m.match_id)
                    THEN 1 ELSE 0 END AS handover_notified
        FROM Matches m
        JOIN Lost_Items  li ON li.lost_id  = m.lost_id
        JOIN Found_Items fi ON fi.found_id = m.found_id
        JOIN Users lu  ON lu.user_id  = li.user_id
        JOIN Logins ll ON ll.login_id = lu.login_id
        JOIN Users fu  ON fu.user_id  = fi.user_id
        JOIN Logins fl ON fl.login_id = fu.login_id
        LEFT JOIN Locations lostLoc  ON lostLoc.location_id  = li.location_id
        LEFT JOIN Locations foundLoc ON foundLoc.location_id = fi.location_id
        WHERE m.mstatus_id IN (${MATCH.confirmed}, ${MATCH.completed})
          AND (li.user_id = @uid OR fi.user_id = @uid)
        ORDER BY CASE WHEN m.mstatus_id = ${MATCH.confirmed} THEN 0 ELSE 1 END, m.match_date DESC
      `);
    res.json({ matches: result.recordset });
  } catch (err) {
    console.error('GET /matches/mine error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// POST /api/matches/:matchId/handover — "Handover complete" (notifies admins once)
router.post('/:matchId/handover', requireUser, async (req, res) => {
  const matchId = parseInt(req.params.matchId, 10);
  if (!matchId) return res.status(400).json({ message: 'Invalid match.' });

  try {
    const pool = await getPool();
    let already = false;
    await withTransaction(sql.ISOLATION_LEVEL.SERIALIZABLE, async (txn) => {
      const r = await new sql.Request(txn)
        .input('mid', sql.Int, matchId)
        .input('uid', sql.Int, req.userId)
        .query(`
          SELECT li.item_name AS lost_item_name, li.user_id AS lost_user_id, fi.user_id AS found_user_id,
                 (SELECT LTRIM(RTRIM(first_name + ' ' + last_name)) FROM Users WHERE user_id = @uid) AS me
          FROM Matches m
          JOIN Lost_Items  li ON li.lost_id  = m.lost_id
          JOIN Found_Items fi ON fi.found_id = m.found_id
          WHERE m.match_id = @mid AND m.mstatus_id = ${MATCH.confirmed}
            AND (li.user_id = @uid OR fi.user_id = @uid)`);
      const info = r.recordset[0];
      if (!info) {
        const err = new Error('Match not found, already completed, or not yours.');
        err.statusCode = 404;
        throw err;
      }

      const dupe = await new sql.Request(txn).input('mid', sql.Int, matchId)
        .query("SELECT 1 FROM Notifications WHERE related_entity = 'handover' AND related_id = @mid");
      if (dupe.recordset.length > 0) { already = true; return; }

      await notifyAdmins(txn, {
        type: NTYPE.handover, entity: 'handover', relatedId: matchId,
        message: `Handover confirmed: ${info.me} says "${info.lost_item_name}" has been handed over (match #${matchId}). Please mark it as returned.`,
      });
      const other = info.lost_user_id === req.userId ? info.found_user_id : info.lost_user_id;
      await notify(txn, {
        userId: other, type: NTYPE.handover, entity: 'match', relatedId: matchId,
        message: `${info.me} confirmed the handover of "${info.lost_item_name}". Thanks for helping!`,
      });
    });

    res.json({ message: already ? 'Handover was already confirmed — our team has been told.' : 'Handover confirmed. Our team will mark the item as returned.' });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ message: err.message });
    console.error('POST /matches/handover error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

module.exports = router;
