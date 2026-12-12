import { Router } from 'express';
import { CompanyController } from '../controllers/companyController.js';
import { ClaimController } from '../controllers/claimController.js';
import { optionalAuthenticateToken, authenticateToken } from '../middleware/auth.js';
import { requireAdmin, requireScope } from '../middleware/rbac.js';
import { trackAndEnforceUsage } from '../middleware/usage.js';

const router = Router();

// Public / Authenticated Discovery routes
router.get('/', optionalAuthenticateToken, requireScope('companies:read'), trackAndEnforceUsage('SEARCH'), CompanyController.list);
router.get('/suggestions', CompanyController.suggestions);
router.get('/categories', CompanyController.categories);
router.get('/facets', optionalAuthenticateToken, CompanyController.facets);
router.get('/watchlist/hot-leads', authenticateToken, CompanyController.getHotLeads);
router.post('/claims/verify-email', authenticateToken, ClaimController.verifyClaimEmail);
router.get('/:id/lookalikes', optionalAuthenticateToken, requireScope('companies:read'), CompanyController.lookalikes);
router.post('/:id/watch', authenticateToken, CompanyController.watchCompany);
router.delete('/:id/watch', authenticateToken, CompanyController.unwatchCompany);
router.get('/:slugOrId', optionalAuthenticateToken, requireScope('companies:read'), CompanyController.getByIdOrSlug);
router.post('/:id/claim', authenticateToken, ClaimController.submitClaim);

// Admin-only management routes
router.post('/', authenticateToken, requireAdmin, CompanyController.create);
router.patch('/:id/verify', authenticateToken, requireAdmin, CompanyController.verify);
router.delete('/:id', authenticateToken, requireAdmin, CompanyController.delete);

export default router;
