import { Router } from 'express';
import { SequenceController } from '../controllers/sequenceController.js';
import { authenticateToken } from '../middleware/auth.js';
import { requireScope } from '../middleware/rbac.js';

const router = Router();

// Public tracking & inbound reply hooks
router.get('/track/open/:enrollmentId', SequenceController.trackOpen);
router.get('/track/click/:enrollmentId', SequenceController.trackClick);
router.post('/events/reply', SequenceController.replyWebhook);

// Authenticated sequence management
router.get('/templates', authenticateToken, SequenceController.templates);
router.get('/', authenticateToken, requireScope('sequences:write'), SequenceController.list);
router.post('/', authenticateToken, requireScope('sequences:write'), SequenceController.create);
router.delete('/:id', authenticateToken, requireScope('sequences:write'), SequenceController.delete);
router.post('/:id/enroll', authenticateToken, requireScope('sequences:write'), SequenceController.enroll);
router.patch('/enrollments/:enrollmentId', authenticateToken, requireScope('sequences:write'), SequenceController.updateEnrollmentStatus);

export default router;
