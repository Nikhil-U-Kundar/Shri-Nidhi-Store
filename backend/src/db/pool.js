import pg from 'pg';
import 'dotenv/config';

const { Pool } = pg;

function clean_connection_string(raw) {
  try {
    const url = new URL(raw);
    url.searchParams.delete('channel_binding');
    return url.toString();
  } catch {
    return raw;
  }
}

function needs_ssl(host, connection_string) {
  if (connection_string && /sslmode=require|neon\.tech/i.test(connection_string)) return true;
  if (!host) return false;
  return host !== 'localhost' && host !== '127.0.0.1';
}

function pool_config() {
  const shared = {
    connectionTimeoutMillis: 20000,
    idleTimeoutMillis: 10000,
    query_timeout: 20000,
    statement_timeout: 20000,
  };
  const connection_string = process.env.DATABASE_URL
    ? clean_connection_string(process.env.DATABASE_URL)
    : '';

  if (connection_string) {
    return {
      ...shared,
      connectionString: connection_string,
      ssl: needs_ssl('', connection_string) ? { rejectUnauthorized: false } : undefined,
    };
  }

  const host = process.env.DB_HOST || 'localhost';
  return {
    ...shared,
    host,
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: needs_ssl(host, '') ? { rejectUnauthorized: false } : undefined,
  };
}

export const pool = new Pool(pool_config());

export async function query(text, params) {
  return pool.query(text, params);
}

export async function testConnection() {
  const result = await query('SELECT NOW() AS now');
  return result.rows[0].now;
}

/**
 * Run `work` inside a single database transaction. `work` receives a client
 * exposing `query(text, params)`; commit on success, roll back on any error.
 */
export async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work({ query: (text, params) => client.query(text, params) });
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
