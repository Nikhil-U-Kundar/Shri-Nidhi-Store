import { Router } from 'express';
import * as schedule from './schedule.service.js';

const router = Router();

router.get('/schedule', async (_req, res) => {
  res.json(await schedule.publicSchedule());
});

/** Slots still bookable on one date. */
router.get('/schedule/slots', async (req, res) => {
  const date = String(req.query.date || '');
  res.json({ date, slots: await schedule.slotsFor(date) });
});

export default router;
