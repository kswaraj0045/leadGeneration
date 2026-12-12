import { Router } from 'express';
import { AnalyticsController } from '../controllers/analyticsController.js';
import { optionalAuthenticateToken, authenticateToken } from '../middleware/auth.js';
import { requireScope } from '../middleware/rbac.js';

const router = Router();

router.get('/overview', optionalAuthenticateToken, AnalyticsController.getOverview);
router.get('/usage', authenticateToken, requireScope('analytics:read'), AnalyticsController.getUsage);
router.get('/credits', authenticateToken, requireScope('analytics:read'), AnalyticsController.getCredits);
router.get('/roi', authenticateToken, requireScope('analytics:read'), AnalyticsController.getRoiFunnel);
router.get('/upgrade-requests', authenticateToken, requireScope('analytics:read'), AnalyticsController.listUpgradeRequests);
router.post('/upgrade-request', authenticateToken, requireScope('analytics:read'), AnalyticsController.createUpgradeRequest);

export default router;
