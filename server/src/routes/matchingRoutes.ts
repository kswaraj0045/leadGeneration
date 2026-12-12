import { Router } from 'express';
import { MatchingController } from '../controllers/matchingController.js';
import { authenticateToken } from '../middleware/auth.js';
import { requireScope } from '../middleware/rbac.js';
import { trackAndEnforceUsage } from '../middleware/usage.js';

const router = Router();

// Matching queries require authentication and count towards monthly search quota
router.post('/query', authenticateToken, requireScope('matching:run'), trackAndEnforceUsage('SEARCH'), MatchingController.match);
router.post('/parse-prompt', authenticateToken, requireScope('matching:run'), MatchingController.parsePrompt);

export default router;
