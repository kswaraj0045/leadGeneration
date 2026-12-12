import { Router } from 'express';
import { ComplianceController } from '../controllers/complianceController.js';
import { authenticateToken } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = Router();

// Public GDPR/CCPA/DPDP opt-out
router.post('/opt-out', ComplianceController.submitOptOut);

// Authenticated self-service data portability & erasure
router.get('/org-export', authenticateToken, requireRole(['COMPANY_ADMIN', 'ADMIN']), ComplianceController.exportOrganizationData);
router.delete('/org-data', authenticateToken, requireRole(['COMPANY_ADMIN', 'ADMIN']), ComplianceController.deleteOrganizationData);

export default router;
