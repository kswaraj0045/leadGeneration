import { Router } from 'express';
import { OpportunityController } from '../controllers/opportunityController.js';
import { authenticateToken, optionalAuthenticateToken } from '../middleware/auth.js';

const router = Router();

router.get('/', optionalAuthenticateToken, OpportunityController.list);
router.get('/:id', optionalAuthenticateToken, OpportunityController.getById);
router.post('/', authenticateToken, OpportunityController.create);
router.post('/:id/proposals', authenticateToken, OpportunityController.submitProposal);
router.patch('/:id/status', authenticateToken, OpportunityController.updateStatus);
router.patch('/:id/proposals/:proposalId', authenticateToken, OpportunityController.updateProposalStatus);
router.get('/:id/proposals/:proposalId/messages', authenticateToken, OpportunityController.listProposalMessages);
router.post('/:id/proposals/:proposalId/messages', authenticateToken, OpportunityController.postProposalMessage);

export default router;
