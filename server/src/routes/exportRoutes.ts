import { Router } from 'express';
import { ExportController } from '../controllers/exportController.js';
import { authenticateToken } from '../middleware/auth.js';
import { requireScope } from '../middleware/rbac.js';
import { trackAndEnforceUsage } from '../middleware/usage.js';

const router = Router();

router.use(authenticateToken, requireScope('export:read'));

router.post('/companies', trackAndEnforceUsage('EXPORT'), ExportController.exportCompanies);
router.post('/saved', trackAndEnforceUsage('EXPORT'), ExportController.exportSaved);
router.post('/contacts', trackAndEnforceUsage('EXPORT'), ExportController.exportRevealedContacts);

export default router;
