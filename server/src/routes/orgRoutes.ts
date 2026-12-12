import { Router } from 'express';
import { OrgController } from '../controllers/orgController.js';
import { authenticateToken } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = Router();

router.get('/invites/verify/:token', OrgController.verifyInviteToken);
router.post('/invites/accept', OrgController.acceptInvite);

router.get('/invites', authenticateToken, requireRole(['COMPANY_ADMIN', 'ADMIN']), OrgController.listInvitesAndMembers);
router.post('/invites', authenticateToken, requireRole(['COMPANY_ADMIN', 'ADMIN']), OrgController.createInvite);
router.delete('/invites/:id', authenticateToken, requireRole(['COMPANY_ADMIN', 'ADMIN']), OrgController.revokeInvite);

export default router;
