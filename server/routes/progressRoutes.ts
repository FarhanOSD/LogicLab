import { Router } from 'express';
import { requireAuth } from '../auth.ts';
import type { AuthenticatedRequest } from '../auth.ts';
import { buildLearningAnalytics } from '../store.ts';

export const progressRouter = Router();
progressRouter.use(requireAuth);

progressRouter.get('/', (req: AuthenticatedRequest, res) => {
  const analytics = buildLearningAnalytics(req.user!.id);
  res.json(analytics);
});
