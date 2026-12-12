import { Router } from 'express';
import { AdminController } from '../controllers/adminController.js';
import { ClaimController } from '../controllers/claimController.js';
import { authenticateToken } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/rbac.js';

const router = Router();

// All admin endpoints require authentication and ADMIN role
router.use(authenticateToken, requireAdmin);

router.get('/stats', AdminController.getStats);
router.get('/users', AdminController.listUsers);
router.get('/organizations', AdminController.listOrganizations);
router.patch('/organizations/:id/plan', AdminController.updateOrgPlan);
router.get('/upgrade-requests', AdminController.listUpgradeRequests);
router.patch('/upgrade-requests/:id', AdminController.reviewUpgradeRequest);
router.post('/credits/grant', AdminController.grantCredits);
router.get('/quality-reports', AdminController.listQualityReports);
router.patch('/quality-reports/:id', AdminController.reviewQualityReport);
router.get('/claims', ClaimController.listAdminClaims);
router.patch('/claims/:id', ClaimController.reviewClaim);
router.post('/import/preview', AdminController.previewImport);
router.post('/import/commit', AdminController.commitImport);
router.post('/import/async', AdminController.queueAsyncImport);
router.get('/imports', AdminController.listImports);
router.get('/audit-logs', AdminController.getAuditLogs);

export default router;
