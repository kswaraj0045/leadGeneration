import { Router } from 'express';
import { EnrichController } from '../controllers/enrichController.js';
import { authenticateToken } from '../middleware/auth.js';
import { requireScope } from '../middleware/rbac.js';

const router = Router();

router.use(authenticateToken);

router.post('/preview', requireScope('enrich:write'), EnrichController.preview);
router.post('/export', requireScope('export:read'), EnrichController.exportEnriched);

export default router;
