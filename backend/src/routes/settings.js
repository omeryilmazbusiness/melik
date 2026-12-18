import { Router } from 'express';
import { getCartSettings } from '../utils/settings.js';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ data: await getCartSettings() });
  } catch (err) {
    next(err);
  }
});

export default router;
