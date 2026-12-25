import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import User from '../models/User.js'
import { tokenLifetime, tokenOptions } from '../utils/generateToken.js'
import { httpError } from './errorMiddleware.js'

export async function authenticate(request, _response, next) {
  const token = request.get('Authorization')?.match(/^Bearer ([^ ]+)$/i)?.[1]
  if (!token) throw httpError(401, 'A bearer token is required.')

  let claims
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET, {
      ...tokenOptions,
      algorithms: ['HS256'],
      maxAge: tokenLifetime,
    })
  } catch {
    throw httpError(401, 'Invalid or expired token.')
  }

  if (!Number.isSafeInteger(claims?.exp) || typeof claims.sub !== 'string' || !mongoose.isObjectIdOrHexString(claims.sub)) {
    throw httpError(401, 'Invalid token.')
  }
  const user = await User.findOne({
    _id: claims.sub, isActive: true, role: { $in: ['admin', 'manager', 'employee'] },
  })
  if (!user) throw httpError(401, 'Account is unavailable.')
  request.user = user
  next()
}
