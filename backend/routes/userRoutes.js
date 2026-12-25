import { Router } from 'express'
import { body } from 'express-validator'
import { deleteUser, getUser, listUsers, updateUser } from '../controllers/userController.js'
import { authenticate } from '../middleware/authMiddleware.js'
import { allowRoles } from '../middleware/roleMiddleware.js'
import { emailField, recordId, validate } from '../middleware/validate.js'

const router = Router()
const directory = allowRoles('admin', 'manager')
const admin = allowRoles('admin')
router.use(authenticate)
router.get('/', directory, validate(), listUsers)
router.get('/:id', directory, validate(recordId), getUser)
router.put('/:id', admin, validate(
  recordId,
  body('name').optional().isString().bail().trim().isLength({ min: 1, max: 100 }),
  emailField.optional(),
  body('role').optional().isString().bail().isIn(['admin', 'manager', 'employee']),
  body('isActive').optional().custom((value) => typeof value === 'boolean'),
), updateUser)
router.delete('/:id', admin, validate(recordId), deleteUser)

export default router
