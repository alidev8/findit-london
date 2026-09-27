// Creates the database if needed, loads database/schema.sql and optionally the
// London demo data. Connection settings come from backend/.env.
//
//   npm run db:setup                 create the tables in an empty database
//   npm run db:setup -- --demo       ...and add the demo users and reports
//   npm run db:setup -- --reset      drop and recreate every table (deletes all data)
const fs = require('fs');
const path = require('path');
const { sql, config } = require('../db');

const args = new Set(process.argv.slice(2));
const DB_DIR = path.join(__dirname, '..', '..', 'database');

function batches(file) {
  const text = fs.readFileSync(path.join(DB_DIR, file), 'utf8');
  return text.split(/^\s*GO\s*;?\s*$/im).map((b) => b.trim()).filter(Boolean);
}

async function runFile(pool, file) {
  for (const batch of batches(file)) {
    const request = pool.request();
    request.on('info', (info) => console.log(`  ${info.message}`));
    await request.batch(batch);
  }
}

async function main() {
  const dbName = config.database;
  if (!dbName) throw new Error('DB_NAME is not set in backend/.env');
  if (!/^[A-Za-z0-9_]+$/.test(dbName)) throw new Error('DB_NAME may only contain letters, numbers and _');

  const master = await new sql.ConnectionPool({ ...config, database: 'master' }).connect();
  const { recordset } = await master.request().input('name', sql.NVarChar, dbName).query('SELECT DB_ID(@name) AS id');
  if (recordset[0].id === null) {
    console.log(`Creating database ${dbName}`);
    await master.request().batch(`CREATE DATABASE [${dbName}]`);
  }
  await master.close();

  const pool = await new sql.ConnectionPool(config).connect();
  const existing = await pool.request().query("SELECT OBJECT_ID('Logins', 'U') AS id");
  const hasTables = existing.recordset[0].id !== null;

  if (hasTables && !args.has('--reset')) {
    console.log(`${dbName} already has the FindIt tables, leaving them as they are (use --reset to recreate them).`);
  } else {
    console.log(hasTables ? 'Recreating all tables' : 'Creating tables and lookup data');
    await runFile(pool, 'schema.sql');
  }

  if (args.has('--demo')) {
    console.log('Adding demo data');
    await runFile(pool, 'demo-data.sql');
  }

  await pool.close();
  console.log('Database is ready.');
}

main().catch((err) => {
  console.error(`Database setup failed: ${err.message}`);
  process.exit(1);
});
