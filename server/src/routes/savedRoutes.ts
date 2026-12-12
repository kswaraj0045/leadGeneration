import { Router } from 'express';
import { SavedController } from '../controllers/savedController.js';
import { authenticateToken } from '../middleware/auth.js';
import { requireScope } from '../middleware/rbac.js';
import { trackAndEnforceUsage } from '../middleware/usage.js';

const router = Router();

router.use(authenticateToken, requireScope('leads:write'));

router.get('/team-members', SavedController.listTeamMembers);
router.get('/', SavedController.list);
router.post('/', trackAndEnforceUsage('SAVE_COMPANY'), SavedController.create);
router.patch('/:id', SavedController.update);
router.patch('/:id/assign', SavedController.assignLead);
router.get('/:id/activities', SavedController.listActivities);
router.post('/:id/activities', SavedController.addActivity);
router.delete('/:id', SavedController.remove);

export default router;
