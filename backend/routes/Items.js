// Items API: browse, report, detail, claims, sightings and reports
const express = require('express');
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const { getPool, sql, withTransaction } = require('../db');
const { hasPendingClaim, insertClaim } = require('../lib/claimsDb');
const { optionalAuth, requireUser } = require('../lib/auth');
const { notify, notifyAdmins, NTYPE } = require('../lib/notify');
const {
  LOST, FOUND, MATCH, LOST_HIDDEN, FOUND_HIDDEN, statusIdFor, list,
} = require('../lib/statuses');
const {
  isUkPostcode, normalisePostcode, normaliseReward, isPastOrToday, clampInt,
} = require('../lib/validate');
const router  = express.Router();

// Uploads
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename:    (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + (ALLOWED_EXT.has(ext) ? ext : '.jpg'));
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Only image files allowed'));
  },
});

function removeUploaded(files = []) {
  for (const f of files) {
    try { fs.unlinkSync(f.path); } catch (_) { /* ignore */ }
  }
}

// Helpers
function str(v, max) {
  const s = String(v ?? '').trim();
  return s ? s.slice(0, max) : null;
}

async function getCategoryId(txn, categoryName) {
  const r = await new sql.Request(txn)
    .input('name', sql.VarChar, categoryName)
    .query('SELECT category_id FROM Categories WHERE category_name = @name');
  return r.recordset[0]?.category_id ?? null;
}

async function createLocation(txn, area, city, postcode) {
  if (!area && !city && !postcode) return null;
  const r = await new sql.Request(txn)
    .input('area',     sql.VarChar, area)
    .input('city',     sql.VarChar, city)
    .input('postcode', sql.VarChar, postcode)
    .query('INSERT INTO Locations (area, city, postcode) OUTPUT INSERTED.location_id VALUES (@area, @city, @postcode)');
  return r.recordset[0].location_id;
}

// Validates the shared lost/found form fields. Returns { error } or { data }.
function readItemForm(body, type) {
  const dateKey = type === 'lost' ? 'lost_date' : 'found_date';
  const timeKey = type === 'lost' ? 'lost_time' : 'found_time';

  const data = {
    item_name:     str(body.item_name, 200),
    category:      str(body.category, 100),
    brand:         str(body.brand, 100),
    size:          str(body.size, 50),
    serial_number: str(body.serial_number, 100),
    date:          str(body[dateKey], 10),
    time:          str(body[timeKey], 8),
    location:      str(body.location, 200),
    city:          str(body.city, 100),
    postcode:      body.postcode ? normalisePostcode(body.postcode) : null,
    description:   str(body.description, 2000),
    reward:        type === 'lost' ? normaliseReward(body.reward_offered) : null,
    storage:       type === 'found' ? str(body.current_storage_location, 300) : null,
    colors:        [],
  };

  try {
    const parsed = JSON.parse(body.colors || '[]');
    if (Array.isArray(parsed)) {
      data.colors = [...new Set(parsed.map((c) => String(c).trim()).filter(Boolean))]
        .slice(0, 10).map((c) => c.slice(0, 30));
    }
  } catch { data.colors = []; }

  if (!data.item_name) return { error: 'Please say what the item is.' };
  if (!data.category)  return { error: 'Please choose a category.' };
  if (!data.date)      return { error: `Please enter the date you ${type === 'lost' ? 'lost' : 'found'} it.` };
  if (!isPastOrToday(data.date)) return { error: 'The date cannot be in the future.' };
  if (data.time && !/^\d{2}:\d{2}(:\d{2})?$/.test(data.time)) return { error: 'Please enter a valid time.' };
  if (!data.location)  return { error: 'Please say where it happened (street, station or venue).' };
  if (!data.city)      return { error: 'Please choose a London borough or UK city.' };
  if (data.postcode && !isUkPostcode(data.postcode)) return { error: 'Please enter a valid UK postcode, e.g. SW1A 1AA.' };
  return { data };
}

