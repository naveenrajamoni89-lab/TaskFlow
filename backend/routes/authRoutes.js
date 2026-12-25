import { Router } from 'express'
import { body } from 'express-validator'
import { login, me, register } from '../controllers/authController.js'
import { authenticate } from '../middleware/authMiddleware.js'
import { emailField, validate } from '../middleware/validate.js'

const password = () => body('password').isString().bail().custom((value) => {
  if (value.length < 8 || Buffer.byteLength(value, 'utf8') > 72) {
    throw new Error('Password must be at least 8 characters and at most 72 bytes.')
  }
  return true
})

const router = Router()
router.post('/register', validate(
  body('name').isString().bail().trim().isLength({ min: 1, max: 100 }),
  emailField,
  password(),
), register)
router.post('/login', validate(emailField, password()), login)
router.get('/me', authenticate, validate(), me)

export default router
