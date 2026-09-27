// Admin API: moderation, matching, claims and messages
const express = require('express');
const { getPool, sql, withTransaction } = require('../db');
const { listClaims, updateClaimStatus, countPendingClaims } = require('../lib/claimsDb');
const { requireAdmin } = require('../lib/auth');
const { notify, NTYPE } = require('../lib/notify');
const {
  LOST, FOUND, MATCH, LOST_OPEN, FOUND_OPEN, statusIdFor, list,
} = require('../lib/statuses');
const { scoreMatch, shouldSuggest } = require('../lib/matching');
const { deleteItemCascade, removeFiles } = require('./Items');
const router  = express.Router();

router.use(requireAdmin);

/* helper: admin_id and Users.user_id for the signed-in admin */
async function getAdminIds(pool, loginId) {
  const r = await pool.request()
    .input('lid', sql.Int, loginId)
    .query(`SELECT (SELECT admin_id FROM Admins WHERE login_id = @lid) AS admin_id,
                   (SELECT user_id  FROM Users  WHERE login_id = @lid) AS user_id`);
  return r.recordset[0] || { admin_id: null, user_id: null };
}

async function ensureMatchSchema(pool) {
  const steps = [
    `IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'Match_Statuses')
     BEGIN
       CREATE TABLE Match_Statuses (mstatus_id INT PRIMARY KEY, status_name VARCHAR(20) NOT NULL UNIQUE);
       INSERT INTO Match_Statuses (mstatus_id, status_name) VALUES (1,'pending'),(2,'confirmed'),(3,'rejected'),(4,'completed');
     END`,
    `IF COL_LENGTH('Matches', 'mstatus_id') IS NULL ALTER TABLE Matches ADD mstatus_id INT NOT NULL DEFAULT 1`,
    `IF COL_LENGTH('Matches', 'match_type') IS NULL ALTER TABLE Matches ADD match_type VARCHAR(10) NULL`,
    `IF COL_LENGTH('Matches', 'notes') IS NULL ALTER TABLE Matches ADD notes NVARCHAR(MAX) NULL`,
    `IF COL_LENGTH('Matches', 'similarity_score') IS NOT NULL ALTER TABLE Matches ALTER COLUMN similarity_score DECIMAL(5,2) NULL`,
  ];
  for (const q of steps) {
    try { await pool.request().query(q); } catch (e) { console.warn('ensureMatchSchema:', e.message); }
  }
}

let schemaChecked = false;
async function matchSchemaOnce(pool) {
  if (schemaChecked) return;
  await ensureMatchSchema(pool);
  schemaChecked = true;
}

async function generateSuggestedMatches(pool) {
  await matchSchemaOnce(pool);

  const rows = await pool.request().query(`
    SELECT
      li.lost_id, fi.found_id,
      li.category_id AS lost_category_id, fi.category_id AS found_category_id,
      li.item_name AS lost_item_name, fi.item_name AS found_item_name,
      li.brand AS lost_brand, fi.brand AS found_brand,
      li.size AS lost_size, fi.size AS found_size,
      li.serial_number AS lost_serial_number, fi.serial_number AS found_serial_number,
      CAST(li.description AS NVARCHAR(MAX)) AS lost_description,
      CAST(fi.description AS NVARCHAR(MAX)) AS found_description,
      li.lost_date, fi.found_date,
      lostLoc.city AS lost_city, foundLoc.city AS found_city,
      lostLoc.area AS lost_area, foundLoc.area AS found_area,
      lostLoc.postcode AS lost_postcode, foundLoc.postcode AS found_postcode,
      (SELECT STRING_AGG(color, ',') FROM Lost_Item_Colors WHERE lost_id = li.lost_id) AS lost_colors,
      (SELECT STRING_AGG(color, ',') FROM Found_Item_Colors WHERE found_id = fi.found_id) AS found_colors
    FROM Lost_Items li
    JOIN Found_Items fi ON fi.status_id IN (${list(FOUND_OPEN)}) AND fi.user_id <> li.user_id
    LEFT JOIN Locations lostLoc  ON lostLoc.location_id  = li.location_id
    LEFT JOIN Locations foundLoc ON foundLoc.location_id = fi.location_id
    WHERE li.status_id IN (${list(LOST_OPEN)})
      AND NOT EXISTS (
        SELECT 1 FROM Matches m
        WHERE m.lost_id = li.lost_id AND m.found_id = fi.found_id AND m.mstatus_id <> ${MATCH.pending})
  `);

  const scored = rows.recordset
    .map((pair) => ({ pair, scored: scoreMatch(pair) }))
    .sort((a, b) => b.scored.score - a.scored.score);

  const toUpsert = scored.filter(({ pair, scored: s }, i) => shouldSuggest(pair, s.score) && (s.score >= 40 || i < 25));
  if (toUpsert.length === 0) return { candidates: rows.recordset.length, suggestions: 0 };

  const count = await withTransaction(sql.ISOLATION_LEVEL.READ_COMMITTED, async (txn) => {
    let n = 0;
    for (const { pair, scored: s } of toUpsert) {
      const reason = s.score >= 40 ? s.reason : `${s.reason}; low-confidence`;
      await new sql.Request(txn)
        .input('lost_id',  sql.Int,          pair.lost_id)
        .input('found_id', sql.Int,          pair.found_id)
        .input('score',    sql.Decimal(5, 2), s.score)
        .input('notes',    sql.NVarChar,     `Auto suggestion: ${reason}`)
        .query(`
          DECLARE @sql NVARCHAR(MAX);
          DECLARE @params NVARCHAR(MAX) = N'@lost_id INT, @found_id INT, @score DECIMAL(5,2), @notes NVARCHAR(MAX)';
          IF COL_LENGTH('Matches', 'match_type_id') IS NOT NULL
            SET @sql = N'
              IF EXISTS (SELECT 1 FROM Matches WHERE lost_id = @lost_id AND found_id = @found_id AND mstatus_id = 1)
                UPDATE Matches SET similarity_score = @score, notes = @notes
                WHERE lost_id = @lost_id AND found_id = @found_id AND mstatus_id = 1
              ELSE
                INSERT INTO Matches (lost_id, found_id, similarity_score, match_type_id, match_type, mstatus_id, notes, match_date)
                VALUES (@lost_id, @found_id, @score, 1, ''auto'', 1, @notes, GETDATE())';
          ELSE
            SET @sql = N'
              IF EXISTS (SELECT 1 FROM Matches WHERE lost_id = @lost_id AND found_id = @found_id AND mstatus_id = 1)
                UPDATE Matches SET similarity_score = @score, notes = @notes
                WHERE lost_id = @lost_id AND found_id = @found_id AND mstatus_id = 1
              ELSE
                INSERT INTO Matches (lost_id, found_id, similarity_score, match_type, mstatus_id, notes, match_date)
                VALUES (@lost_id, @found_id, @score, ''auto'', 1, @notes, GETDATE())';
          EXEC sp_executesql @sql, @params, @lost_id, @found_id, @score, @notes;
        `);
      n += 1;
    }
    return n;
  });

  return { candidates: rows.recordset.length, suggestions: count };
}

