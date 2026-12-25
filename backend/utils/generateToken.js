import jwt from 'jsonwebtoken'

export const tokenOptions = { issuer: 'taskflow', audience: 'taskflow-api' }
export const tokenLifetime = '1h'

export function generateToken(userId) {
  return jwt.sign({}, process.env.JWT_SECRET, {
    ...tokenOptions,
    subject: String(userId),
    algorithm: 'HS256',
    expiresIn: tokenLifetime,
  })
}