async function createItem(req, res, type) {
  const files = req.files || [];
  const { error, data } = readItemForm(req.body, type);
  if (error) { removeUploaded(files); return res.status(400).json({ message: error }); }

  try {
    const id = await withTransaction(sql.ISOLATION_LEVEL.READ_COMMITTED, async (txn) => {
      const categoryId = await getCategoryId(txn, data.category);
      if (!categoryId) {
        const err = new Error('Please choose a category from the list.');
        err.statusCode = 400;
        throw err;
      }
      const locationId = await createLocation(txn, data.location, data.city, data.postcode);

      const r = new sql.Request(txn)
        .input('user_id',       sql.Int,               req.userId)
        .input('category_id',   sql.Int,               categoryId)
        .input('location_id',   sql.Int,               locationId)
        .input('item_name',     sql.VarChar,           data.item_name)
        .input('brand',         sql.VarChar,           data.brand)
        .input('size',          sql.VarChar,           data.size)
        .input('serial_number', sql.VarChar,           data.serial_number)
        .input('item_date',     sql.Date,              data.date)
        .input('item_time',     sql.VarChar,           data.time)
        .input('description',   sql.NVarChar(sql.MAX), data.description);

      let newId;
      if (type === 'lost') {
        const result = await r
          .input('reward',    sql.VarChar, data.reward)
          .input('status_id', sql.Int,     LOST.active)
          .query(`INSERT INTO Lost_Items
                    (user_id, category_id, location_id, item_name, brand, size, serial_number,
                     lost_date, lost_time, description, reward_offered, status_id)
                  OUTPUT INSERTED.lost_id
                  VALUES (@user_id, @category_id, @location_id, @item_name, @brand, @size, @serial_number,
                          @item_date, @item_time, @description, @reward, @status_id)`);
        newId = result.recordset[0].lost_id;
      } else {
        const result = await r
          .input('storage',   sql.VarChar, data.storage)
          .input('status_id', sql.Int,     FOUND.unclaimed)
          .query(`INSERT INTO Found_Items
                    (user_id, category_id, location_id, item_name, brand, size, serial_number,
                     found_date, found_time, current_storage_location, description, status_id)
                  OUTPUT INSERTED.found_id
                  VALUES (@user_id, @category_id, @location_id, @item_name, @brand, @size, @serial_number,
                          @item_date, @item_time, @storage, @description, @status_id)`);
        newId = result.recordset[0].found_id;
      }

      const colorTable = type === 'lost' ? 'Lost_Item_Colors' : 'Found_Item_Colors';
      const colorFk    = type === 'lost' ? 'lost_id' : 'found_id';
      for (const color of data.colors) {
        await new sql.Request(txn)
          .input('id',    sql.Int,     newId)
          .input('color', sql.VarChar, color)
          .query(`INSERT INTO ${colorTable} (${colorFk}, color) VALUES (@id, @color)`);
      }

      for (let i = 0; i < files.length; i++) {
        await new sql.Request(txn)
          .input('item_type_id', sql.Int,     type === 'lost' ? 1 : 2)
          .input('item_id',      sql.Int,     newId)
          .input('image_url',    sql.VarChar, '/uploads/' + files[i].filename)
          .input('is_primary',   sql.Bit,     i === 0 ? 1 : 0)
          .query('INSERT INTO Item_Images (item_type_id, item_id, image_url, is_primary) VALUES (@item_type_id, @item_id, @image_url, @is_primary)');
      }
      return newId;
    });

    // Look for matches in the background so admins see fresh suggestions straight away
    setImmediate(() => {
      getPool()
        .then((pool) => require('./admin').generateSuggestedMatches(pool))
        .catch((e) => console.warn('Background matching skipped:', e.message));
    });

    const key = type === 'lost' ? 'lost_id' : 'found_id';
    res.status(201).json({
      message: type === 'lost' ? 'Lost item report submitted.' : 'Found item report submitted.',
      [key]: id,
      id,
    });
  } catch (err) {
    removeUploaded(files);
    if (err.statusCode) return res.status(err.statusCode).json({ message: err.message });
    console.error(`POST /items/${type} error:`, err);
    res.status(500).json({ message: 'Server error saving your report.' });
  }
}

