import { query } from '../../db/pool.js';

export async function settingRows(run = query) {
  return (await run(`SELECT key, value FROM store_settings`)).rows;
}

export async function activeSlotRows(run = query) {
  const result = await run(
    `SELECT id, label, to_char(start_time, 'HH24:MI') AS start_hm,
            to_char(end_time, 'HH24:MI') AS end_hm
     FROM delivery_slots WHERE is_active ORDER BY sort_order, start_time`
  );
  return result.rows;
}
