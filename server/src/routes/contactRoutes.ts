import { Router } from 'express';
import { ContactController } from '../controllers/contactController.js';
import { authenticateToken, optionalAuthenticateToken } from '../middleware/auth.js';
import { requireScope } from '../middleware/rbac.js';

const router = Router();

router.get('/', optionalAuthenticateToken, requireScope('contacts:read'), ContactController.list);
router.post('/:id/reveal', authenticateToken, requireScope('contacts:read'), ContactController.reveal);
router.post('/:id/draft-outreach', authenticateToken, requireScope('contacts:read'), ContactController.draftOutreach);
router.post('/:id/report-outdated', authenticateToken, requireScope('contacts:read'), ContactController.reportOutdated);

export default router;