// POST /api/items/lost, /api/items/found
router.post('/lost',  requireUser, upload.array('images', 10), (req, res) => createItem(req, res, 'lost'));
router.post('/found', requireUser, upload.array('images', 10), (req, res) => createItem(req, res, 'found'));

// GET /api/items — public browse with filters + pagination
router.get('/', async (req, res) => {
  const type     = ['lost', 'found'].includes(req.query.type) ? req.query.type : 'all';
  const category = String(req.query.category || '').slice(0, 100);
  const city     = String(req.query.city || '').slice(0, 100);
  const q        = String(req.query.q || '').trim().slice(0, 100);
  const page     = clampInt(req.query.page, 1, 1, 10000);
  const limit    = clampInt(req.query.limit, 24, 1, 50);
  const offset   = (page - 1) * limit;

  const shared = (alias) => `
        AND (@category = '' OR c.category_name = @category)
        AND (@city = '' OR loc.city = @city OR loc.area LIKE '%' + @city + '%')
        AND (@q = '' OR ${alias}.item_name LIKE '%' + @q + '%'
                     OR ${alias}.description LIKE '%' + @q + '%'
                     OR ${alias}.brand LIKE '%' + @q + '%'
                     OR loc.area LIKE '%' + @q + '%'
                     OR loc.postcode LIKE @q + '%')`;

  const lostQ = `
      SELECT li.lost_id AS id, 'lost' AS type, li.item_name, li.brand,
             CAST(li.description AS NVARCHAR(400)) AS description,
             li.lost_date AS date, li.reward_offered,
             ISNULL(s.status_name, 'active') AS status, li.created_at,
             c.category_name AS category, loc.city, loc.area, loc.postcode,
             (SELECT TOP 1 image_url FROM Item_Images ii
              WHERE ii.item_type_id = 1 AND ii.item_id = li.lost_id AND ii.is_primary = 1) AS primary_image,
             (SELECT STRING_AGG(color, ', ') FROM Lost_Item_Colors WHERE lost_id = li.lost_id) AS colors,
             LTRIM(RTRIM(u.first_name + ' ' + LEFT(u.last_name, 1))) AS reporter_name
      FROM Lost_Items li
      JOIN Categories c       ON c.category_id  = li.category_id
      LEFT JOIN Locations loc ON loc.location_id = li.location_id
      JOIN Users u            ON u.user_id       = li.user_id
      LEFT JOIN Item_Statuses s ON s.status_id   = li.status_id
      WHERE li.status_id NOT IN (${list(LOST_HIDDEN)}) ${shared('li')}`;

  const foundQ = `
      SELECT fi.found_id AS id, 'found' AS type, fi.item_name, fi.brand,
             CAST(fi.description AS NVARCHAR(400)) AS description,
             fi.found_date AS date, NULL AS reward_offered,
             ISNULL(s.status_name, 'unclaimed') AS status, fi.created_at,
             c.category_name AS category, loc.city, loc.area, loc.postcode,
             (SELECT TOP 1 image_url FROM Item_Images ii
              WHERE ii.item_type_id = 2 AND ii.item_id = fi.found_id AND ii.is_primary = 1) AS primary_image,
             (SELECT STRING_AGG(color, ', ') FROM Found_Item_Colors WHERE found_id = fi.found_id) AS colors,
             LTRIM(RTRIM(u.first_name + ' ' + LEFT(u.last_name, 1))) AS reporter_name
      FROM Found_Items fi
      JOIN Categories c       ON c.category_id  = fi.category_id
      LEFT JOIN Locations loc ON loc.location_id = fi.location_id
      JOIN Users u            ON u.user_id       = fi.user_id
      LEFT JOIN Item_Statuses s ON s.status_id   = fi.status_id
      WHERE fi.status_id NOT IN (${list(FOUND_HIDDEN)}) ${shared('fi')}`;

  const fullQuery = type === 'lost' ? lostQ : type === 'found' ? foundQ : `${lostQ} UNION ALL ${foundQ}`;

  try {
    const pool = await getPool();
    const bind = (r) => r
      .input('category', sql.VarChar,  category)
      .input('city',     sql.VarChar,  city)
      .input('q',        sql.NVarChar, q);

    const result = await bind(pool.request())
      .input('offset', sql.Int, offset)
      .input('limit',  sql.Int, limit)
      .query(`SELECT * FROM (${fullQuery}) AS combined
              ORDER BY created_at DESC
              OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`);
    const countResult = await bind(pool.request())
      .query(`SELECT COUNT(*) AS total FROM (${fullQuery}) AS combined`);

    res.json({ items: result.recordset, total: countResult.recordset[0].total, page, limit });
  } catch (err) {
    console.error('GET /items error:', err);
    res.status(500).json({ message: 'Server error fetching items.' });
  }
});

