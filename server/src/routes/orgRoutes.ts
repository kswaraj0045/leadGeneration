import { Router } from 'express';
import { OrgController } from '../controllers/orgController.js';
import { authenticateToken } from '../middleware/auth.js';
import { requireRole, requireScope } from '../middleware/rbac.js';

const router = Router();

router.get('/invites/verify/:token', OrgController.verifyInviteToken);
router.post('/invites/accept', OrgController.acceptInvite);

router.get('/invites', authenticateToken, requireScope('org:write'), requireRole(['COMPANY_ADMIN', 'ADMIN']), OrgController.listInvitesAndMembers);
router.post('/invites', authenticateToken, requireScope('org:write'), requireRole(['COMPANY_ADMIN', 'ADMIN']), OrgController.createInvite);
router.delete('/invites/:id', authenticateToken, requireScope('org:write'), requireRole(['COMPANY_ADMIN', 'ADMIN']), OrgController.revokeInvite);

// ICP Profiles
router.get('/icp', authenticateToken, OrgController.listIcps);
router.post('/icp', authenticateToken, requireScope('org:write'), OrgController.createIcp);
router.patch('/icp/:id/activate', authenticateToken, requireScope('org:write'), OrgController.activateIcp);
router.delete('/icp/:id', authenticateToken, requireScope('org:write'), OrgController.deleteIcp);

// Exclusions / Do Not Prospect
router.get('/exclusions', authenticateToken, OrgController.listExclusions);
router.post('/exclusions', authenticateToken, requireScope('org:write'), OrgController.addExclusions);
router.delete('/exclusions/:id', authenticateToken, requireScope('org:write'), OrgController.deleteExclusion);

export default router;
