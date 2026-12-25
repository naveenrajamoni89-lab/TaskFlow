import bcrypt from 'bcryptjs'
import User from '../models/User.js'
import { httpError } from '../middleware/errorMiddleware.js'
import { generateToken } from '../utils/generateToken.js'

const fallbackHash = bcrypt.hash('unused-taskflow-password', 12)

export async function register(request, response) {
  const { name, email, password } = request.input
  if (await User.exists({ email })) throw httpError(409, 'That email is already registered.')
  const user = await User.create({ name, email, password })
  response.status(201).json({ user })
}

export async function login(request, response) {
  const { email, password } = request.input
  const user = await User.findOne({ email }).select('+password')
  const matches = await bcrypt.compare(password, user?.password ?? await fallbackHash)
  if (!matches || !user?.isActive) {
    throw httpError(401, 'Invalid email or password.')
  }
  response.set('Cache-Control', 'no-store')
  response.json({ token: generateToken(user.id), user })
}

export function me(request, response) {
  response.json({ user: request.user })
}