// GET /api/items/stats — real numbers for the homepage
router.get('/stats', async (_req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT
        (SELECT COUNT(*) FROM Lost_Items) + (SELECT COUNT(*) FROM Found_Items) AS reports,
        (SELECT COUNT(*) FROM Matches WHERE mstatus_id IN (${MATCH.confirmed}, ${MATCH.completed})) AS matches,
        (SELECT COUNT(*) FROM Lost_Items WHERE status_id = ${LOST.returned})
          + (SELECT COUNT(*) FROM Found_Items fi WHERE fi.status_id = ${FOUND.returned}
               AND NOT EXISTS (SELECT 1 FROM Matches m WHERE m.found_id = fi.found_id AND m.mstatus_id = ${MATCH.completed})) AS reunited,
        (SELECT COUNT(DISTINCT loc.city) FROM Locations loc
           WHERE loc.city IS NOT NULL AND (
             EXISTS (SELECT 1 FROM Lost_Items li WHERE li.location_id = loc.location_id) OR
             EXISTS (SELECT 1 FROM Found_Items fi WHERE fi.location_id = loc.location_id))) AS areas
    `);
    res.json(r.recordset[0]);
  } catch (err) {
    console.error('GET /items/stats error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// GET /api/items/categories
router.get('/categories', async (_req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query('SELECT category_id, category_name FROM Categories ORDER BY category_name');
    res.json(r.recordset);
  } catch (err) {
    console.error('GET /items/categories error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// GET /api/items/mine — my items + monthly activity
router.get('/mine', requireUser, async (req, res) => {
  try {
    const pool = await getPool();
    const itemsQ = `
      SELECT li.lost_id AS id, 'lost' AS type, li.item_name AS title, li.brand,
             li.lost_date AS date, li.reward_offered, li.created_at,
             c.category_name AS category, loc.city, loc.area, loc.postcode,
             ISNULL(s.status_name, 'active') AS status,
             (SELECT TOP 1 image_url FROM Item_Images ii
              WHERE ii.item_type_id = 1 AND ii.item_id = li.lost_id AND ii.is_primary = 1) AS primary_image
      FROM Lost_Items li
      JOIN Categories c         ON c.category_id  = li.category_id
      LEFT JOIN Locations loc   ON loc.location_id = li.location_id
      LEFT JOIN Item_Statuses s ON s.status_id = li.status_id
      WHERE li.user_id = @uid
      UNION ALL
      SELECT fi.found_id, 'found', fi.item_name, fi.brand,
             fi.found_date, NULL, fi.created_at,
             c.category_name, loc.city, loc.area, loc.postcode,
             ISNULL(s.status_name, 'unclaimed'),
             (SELECT TOP 1 image_url FROM Item_Images ii
              WHERE ii.item_type_id = 2 AND ii.item_id = fi.found_id AND ii.is_primary = 1)
      FROM Found_Items fi
      JOIN Categories c         ON c.category_id  = fi.category_id
      LEFT JOIN Locations loc   ON loc.location_id = fi.location_id
      LEFT JOIN Item_Statuses s ON s.status_id = fi.status_id
      WHERE fi.user_id = @uid2`;

    const rows = await pool.request()
      .input('uid', sql.Int, req.userId)
      .input('uid2', sql.Int, req.userId)
      .query(`SELECT * FROM (${itemsQ}) AS mine ORDER BY created_at DESC`);

    const actRows = await pool.request()
      .input('uid', sql.Int, req.userId)
      .input('uid2', sql.Int, req.userId)
      .query(`
        SELECT MONTH(created_at) AS m, COUNT(*) AS cnt FROM (
          SELECT created_at FROM Lost_Items  WHERE user_id = @uid  AND YEAR(created_at) = YEAR(GETDATE())
          UNION ALL
          SELECT created_at FROM Found_Items WHERE user_id = @uid2 AND YEAR(created_at) = YEAR(GETDATE())
        ) AS combined
        GROUP BY MONTH(created_at)`);

    const monthly = Array(12).fill(0);
    actRows.recordset.forEach((r) => { monthly[r.m - 1] = r.cnt; });
    res.json({ items: rows.recordset, monthly });
  } catch (err) {
    console.error('GET /items/mine error:', err);
    res.status(500).json({ message: 'Server error fetching your items.' });
  }
});

// GET /api/items/detail/:type/:id
router.get('/detail/:type/:id', optionalAuth, async (req, res) => {
  const { type } = req.params;
  const id = parseInt(req.params.id, 10);
  if (!['lost', 'found'].includes(type) || !id)
    return res.status(400).json({ message: 'Item not found.' });

  const table   = type === 'lost' ? 'Lost_Items' : 'Found_Items';
  const idCol   = type === 'lost' ? 'lost_id'    : 'found_id';
  const dateCol = type === 'lost' ? 'lost_date'  : 'found_date';
  const timeCol = type === 'lost' ? 'lost_time'  : 'found_time';
  const extra   = type === 'lost' ? 'i.reward_offered,' : 'i.current_storage_location,';

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`
        SELECT i.${idCol} AS id, '${type}' AS type, i.item_name, i.brand, i.size,
               i.serial_number, i.description,
               i.${dateCol} AS date, CONVERT(VARCHAR(5), i.${timeCol}, 108) AS time,
               ${extra}
               i.status_id, i.created_at,
               ISNULL(s.status_name, '${type === 'lost' ? 'active' : 'unclaimed'}') AS status,
               c.category_name AS category,
               loc.city, loc.area, loc.postcode,
               LTRIM(RTRIM(u.first_name + ' ' + LEFT(u.last_name, 1))) AS reporter_name,
               u.user_id AS reporter_id
        FROM ${table} i
        JOIN Categories c       ON c.category_id  = i.category_id
        LEFT JOIN Locations loc ON loc.location_id = i.location_id
        JOIN Users u            ON u.user_id      = i.user_id
        LEFT JOIN Item_Statuses s ON s.status_id  = i.status_id
        WHERE i.${idCol} = @id
      `);
    if (result.recordset.length === 0)
      return res.status(404).json({ message: 'This item could not be found. It may have been removed.' });

    const item = result.recordset[0];
    const images = await pool.request()
      .input('item_id', sql.Int, id)
      .input('item_type_id', sql.Int, type === 'lost' ? 1 : 2)
      .query('SELECT image_url, is_primary FROM Item_Images WHERE item_id = @item_id AND item_type_id = @item_type_id ORDER BY is_primary DESC, image_id');
    const colors = await pool.request()
      .input('fk_id', sql.Int, id)
      .query(`SELECT color FROM ${type === 'lost' ? 'Lost_Item_Colors' : 'Found_Item_Colors'} WHERE ${idCol} = @fk_id`);

    item.images = images.recordset;
    item.colors = colors.recordset.map((c) => c.color);
    res.json({ item });
  } catch (err) {
    console.error('GET /items/detail error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

async function loadItemForAction(pool, type, id) {
  const tbl   = type === 'lost' ? 'Lost_Items' : 'Found_Items';
  const idCol = type === 'lost' ? 'lost_id'    : 'found_id';
  const r = await pool.request().input('iid', sql.Int, id)
    .query(`SELECT item_name, user_id, status_id FROM ${tbl} WHERE ${idCol} = @iid`);
  return r.recordset[0] || null;
}

function isClosedStatus(type, statusId) {
  return type === 'lost' ? LOST_HIDDEN.includes(statusId) : FOUND_HIDDEN.includes(statusId);
}

// POST /api/items/detail/:type/:id/claim — "This is mine" / "I have this"
router.post('/detail/:type/:id/claim', requireUser, async (req, res) => {
  const { type } = req.params;
  const itemId = parseInt(req.params.id, 10);
  const proof  = String(req.body.message || '').trim().slice(0, 2000);
  if (!['lost', 'found'].includes(type) || !itemId) return res.status(400).json({ message: 'Item not found.' });
  if (proof.length < 10) return res.status(400).json({ message: 'Please add a few details (at least 10 characters) so we can verify your claim.' });

  try {
    const pool = await getPool();
    const item = await loadItemForAction(pool, type, itemId);
    if (!item) return res.status(404).json({ message: 'Item not found.' });
    if (item.user_id === req.userId) return res.status(400).json({ message: 'You cannot claim your own item.' });
    if (isClosedStatus(type, item.status_id)) return res.status(400).json({ message: 'This item has already been returned or closed.' });

    const un = await pool.request().input('uid', sql.Int, req.userId)
      .query("SELECT LTRIM(RTRIM(first_name + ' ' + last_name)) AS n FROM Users WHERE user_id = @uid");
    const userName = un.recordset[0]?.n || 'A user';

    // SERIALIZABLE: the pending-claim check takes a range lock so two clicks can't both insert
    const claimId = await withTransaction(sql.ISOLATION_LEVEL.SERIALIZABLE, async (txn) => {
      if (await hasPendingClaim(pool, sql, { type, itemId, userId: req.userId }, txn)) {
        const err = new Error('You already have a pending claim for this item.');
        err.statusCode = 400;
        throw err;
      }
      const { claim_id } = await insertClaim(pool, sql, { type, itemId, userId: req.userId, proof }, txn);

      await notifyAdmins(txn, {
        message: `New claim #${claim_id}: ${userName} says "${item.item_name}" ${type === 'found' ? 'is theirs' : 'is with them'}. Proof: "${proof}"`,
        type: NTYPE.general,
        entity: 'claim',
        relatedId: claim_id,
      });
      await notify(txn, {
        userId: item.user_id,
        message: type === 'found'
          ? `Someone says the item you found ("${item.item_name}") belongs to them. Our team will check their proof and let you know.`
          : `Someone says they have your lost item "${item.item_name}". Our team will check the details and let you know.`,
        type: NTYPE.general,
        entity: type === 'lost' ? 'lost_item' : 'found_item',
        relatedId: itemId,
      });
      return claim_id;
    });

    res.json({ message: 'Thanks — your claim has been sent to our team. You will get a notification once it has been reviewed.', claim_id: claimId });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ message: err.message });
    console.error('POST /items/detail/claim error:', err);
    res.status(500).json({ message: 'Could not save your claim. Please try again.' });
  }
});

