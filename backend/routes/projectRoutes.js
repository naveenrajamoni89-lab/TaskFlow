import { Router } from 'express'
import { body } from 'express-validator'
import { createProject, deleteProject, getProject, listProjects, updateProject } from '../controllers/projectController.js'
import { authenticate } from '../middleware/authMiddleware.js'
import { allowRoles } from '../middleware/roleMiddleware.js'
import { recordId, validate } from '../middleware/validate.js'

const name = () => body('name').isString().bail().trim().isLength({ min: 1, max: 150 })
const fields = () => [
  body('description').optional().isString().bail().trim().isLength({ max: 5000 }),
  body('manager').optional().isString().bail().isMongoId(),
  body('members').optional().isArray({ max: 1000 }),
  body('members.*').isString().bail().isMongoId(),
  body('status').optional().isString().bail().isIn(['planning', 'active', 'completed', 'on-hold']),
  body(['startDate', 'deadline']).optional().isString().bail().isISO8601({ strict: true }).bail().toDate(),
]

const router = Router()
const manage = allowRoles('admin', 'manager')
router.use(authenticate)
router.route('/')
  .get(validate(), listProjects)
  .post(manage, validate(name(), ...fields()), createProject)
router.route('/:id')
  .get(validate(recordId), getProject)
  .put(manage, validate(recordId, name().optional(), ...fields()), updateProject)
  .delete(manage, validate(recordId), deleteProject)

export default router
