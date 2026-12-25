import { Router } from 'express'
import { query } from 'express-validator'
import { getOverview } from '../controllers/reportController.js'
import { authenticate } from '../middleware/authMiddleware.js'
import { validate } from '../middleware/validate.js'

const router = Router()
router.get('/overview', authenticate, validate(
  query('project').optional().isString().bail().isMongoId(),
), getOverview)

export default router