// POST /api/items/detail/:type/:id/sighting — "I saw this"
router.post('/detail/:type/:id/sighting', requireUser, async (req, res) => {
  const { type } = req.params;
  const itemId  = parseInt(req.params.id, 10);
  const message = String(req.body.message || '').trim().slice(0, 1000);
  const where   = String(req.body.sighting_location || '').trim().slice(0, 200);
  if (!['lost', 'found'].includes(type) || !itemId) return res.status(400).json({ message: 'Item not found.' });
  if (!message) return res.status(400).json({ message: 'Please add some details about the sighting.' });

  try {
    const pool = await getPool();
    const item = await loadItemForAction(pool, type, itemId);
    if (!item) return res.status(404).json({ message: 'Item not found.' });
    if (item.user_id === req.userId) return res.status(400).json({ message: 'You cannot report a sighting on your own item.' });

    const un = await pool.request().input('uid', sql.Int, req.userId)
      .query("SELECT LTRIM(RTRIM(first_name + ' ' + last_name)) AS n FROM Users WHERE user_id = @uid");
    const userName = un.recordset[0]?.n || 'A user';
    const at = where ? ` at ${where}` : '';

    await withTransaction(sql.ISOLATION_LEVEL.READ_COMMITTED, async (txn) => {
      await notifyAdmins(txn, {
        message: `Sighting: ${userName} saw "${item.item_name}"${at}: "${message}"`,
        entity: type === 'lost' ? 'lost_item' : 'found_item',
        relatedId: itemId,
      });
      await notify(txn, {
        userId: item.user_id,
        message: `Someone spotted "${item.item_name}"${at}. They said: "${message}"`,
        entity: type === 'lost' ? 'lost_item' : 'found_item',
        relatedId: itemId,
      });
    });
    res.json({ message: 'Thanks — the owner and our team have been told about your sighting.' });
  } catch (err) {
    console.error('POST /items/detail/sighting error:', err);
    res.status(500).json({ message: 'Server error.' });
  }
});

