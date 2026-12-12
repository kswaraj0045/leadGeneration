import { Router } from 'express';
import { IntegrationsController } from '../controllers/integrationsController.js';
import { authenticateToken } from '../middleware/auth.js';
import { requireRole, requireScope } from '../middleware/rbac.js';

const router = Router();

router.use(authenticateToken, requireScope('integrations:write'));

// Webhooks
router.get('/webhooks', IntegrationsController.listWebhooks);
router.post('/webhooks', requireRole(['COMPANY_ADMIN', 'ADMIN']), IntegrationsController.createWebhook);
router.delete('/webhooks/:id', requireRole(['COMPANY_ADMIN', 'ADMIN']), IntegrationsController.deleteWebhook);
router.post('/webhooks/:id/test', requireRole(['COMPANY_ADMIN', 'ADMIN']), IntegrationsController.testWebhook);

// API Keys
router.get('/api-keys', IntegrationsController.listApiKeys);
router.post('/api-keys', requireRole(['COMPANY_ADMIN', 'ADMIN']), IntegrationsController.createApiKey);
router.delete('/api-keys/:id', requireRole(['COMPANY_ADMIN', 'ADMIN']), IntegrationsController.revokeApiKey);

// CRM Integration (HubSpot)
router.get('/crm', IntegrationsController.getCrmStatus);
router.post('/crm/connect', requireRole(['COMPANY_ADMIN', 'ADMIN']), IntegrationsController.connectCrm);
router.put('/crm/mapping', requireRole(['COMPANY_ADMIN', 'ADMIN']), IntegrationsController.updateCrmMapping);
router.delete('/crm', requireRole(['COMPANY_ADMIN', 'ADMIN']), IntegrationsController.disconnectCrm);
router.post('/crm/push-lead', IntegrationsController.pushLeadToCrm);

export default router;
