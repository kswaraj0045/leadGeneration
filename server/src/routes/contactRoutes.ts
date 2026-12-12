import { Router } from 'express';
import { ContactController } from '../controllers/contactController.js';
import { authenticateToken, optionalAuthenticateToken } from '../middleware/auth.js';

const router = Router();

router.get('/', optionalAuthenticateToken, ContactController.list);
router.post('/:id/reveal', authenticateToken, ContactController.reveal);
router.post('/:id/draft-outreach', authenticateToken, ContactController.draftOutreach);

export default router;