// PATCH /api/items/:itemType/:id — owner updates status
router.patch('/:itemType/:id', requireUser, async (req, res) => {
  const { itemType } = req.params;
  const id = parseInt(req.params.id, 10);
  if (!['lost', 'found'].includes(itemType) || !id)
    return res.status(400).json({ message: 'Item not found.' });

  const statusId = statusIdFor(itemType, req.body.status);
  if (!statusId)
    return res.status(400).json({ message: 'Invalid status.' });

  try {
    const pool  = await getPool();
    const table = itemType === 'lost' ? 'Lost_Items' : 'Found_Items';
    const idCol = itemType === 'lost' ? 'lost_id'    : 'found_id';
    const result = await pool.request()
      .input('id',        sql.Int, id)
      .input('user_id',   sql.Int, req.userId)
      .input('status_id', sql.Int, statusId)
      .query(`UPDATE ${table} SET status_id = @status_id, updated_at = GETDATE() WHERE ${idCol} = @id AND user_id = @user_id`);
    if (result.rowsAffected[0] === 0)
      return res.status(404).json({ message: 'Item not found or not yours.' });
    res.json({ message: 'Status updated.' });
  } catch (err) {
    console.error('PATCH /items error:', err);
    res.status(500).json({ message: 'Server error updating item.' });
  }
});