/*
  Lookup IDs
  Report_Entities: 1=lost_item, 2=found_item, 3=claim, 4=user
  Report_Statuses: 1=pending, 2=reviewed, 3=dismissed
  Match_Statuses:  1=pending, 2=confirmed, 3=rejected, 4=completed
*/

// GET /api/admin/stats
router.get('/stats', async (_req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT
        (SELECT COUNT(*) FROM Users u JOIN Logins l ON l.login_id = u.login_id
           JOIN Roles ro ON ro.role_id = l.role_id WHERE ro.role_name = 'user')          AS totalUsers,
        (SELECT COUNT(*) FROM Lost_Items)                                                 AS lostListings,
        (SELECT COUNT(*) FROM Found_Items)                                                AS foundListings,
        (SELECT COUNT(*) FROM Matches WHERE mstatus_id IN (${MATCH.confirmed}, ${MATCH.completed})) AS totalMatches,
        (SELECT COUNT(*) FROM Matches WHERE mstatus_id = ${MATCH.completed})             AS completedMatches,
        (SELECT COUNT(*) FROM Matches WHERE mstatus_id = ${MATCH.pending})               AS suggestedMatches,
        (SELECT COUNT(*) FROM Lost_Items WHERE status_id = ${LOST.returned})
          + (SELECT COUNT(*) FROM Found_Items WHERE status_id = ${FOUND.returned})       AS returnedItems,
        (SELECT COUNT(*) FROM Reports_Abuse WHERE rstatus_id = 1)                         AS pendingReports,
        (SELECT COUNT(*) FROM Reports_Abuse WHERE rstatus_id IN (2, 3)
           AND CAST(report_date AS DATE) = CAST(GETDATE() AS DATE))                       AS resolvedToday,
        (SELECT COUNT(*) FROM Contact_Messages WHERE is_read = 0)                         AS unreadMessages
    `);
    const s = r.recordset[0];
    let pendingClaims = 0;
    try { pendingClaims = await countPendingClaims(pool); } catch (e) { console.error('pendingClaims:', e.message); }
    res.json({ ...s, totalListings: s.lostListings + s.foundListings, pendingClaims });
  } catch (err) {
    console.error('GET /admin/stats error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// GET /api/admin/users  ?tab=all|suspended  &q=
router.get('/users', async (req, res) => {
  const { tab = 'all' } = req.query;
  const q = String(req.query.q || '').slice(0, 100);
  try {
    const pool = await getPool();
    const where = tab === 'suspended' || tab === 'banned' ? 'AND u.is_active = 0' : '';
    const result = await pool.request()
      .input('q', sql.NVarChar, `%${q}%`)
      .query(`
        SELECT u.user_id, LTRIM(RTRIM(u.first_name + ' ' + u.last_name)) AS name,
               l.email, u.city, u.is_active,
               FORMAT(u.created_at, 'dd/MM/yyyy') AS joined,
               (SELECT COUNT(*) FROM Lost_Items  WHERE user_id = u.user_id)
                 + (SELECT COUNT(*) FROM Found_Items WHERE user_id = u.user_id) AS listings,
               (SELECT COUNT(*) FROM Reports_Abuse WHERE entity_id = 4 AND reported_entity_id = u.user_id) AS reports_against
        FROM Users u
        JOIN Logins l ON l.login_id = u.login_id
        JOIN Roles  r ON r.role_id  = l.role_id
        WHERE r.role_name = 'user' ${where}
          AND (u.first_name + ' ' + u.last_name LIKE @q OR l.email LIKE @q OR ISNULL(u.city, '') LIKE @q)
        ORDER BY u.created_at DESC
      `);
    res.json({ users: result.recordset.map((u) => ({ ...u, status: u.is_active ? 'Active' : 'Suspended' })) });
  } catch (err) {
    console.error('GET /admin/users error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

async function assertNormalUser(pool, userId) {
  const r = await pool.request().input('uid', sql.Int, userId).query(`
    SELECT u.user_id, u.login_id, r.role_name FROM Users u
    JOIN Logins l ON l.login_id = u.login_id JOIN Roles r ON r.role_id = l.role_id
    WHERE u.user_id = @uid`);
  const row = r.recordset[0];
  if (!row) { const e = new Error('User not found.'); e.statusCode = 404; throw e; }
  if (row.role_name !== 'user') { const e = new Error('Admin accounts cannot be changed here.'); e.statusCode = 400; throw e; }
  return row;
}

// PATCH /api/admin/users/:userId/status  body: { action: 'suspend'|'ban'|'activate' }
router.patch('/users/:userId/status', async (req, res) => {
  const { action } = req.body;
  const userId = parseInt(req.params.userId, 10);
  if (!['suspend', 'ban', 'activate'].includes(action))
    return res.status(400).json({ message: 'Unknown action.' });
  try {
    const pool = await getPool();
    await assertNormalUser(pool, userId);
    await pool.request()
      .input('uid', sql.Int, userId)
      .input('active', sql.Bit, action === 'activate' ? 1 : 0)
      .query('UPDATE Users SET is_active = @active WHERE user_id = @uid');
    res.json({ message: action === 'activate' ? 'User reactivated.' : 'User suspended.' });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ message: err.message });
    console.error('PATCH /admin/users/status error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// DELETE /api/admin/users/:userId — removes the user and everything they posted
router.delete('/users/:userId', async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  try {
    const pool = await getPool();
    const target = await assertNormalUser(pool, userId);

    const files = await withTransaction(sql.ISOLATION_LEVEL.READ_COMMITTED, async (txn) => {
      const q = (text) => new sql.Request(txn).input('uid', sql.Int, userId).query(text);
      const paths = [];

      const lost  = await q('SELECT lost_id  AS id FROM Lost_Items  WHERE user_id = @uid');
      const found = await q('SELECT found_id AS id FROM Found_Items WHERE user_id = @uid');
      for (const row of lost.recordset)  paths.push(...await deleteItemCascade(txn, 'lost', row.id));
      for (const row of found.recordset) paths.push(...await deleteItemCascade(txn, 'found', row.id));

      const myClaims = 'SELECT claim_id FROM Claims WHERE claimant_user_id = @uid';
      await q(`IF OBJECT_ID('Claim_Proof_Images','U') IS NOT NULL DELETE FROM Claim_Proof_Images WHERE claim_id IN (${myClaims})`);
      await q(`IF OBJECT_ID('Verification_Questions','U') IS NOT NULL DELETE FROM Verification_Questions WHERE claim_id IN (${myClaims})`);
      await q(`IF OBJECT_ID('Return_Records','U') IS NOT NULL DELETE FROM Return_Records WHERE claim_id IN (${myClaims}) OR returned_to = @uid`);
      await q('DELETE FROM Claims WHERE claimant_user_id = @uid');
      await q('UPDATE Matches SET matched_by = NULL WHERE matched_by = @uid');
      await q('DELETE FROM Notifications WHERE user_id = @uid');
      await q('DELETE FROM Reports_Abuse WHERE reported_by = @uid');
      await q('UPDATE Contact_Messages SET user_id = NULL WHERE user_id = @uid');
      await q('DELETE FROM User_Phone_Numbers WHERE user_id = @uid');
      await q('DELETE FROM Users WHERE user_id = @uid');
      await new sql.Request(txn).input('lid', sql.Int, target.login_id).query('DELETE FROM Logins WHERE login_id = @lid');
      return paths;
    });
    removeFiles(files);
    res.json({ message: 'User deleted.' });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ message: err.message });
    console.error('DELETE /admin/users error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// GET /api/admin/listings ?type=lost|found &q=
router.get('/listings', async (req, res) => {
  const type = req.query.type === 'found' ? 'found' : 'lost';
  const q = String(req.query.q || '').slice(0, 100);
  const t = type === 'lost'
    ? { table: 'Lost_Items', id: 'lost_id', date: 'lost_date', alias: 'li', def: 'active' }
    : { table: 'Found_Items', id: 'found_id', date: 'found_date', alias: 'fi', def: 'unclaimed' };
  try {
    const pool = await getPool();
    const r = await pool.request()
      .input('q', sql.NVarChar, `%${q}%`)
      .query(`
        SELECT ${t.alias}.${t.id} AS id, '${type}' AS type, ${t.alias}.item_name,
               c.category_name AS category,
               LTRIM(RTRIM(u.first_name + ' ' + u.last_name)) AS user_name,
               loc.city, loc.area, loc.postcode,
               FORMAT(${t.alias}.${t.date}, 'dd/MM/yyyy') AS date,
               ISNULL(s.status_name, '${t.def}') AS status
        FROM ${t.table} ${t.alias}
        JOIN Categories c ON c.category_id = ${t.alias}.category_id
        JOIN Users u ON u.user_id = ${t.alias}.user_id
        LEFT JOIN Locations loc ON loc.location_id = ${t.alias}.location_id
        LEFT JOIN Item_Statuses s ON s.status_id = ${t.alias}.status_id
        WHERE ${t.alias}.item_name LIKE @q OR ISNULL(c.category_name,'') LIKE @q OR ISNULL(loc.city,'') LIKE @q
        ORDER BY ${t.alias}.created_at DESC
      `);
    res.json({ listings: r.recordset });
  } catch (err) {
    console.error('GET /admin/listings error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// DELETE /api/admin/listings/:type/:id
router.delete('/listings/:type/:id', async (req, res) => {
  const { type } = req.params;
  const id = parseInt(req.params.id, 10);
  if (!['lost', 'found'].includes(type) || !id) return res.status(400).json({ message: 'Listing not found.' });
  try {
    const pool = await getPool();
    const table = type === 'lost' ? 'Lost_Items' : 'Found_Items';
    const idCol = type === 'lost' ? 'lost_id' : 'found_id';
    const owner = await pool.request().input('id', sql.Int, id)
      .query(`SELECT user_id, item_name FROM ${table} WHERE ${idCol} = @id`);
    if (!owner.recordset[0]) return res.status(404).json({ message: 'Listing not found.' });

    const files = await withTransaction(sql.ISOLATION_LEVEL.READ_COMMITTED, async (txn) => {
      const paths = await deleteItemCascade(txn, type, id);
      await notify(txn, {
        userId: owner.recordset[0].user_id,
        message: `Your listing "${owner.recordset[0].item_name}" was removed by our moderators. Contact us if you think this was a mistake.`,
      });
      return paths;
    });
    removeFiles(files);
    res.json({ message: 'Listing removed.' });
  } catch (err) {
    console.error('DELETE /admin/listings error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// PATCH /api/admin/listings/:type/:id  body: { status }
router.patch('/listings/:type/:id', async (req, res) => {
  const { type } = req.params;
  const id = parseInt(req.params.id, 10);
  const sid = statusIdFor(type, req.body.status);
  if (!['lost', 'found'].includes(type) || !id || !sid) return res.status(400).json({ message: 'Invalid status.' });
  try {
    const pool  = await getPool();
    const table = type === 'lost' ? 'Lost_Items' : 'Found_Items';
    const idCol = type === 'lost' ? 'lost_id'    : 'found_id';
    const r = await pool.request()
      .input('id', sql.Int, id)
      .input('sid', sql.Int, sid)
      .query(`UPDATE ${table} SET status_id = @sid, updated_at = GETDATE() WHERE ${idCol} = @id`);
    if (r.rowsAffected[0] === 0) return res.status(404).json({ message: 'Listing not found.' });
    res.json({ message: 'Status updated.' });
  } catch (err) {
    console.error('PATCH /admin/listings error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// GET /api/admin/reports ?tab=listings|users
router.get('/reports', async (req, res) => {
  const entityFilter = req.query.tab === 'users' ? 'ra.entity_id = 4' : 'ra.entity_id IN (1, 2)';
  try {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT ra.report_id, re.entity_name AS reported_entity, ra.reported_entity_id,
             rr.reason_name AS reason, ra.description,
             rs.status_name AS status, ra.action_taken,
             FORMAT(ra.report_date, 'dd/MM/yyyy') AS date,
             LTRIM(RTRIM(u.first_name + ' ' + u.last_name)) AS reporter_name,
             CASE ra.entity_id
               WHEN 4 THEN (SELECT LTRIM(RTRIM(first_name + ' ' + last_name)) FROM Users WHERE user_id = ra.reported_entity_id)
               WHEN 1 THEN (SELECT item_name FROM Lost_Items WHERE lost_id = ra.reported_entity_id)
               WHEN 2 THEN (SELECT item_name FROM Found_Items WHERE found_id = ra.reported_entity_id)
             END AS target_name
      FROM Reports_Abuse ra
      JOIN Users u ON u.user_id = ra.reported_by
      JOIN Report_Entities re ON re.entity_id = ra.entity_id
      JOIN Report_Reasons rr ON rr.reason_id = ra.reason_id
      JOIN Report_Statuses rs ON rs.rstatus_id = ra.rstatus_id
      WHERE ${entityFilter}
      ORDER BY CASE WHEN ra.rstatus_id = 1 THEN 0 ELSE 1 END, ra.report_date DESC
    `);
    res.json({ reports: r.recordset.map((row) => ({ ...row, target_name: row.target_name || '(removed)' })) });
  } catch (err) {
    console.error('GET /admin/reports error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// PATCH /api/admin/reports/:id  body: { status: 'reviewed'|'dismissed', action_taken }
router.patch('/reports/:id', async (req, res) => {
  const STATUS_MAP = { reviewed: 2, dismissed: 3 };
  const rstatusId = STATUS_MAP[String(req.body.status || '').toLowerCase()];
  if (!rstatusId) return res.status(400).json({ message: 'status must be reviewed or dismissed.' });
  try {
    const pool = await getPool();
    const { admin_id } = await getAdminIds(pool, req.user.login_id);
    await pool.request()
      .input('id',      sql.Int,     parseInt(req.params.id, 10))
      .input('rstatus', sql.Int,     rstatusId)
      .input('action',  sql.VarChar, String(req.body.action_taken || '').slice(0, 255))
      .input('admin',   sql.Int,     admin_id)
      .query('UPDATE Reports_Abuse SET rstatus_id = @rstatus, action_taken = @action, reviewed_by = @admin WHERE report_id = @id');
    res.json({ message: 'Report updated.' });
  } catch (err) {
    console.error('PATCH /admin/reports error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// GET /api/admin/matches ?tab=suggested|accepted|completed|flagged
router.get('/matches', async (req, res) => {
  const statusMap = { suggested: MATCH.pending, accepted: MATCH.confirmed, completed: MATCH.completed, flagged: MATCH.rejected };
  const tab = statusMap[req.query.tab] ? req.query.tab : 'suggested';
  try {
    const pool = await getPool();
    const generated = tab === 'suggested' ? await generateSuggestedMatches(pool) : null;
    const r = await pool.request()
      .input('ms', sql.Int, statusMap[tab])
      .query(`
        SELECT m.match_id, CAST(m.similarity_score AS INT) AS score,
               ms.status_name AS status,
               FORMAT(m.match_date, 'dd/MM/yyyy') AS date,
               CAST(m.notes AS NVARCHAR(MAX)) AS notes, m.match_type,
               li.lost_id, fi.found_id,
               li.item_name AS lost_item_name, fi.item_name AS found_item_name,
               lc.category_name AS lost_category, fc.category_name AS found_category,
               lostLoc.city AS lost_city, foundLoc.city AS found_city,
               lostLoc.area AS lost_area, foundLoc.area AS found_area,
               lostLoc.postcode AS lost_postcode, foundLoc.postcode AS found_postcode,
               FORMAT(li.lost_date, 'dd/MM/yyyy') AS lost_date,
               FORMAT(fi.found_date, 'dd/MM/yyyy') AS found_date,
               li.brand AS lost_brand, fi.brand AS found_brand,
               (SELECT STRING_AGG(color, ', ') FROM Lost_Item_Colors WHERE lost_id = li.lost_id) AS lost_colors,
               (SELECT STRING_AGG(color, ', ') FROM Found_Item_Colors WHERE found_id = fi.found_id) AS found_colors,
               CASE WHEN EXISTS (SELECT 1 FROM Notifications n WHERE n.related_entity = 'handover' AND n.related_id = m.match_id)
                    THEN 1 ELSE 0 END AS handover_confirmed
        FROM Matches m
        JOIN Lost_Items li  ON li.lost_id  = m.lost_id
        JOIN Found_Items fi ON fi.found_id = m.found_id
        LEFT JOIN Match_Statuses ms ON ms.mstatus_id = m.mstatus_id
        JOIN Categories lc ON lc.category_id = li.category_id
        JOIN Categories fc ON fc.category_id = fi.category_id
        LEFT JOIN Locations lostLoc ON lostLoc.location_id = li.location_id
        LEFT JOIN Locations foundLoc ON foundLoc.location_id = fi.location_id
        WHERE m.mstatus_id = @ms
        ORDER BY m.similarity_score DESC, m.match_date DESC
      `);
    res.json({ matches: r.recordset, generated });
  } catch (err) {
    console.error('GET /admin/matches error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

async function matchParties(txn, matchId) {
  const r = await new sql.Request(txn).input('id', sql.Int, matchId).query(`
    SELECT m.match_id, m.mstatus_id, li.lost_id, fi.found_id,
           li.item_name AS lost_item_name, fi.item_name AS found_item_name,
           li.status_id AS lost_status, fi.status_id AS found_status,
           lu.user_id AS lost_user_id, fu.user_id AS found_user_id,
           LTRIM(RTRIM(lu.first_name + ' ' + lu.last_name)) AS lost_user_name,
           LTRIM(RTRIM(fu.first_name + ' ' + fu.last_name)) AS found_user_name,
           ll.email AS lost_user_email, fl.email AS found_user_email
    FROM Matches m
    JOIN Lost_Items li ON li.lost_id = m.lost_id
    JOIN Found_Items fi ON fi.found_id = m.found_id
    JOIN Users lu ON lu.user_id = li.user_id
    JOIN Users fu ON fu.user_id = fi.user_id
    JOIN Logins ll ON ll.login_id = lu.login_id
    JOIN Logins fl ON fl.login_id = fu.login_id
    WHERE m.match_id = @id`);
  return r.recordset[0] || null;
}

// PATCH /api/admin/matches/:id  body: { action: 'accept'|'reject'|'flag'|'complete' }
router.patch('/matches/:id', async (req, res) => {
  const { action } = req.body;
  const matchId = parseInt(req.params.id, 10);
  const target = { accept: MATCH.confirmed, reject: MATCH.rejected, flag: MATCH.rejected, complete: MATCH.completed }[action];
  if (!target || !matchId) return res.status(400).json({ message: 'Unknown action.' });

  try {
    const pool = await getPool();
    await matchSchemaOnce(pool);
    const { user_id: adminUserId } = await getAdminIds(pool, req.user.login_id);

    await withTransaction(sql.ISOLATION_LEVEL.SERIALIZABLE, async (txn) => {
      const info = await matchParties(txn, matchId);
      if (!info) { const e = new Error('Match not found.'); e.statusCode = 404; throw e; }
      if (info.mstatus_id === target) return; // already done — idempotent

      if (action === 'complete' && info.mstatus_id !== MATCH.confirmed) {
        const e = new Error('Only accepted matches can be marked as returned.'); e.statusCode = 409; throw e;
      }
      if (action === 'accept') {
        if (info.mstatus_id !== MATCH.pending) { const e = new Error('Only suggested matches can be accepted.'); e.statusCode = 409; throw e; }
        if (!LOST_OPEN.includes(info.lost_status) || !FOUND_OPEN.includes(info.found_status)) {
          const e = new Error('One of these items is already matched, returned or closed.'); e.statusCode = 409; throw e;
        }
      }

      const note = { accept: 'Accepted by admin', reject: 'Rejected by admin', flag: 'Flagged by admin', complete: 'Item returned — match completed' }[action];
      await new sql.Request(txn)
        .input('id', sql.Int, matchId)
        .input('ms', sql.Int, target)
        .input('notes', sql.NVarChar, note)
        .input('by', sql.Int, adminUserId)
        .query('UPDATE Matches SET mstatus_id = @ms, notes = @notes, matched_by = ISNULL(@by, matched_by) WHERE match_id = @id');

      if (action === 'accept') {
        await new sql.Request(txn).input('id', sql.Int, info.lost_id)
          .query(`UPDATE Lost_Items SET status_id = ${LOST.matched}, updated_at = GETDATE() WHERE lost_id = @id`);
        await new sql.Request(txn).input('id', sql.Int, info.found_id)
          .query(`UPDATE Found_Items SET status_id = ${FOUND.matched}, updated_at = GETDATE() WHERE found_id = @id`);
        // Other suggestions for either item are no longer relevant
        await new sql.Request(txn).input('mid', sql.Int, matchId).input('l', sql.Int, info.lost_id).input('f', sql.Int, info.found_id)
          .query(`UPDATE Matches SET mstatus_id = ${MATCH.rejected}, notes = 'Closed: item matched elsewhere'
                  WHERE match_id <> @mid AND mstatus_id = ${MATCH.pending} AND (lost_id = @l OR found_id = @f)`);

        await notify(txn, {
          userId: info.lost_user_id, type: NTYPE.match, entity: 'match', relatedId: matchId,
          message: `Good news — we matched your lost "${info.lost_item_name}" with a found item. The finder is ${info.found_user_name} (${info.found_user_email}). Arrange to meet somewhere public and busy, then press "Handover complete" in My Matches.`,
        });
        await notify(txn, {
          userId: info.found_user_id, type: NTYPE.match, entity: 'match', relatedId: matchId,
          message: `We matched the "${info.found_item_name}" you found with its owner, ${info.lost_user_name} (${info.lost_user_email}). Please arrange a safe handover in a public place, then press "Handover complete" in My Matches.`,
        });
      }

      if (action === 'complete') {
        await new sql.Request(txn).input('id', sql.Int, info.lost_id)
          .query(`UPDATE Lost_Items SET status_id = ${LOST.returned}, updated_at = GETDATE() WHERE lost_id = @id`);
        await new sql.Request(txn).input('id', sql.Int, info.found_id)
          .query(`UPDATE Found_Items SET status_id = ${FOUND.returned}, updated_at = GETDATE() WHERE found_id = @id`);
        for (const [uid, name] of [[info.lost_user_id, info.lost_item_name], [info.found_user_id, info.found_item_name]]) {
          await notify(txn, {
            userId: uid, type: NTYPE.handover, entity: 'match', relatedId: matchId,
            message: `"${name}" is now marked as returned. Thank you for using FindIt London!`,
          });
        }
      }
    });

    const done = { accept: 'Match accepted — both people have been notified.', reject: 'Match rejected.', flag: 'Match flagged.', complete: 'Marked as returned.' };
    res.json({ message: done[action] });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ message: err.message });
    console.error('PATCH /admin/matches error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// Admin notifications (the signed-in admin's own)
router.get('/notifications', async (req, res) => {
  try {
    const pool = await getPool();
    const { user_id } = await getAdminIds(pool, req.user.login_id);
    if (!user_id) return res.json({ notifications: [] });
    const r = await pool.request()
      .input('uid', sql.Int, user_id)
      .query(`
        SELECT TOP 50 n.notification_id, n.message, nt.type_name AS type,
               n.is_read, n.created_at, n.related_entity, n.related_id
        FROM Notifications n
        JOIN Notif_Types nt ON nt.ntype_id = n.ntype_id
        WHERE n.user_id = @uid
        ORDER BY n.created_at DESC
      `);
    res.json({ notifications: r.recordset });
  } catch (err) {
    console.error('GET /admin/notifications error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

router.post('/notifications/read', async (req, res) => {
  try {
    const pool = await getPool();
    const { user_id } = await getAdminIds(pool, req.user.login_id);
    await pool.request().input('uid', sql.Int, user_id)
      .query('UPDATE Notifications SET is_read = 1 WHERE user_id = @uid AND is_read = 0');
    res.json({ message: 'All marked as read.' });
  } catch (err) {
    console.error('POST /admin/notifications/read error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

router.patch('/notifications/:id/read', async (req, res) => {
  try {
    const pool = await getPool();
    const { user_id } = await getAdminIds(pool, req.user.login_id);
    await pool.request()
      .input('id', sql.Int, parseInt(req.params.id, 10))
      .input('uid', sql.Int, user_id)
      .query('UPDATE Notifications SET is_read = 1 WHERE notification_id = @id AND user_id = @uid');
    res.json({ message: 'Marked as read.' });
  } catch (err) {
    console.error('PATCH /admin/notifications error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

router.delete('/notifications/:id', async (req, res) => {
  try {
    const pool = await getPool();
    const { user_id } = await getAdminIds(pool, req.user.login_id);
    await pool.request()
      .input('id', sql.Int, parseInt(req.params.id, 10))
      .input('uid', sql.Int, user_id)
      .query('DELETE FROM Notifications WHERE notification_id = @id AND user_id = @uid');
    res.json({ message: 'Notification dismissed.' });
  } catch (err) {
    console.error('DELETE /admin/notifications error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// Claims
// GET /api/admin/claims ?tab=pending|approved|rejected
router.get('/claims', async (req, res) => {
  try {
    const pool = await getPool();
    const claims = await listClaims(pool, sql, req.query.tab || 'pending');
    res.json({
      claims: claims.map((c) => ({
        ...c,
        date: c.claim_date ? new Date(c.claim_date).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' }) : c.date,
      })),
    });
  } catch (err) {
    console.error('GET /admin/claims error:', err);
    res.status(500).json({ message: err.message || 'Server error.', claims: [] });
  }
});

// PATCH /api/admin/claims/:id  body: { action: 'approve'|'reject', rejection_reason }
router.patch('/claims/:id', async (req, res) => {
  const { action } = req.body;
  const claimId = parseInt(req.params.id, 10);
  const reason = String(req.body.rejection_reason || '').trim().slice(0, 1000);
  if (!['approve', 'reject'].includes(action) || !claimId)
    return res.status(400).json({ message: 'action must be approve or reject.' });
  if (action === 'reject' && !reason)
    return res.status(400).json({ message: 'Please give a reason for rejecting the claim.' });

  try {
    const pool = await getPool();
    const { admin_id } = await getAdminIds(pool, req.user.login_id);

    await withTransaction(sql.ISOLATION_LEVEL.SERIALIZABLE, async (txn) => {
      const cur = await new sql.Request(txn).input('id', sql.Int, claimId).query(`
        SELECT c.claim_id, c.cstatus_id, c.claimant_user_id, c.lost_id, c.found_id,
               ISNULL(fi.item_name, li.item_name) AS item_name,
               ISNULL(fi.user_id, li.user_id) AS owner_user_id,
               ISNULL(fi.status_id, li.status_id) AS item_status,
               LTRIM(RTRIM(cu.first_name + ' ' + cu.last_name)) AS claimant_name, cl.email AS claimant_email,
               LTRIM(RTRIM(ou.first_name + ' ' + ou.last_name)) AS owner_name,   ol.email AS owner_email
        FROM Claims c
        LEFT JOIN Found_Items fi ON fi.found_id = c.found_id
        LEFT JOIN Lost_Items  li ON li.lost_id  = c.lost_id
        JOIN Users cu ON cu.user_id = c.claimant_user_id
        JOIN Logins cl ON cl.login_id = cu.login_id
        LEFT JOIN Users ou ON ou.user_id = ISNULL(fi.user_id, li.user_id)
        LEFT JOIN Logins ol ON ol.login_id = ou.login_id
        WHERE c.claim_id = @id`);
      const c = cur.recordset[0];
      if (!c) { const e = new Error('Claim not found.'); e.statusCode = 404; throw e; }
      if (c.cstatus_id !== 1) { const e = new Error('This claim has already been processed.'); e.statusCode = 409; throw e; }

      await updateClaimStatus(pool, sql, { claimId, action, rejectionReason: reason, adminId: admin_id }, txn);

      if (action === 'reject') {
        await notify(txn, {
          userId: c.claimant_user_id, entity: 'claim', relatedId: claimId,
          message: `Your claim for "${c.item_name}" was not approved. Reason: ${reason}`,
        });
        return;
      }

      // Approved: mark the item as matched and put both people in touch
      const isFoundItem = !!c.found_id;
      if (isFoundItem) {
        await new sql.Request(txn).input('id', sql.Int, c.found_id)
          .query(`UPDATE Found_Items SET status_id = ${FOUND.matched}, updated_at = GETDATE() WHERE found_id = @id`);
      } else if (c.lost_id) {
        await new sql.Request(txn).input('id', sql.Int, c.lost_id)
          .query(`UPDATE Lost_Items SET status_id = ${LOST.matched}, updated_at = GETDATE() WHERE lost_id = @id`);
      }

      await notify(txn, {
        userId: c.claimant_user_id, type: NTYPE.match, entity: 'claim', relatedId: claimId,
        message: isFoundItem
          ? `Your claim for "${c.item_name}" was approved. The finder is ${c.owner_name} (${c.owner_email}) — please arrange to collect it somewhere public and busy.`
          : `Your claim was approved: you have ${c.owner_name}'s lost "${c.item_name}". Please contact them at ${c.owner_email} to arrange a safe handover in a public place.`,
      });
      await notify(txn, {
        userId: c.owner_user_id, type: NTYPE.match, entity: 'claim', relatedId: claimId,
        message: isFoundItem
          ? `We verified the owner of the "${c.item_name}" you found: ${c.claimant_name} (${c.claimant_email}). Please arrange a safe handover in a public place, then mark the item as Returned in your dashboard.`
          : `Good news — ${c.claimant_name} (${c.claimant_email}) has your lost "${c.item_name}". Please arrange a safe handover in a public place, then mark it as Returned in your dashboard.`,
      });

      // Any other pending claims for the same item are closed
      const col = isFoundItem ? 'found_id' : 'lost_id';
      const others = await new sql.Request(txn)
        .input('cid', sql.Int, claimId).input('iid', sql.Int, isFoundItem ? c.found_id : c.lost_id)
        .query(`SELECT claim_id, claimant_user_id FROM Claims WHERE ${col} = @iid AND claim_id <> @cid AND cstatus_id = 1`);
      for (const o of others.recordset) {
        await updateClaimStatus(pool, sql, { claimId: o.claim_id, action: 'reject', rejectionReason: 'Another claim for this item was approved.', adminId: admin_id }, txn);
        await notify(txn, {
          userId: o.claimant_user_id, entity: 'claim', relatedId: o.claim_id,
          message: `Your claim for "${c.item_name}" was closed because another claim was verified.`,
        });
      }
    });

    res.json({ message: action === 'approve' ? 'Claim approved — both people have been notified.' : 'Claim rejected.' });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ message: err.message });
    console.error('PATCH /admin/claims error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// Contact messages
router.get('/messages', async (_req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT message_id, sender_name, sender_email, subject, message, is_read,
             FORMAT(created_at, 'dd/MM/yyyy HH:mm') AS date, created_at
      FROM Contact_Messages
      ORDER BY created_at DESC
    `);
    res.json({ messages: r.recordset });
  } catch (err) {
    console.error('GET /admin/messages error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

router.patch('/messages/:id/read', async (req, res) => {
  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, parseInt(req.params.id, 10))
      .query('UPDATE Contact_Messages SET is_read = 1 WHERE message_id = @id');
    res.json({ message: 'Marked as read.' });
  } catch (err) {
    console.error('PATCH /admin/messages/read error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

router.delete('/messages/:id', async (req, res) => {
  try {
    const pool = await getPool();
    await pool.request()
      .input('id', sql.Int, parseInt(req.params.id, 10))
      .query('DELETE FROM Contact_Messages WHERE message_id = @id');
    res.json({ message: 'Message deleted.' });
  } catch (err) {
    console.error('DELETE /admin/messages error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

module.exports = router;
module.exports.generateSuggestedMatches = generateSuggestedMatches;
