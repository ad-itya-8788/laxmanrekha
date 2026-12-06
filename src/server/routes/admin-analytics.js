import { Router } from 'express';
import { analyticsData, resolveRange } from '../queries/analytics.js';

export const analyticsAdmin = Router();

analyticsAdmin.get('/analytics', async (req, res) => {
  const range = resolveRange(req.query);
  res.page('Admin/Analytics', { range, ...(await analyticsData(range)) });
});