// Deletes an item and everything that references it. Returns image paths to remove.
async function deleteItemCascade(txn, type, id) {
  const idCol      = type === 'lost' ? 'lost_id' : 'found_id';
  const table      = type === 'lost' ? 'Lost_Items' : 'Found_Items';
  const colorTable = type === 'lost' ? 'Lost_Item_Colors' : 'Found_Item_Colors';
  const tagTable   = type === 'lost' ? 'Lost_Item_Tags' : 'Found_Item_Tags';
  const imgTypeId  = type === 'lost' ? 1 : 2;
  const q = (text) => new sql.Request(txn).input('iid', sql.Int, id).input('itid', sql.Int, imgTypeId).query(text);

  const imgRows  = await q('SELECT image_url FROM Item_Images WHERE item_id = @iid AND item_type_id = @itid');
  const claimSub = `SELECT claim_id FROM Claims WHERE ${idCol} = @iid`;
  await q(`IF OBJECT_ID('Claim_Proof_Images','U') IS NOT NULL DELETE FROM Claim_Proof_Images WHERE claim_id IN (${claimSub})`);
  await q(`IF OBJECT_ID('Verification_Questions','U') IS NOT NULL DELETE FROM Verification_Questions WHERE claim_id IN (${claimSub})`);
  await q(`IF OBJECT_ID('Return_Records','U') IS NOT NULL DELETE FROM Return_Records WHERE claim_id IN (${claimSub})`);
  await q(`DELETE FROM Claims WHERE ${idCol} = @iid`);
  await q(`DELETE FROM Matches WHERE ${idCol} = @iid`);
  await q(`IF OBJECT_ID('${tagTable}','U') IS NOT NULL DELETE FROM ${tagTable} WHERE ${idCol} = @iid`);
  await q(`DELETE FROM ${colorTable} WHERE ${idCol} = @iid`);
  await q('DELETE FROM Item_Images WHERE item_id = @iid AND item_type_id = @itid');
  await q(`DELETE FROM ${table} WHERE ${idCol} = @iid`);
  return imgRows.recordset.map((row) => path.join(UPLOADS_DIR, path.basename(row.image_url)));
}

