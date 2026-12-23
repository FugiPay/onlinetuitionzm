import { Router } from 'express';
import Tutorial from '../models/Tutorial.js';
import { config } from '../config.js';

const router = Router();

router.get('/fees', async (_req, res) => {
  const [range] = await Tutorial.aggregate([
    { $match: { published: true } },
    { $group: { _id: null, min: { $min: '$price' }, max: { $max: '$price' } } },
  ]);
  res.json({
    currency: config.currency,
    teacherOnboardingFee: config.teacherOnboardingFee,
    commissionPercent: config.commissionPercent,
    tutorialPriceRange: range ? { min: range.min, max: range.max } : null,
  });
});

router.get('/contact', (_req, res) => res.json(config.contact));

router.get('/filters', async (_req, res) => {
  const [subjects, gradeLevels] = await Promise.all([
    Tutorial.distinct('subject', { published: true }),
    Tutorial.distinct('gradeLevel', { published: true }),
  ]);
  res.json({ subjects: subjects.sort(), gradeLevels: gradeLevels.sort() });
});

export default router;
