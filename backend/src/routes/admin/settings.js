import { Router } from 'express';
import { getCartSettings, parseCartSettingsInput, saveCartSettings } from '../../utils/settings.js';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    res.json({ data: await getCartSettings() });
  } catch (err) {
    next(err);
  }
});

router.put('/', async (req, res, next) => {
  try {
    const parsed = parseCartSettingsInput(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    res.json({ data: await saveCartSettings(parsed.values) });
  } catch (err) {
    next(err);
  }
});

export default router;