function removeFiles(paths) {
  for (const p of paths) {
    try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch (_) { /* best effort */ }
  }
}

// DELETE /api/items/:itemType/:id — owner deletes
router.delete('/:itemType/:id', requireUser, async (req, res) => {
  const { itemType } = req.params;
  const id = parseInt(req.params.id, 10);
  if (!['lost', 'found'].includes(itemType) || !id)
    return res.status(400).json({ message: 'Item not found.' });

  try {
    const pool = await getPool();
    const item = await loadItemForAction(pool, itemType, id);
    if (!item || item.user_id !== req.userId)
      return res.status(404).json({ message: 'Item not found or not yours.' });

    const files = await withTransaction(sql.ISOLATION_LEVEL.READ_COMMITTED, (txn) => deleteItemCascade(txn, itemType, id));
    removeFiles(files); // only after the DB commit succeeded
    res.json({ message: 'Item deleted.' });
  } catch (err) {
    console.error('DELETE /items error:', err);
    res.status(500).json({ message: 'Server error deleting item.' });
  }
});

// POST /api/items/report — report a user or listing
router.post('/report', requireUser, async (req, res) => {
  const { entity_type, reason } = req.body;
  const entityId    = parseInt(req.body.entity_id, 10);
  const description = String(req.body.description || '').trim().slice(0, 2000);

  const ENTITY_MAP = { lost_item: 1, found_item: 2, claim: 3, user: 4 };
  const REASON_MAP = { fake: 1, spam: 2, inappropriate: 3, duplicate: 4 };
  const entityIdVal = ENTITY_MAP[entity_type];
  const reasonIdVal = REASON_MAP[reason];
  if (!entityIdVal || !entityId) return res.status(400).json({ message: 'What are you reporting?' });
  if (!reasonIdVal) return res.status(400).json({ message: 'Please choose a reason.' });
  if (!description) return res.status(400).json({ message: 'Please describe the problem.' });

  try {
    const pool = await getPool();

    if (entity_type === 'user' && entityId === req.userId)
      return res.status(400).json({ message: 'You cannot report yourself.' });

    if (entity_type === 'lost_item' || entity_type === 'found_item') {
      const item = await loadItemForAction(pool, entity_type === 'lost_item' ? 'lost' : 'found', entityId);
      if (!item) return res.status(404).json({ message: 'Listing not found.' });
      if (item.user_id === req.userId) return res.status(400).json({ message: 'You cannot report your own listing.' });
    }

    const dupe = await pool.request()
      .input('reporter', sql.Int, req.userId)
      .input('entity',   sql.Int, entityIdVal)
      .input('target',   sql.Int, entityId)
      .query('SELECT 1 FROM Reports_Abuse WHERE reported_by = @reporter AND entity_id = @entity AND reported_entity_id = @target AND rstatus_id = 1');
    if (dupe.recordset.length > 0)
      return res.status(409).json({ message: 'You have already reported this. Our team will review it soon.' });

    await pool.request()
      .input('reporter',  sql.Int,      req.userId)
      .input('entity',    sql.Int,      entityIdVal)
      .input('target_id', sql.Int,      entityId)
      .input('reason',    sql.Int,      reasonIdVal)
      .input('desc',      sql.NVarChar, description)
      .query(`INSERT INTO Reports_Abuse (reported_by, entity_id, reported_entity_id, reason_id, description, report_date, rstatus_id)
              VALUES (@reporter, @entity, @target_id, @reason, @desc, GETDATE(), 1)`);

    res.json({ message: 'Report submitted. Our team will review it shortly.' });
  } catch (err) {
    console.error('POST /items/report error:', err);
    res.status(500).json({ message: 'Could not save your report.' });
  }
});

module.exports = router;
module.exports.deleteItemCascade = deleteItemCascade;
module.exports.removeFiles = removeFiles;
