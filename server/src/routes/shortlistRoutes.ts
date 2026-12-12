import { Router } from 'express';
import { ShortlistController } from '../controllers/shortlistController.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

router.get('/public/:token', ShortlistController.viewPublic);

router.get('/', authenticateToken, ShortlistController.list);
router.post('/', authenticateToken, ShortlistController.create);
router.delete('/:id', authenticateToken, ShortlistController.remove);

export default router;
