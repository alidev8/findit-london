// lib/notify.js — notification helpers
const sql = require('mssql');

// Notif_Types seed: 1 = general, 2 = match, 3 = handover
const NTYPE = { general: 1, match: 2, handover: 3 };

function request(poolOrTxn) {
  return poolOrTxn instanceof sql.Transaction ? new sql.Request(poolOrTxn) : poolOrTxn.request();
}

async function notify(poolOrTxn, { userId, message, type = NTYPE.general, entity = null, relatedId = null }) {
  if (!userId) return;
  await request(poolOrTxn)
    .input('uid',    sql.Int,      userId)
    .input('msg',    sql.NVarChar, String(message).slice(0, 4000))
    .input('ntype',  sql.Int,      type)
    .input('entity', sql.VarChar,  entity)
    .input('rel_id', sql.Int,      relatedId)
    .query(`INSERT INTO Notifications (user_id, message, ntype_id, is_read, created_at, related_entity, related_id)
            VALUES (@uid, @msg, @ntype, 0, GETDATE(), @entity, @rel_id)`);
}

// Users.user_id of every active admin (admins also have a Users row for notifications)
async function adminUserIds(poolOrTxn) {
  const r = await request(poolOrTxn).query(`
    SELECT DISTINCT u.user_id
    FROM Users u
    JOIN Logins l ON l.login_id = u.login_id
    JOIN Roles  r ON r.role_id  = l.role_id
    LEFT JOIN Admins a ON a.login_id = l.login_id
    WHERE r.role_name = 'admin' AND ISNULL(a.is_active, 1) = 1
  `);
  return r.recordset.map((row) => row.user_id);
}

async function notifyAdmins(poolOrTxn, payload) {
  const ids = await adminUserIds(poolOrTxn);
  for (const id of ids) {
    await notify(poolOrTxn, { ...payload, userId: id });
  }
}

module.exports = { NTYPE, notify, notifyAdmins, adminUserIds };
