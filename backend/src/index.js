import 'dotenv/config';
import { createApp } from './app.js';
import { port } from './config/env.js';
import { pool, testConnection } from './db/pool.js';

async function start() {
  try {
    const now = await testConnection();
    console.log(`Connected to PostgreSQL at ${now}`);
  } catch (err) {
    console.error('PostgreSQL is not reachable:', err.code, err.message);
    console.error('Sign in and sign up will fail until the database accepts connections.');
  }

  createApp().listen(port(), () => {
    console.log(`Shree Nidhi Store API running on http://localhost:${port()}`);
  });
}

start();

process.on('SIGINT', async () => {
  await pool.end();
  process.exit(0);
});
