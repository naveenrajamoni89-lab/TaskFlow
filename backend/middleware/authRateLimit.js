import { httpError } from './errorMiddleware.js'

const windowMs = 15 * 60 * 1000
const maxClients = 10000

export function limitAuthentication(attempts) {
  const counts = new Map()
  let windowEnds = 0

  return (request, response, next) => {
    const now = Date.now()
    if (now >= windowEnds) {
      counts.clear()
      windowEnds = now + windowMs
    }

    const ip = request.ip
    const used = counts.get(ip) ?? 0
    if (used >= attempts || (!counts.has(ip) && counts.size >= maxClients)) {
      response.set('Retry-After', String(Math.ceil((windowEnds - now) / 1000)))
      return next(httpError(429, 'Too many authentication requests. Try again later.'))
    }

    counts.set(ip, used + 1)
    next()
  }
}
