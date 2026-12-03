import express from 'express';
import { prisma } from '../../config/database';
import { cacheMiddleware } from '../../middleware/cache';
import { buildCitySummaries } from './city-summary';

const router = express.Router();

// GET /cities — агрегаты по городам для посадочных страниц /padel-korty/<slug>.
// Отдаём лёгкий список вместо 223 полных карточек: страница города и sitemap
// не должны тянуть мегабайт JSON.
router.get('/', cacheMiddleware(600), async (_req, res) => {
  try {
    const courts = await prisma.court.findMany({
      select: { city: true, type: true, prices: true, updatedAt: true },
    });

    res.json(buildCitySummaries(courts));
  } catch (error) {
    console.error('GET /cities error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

export { router as citiesRouter };
