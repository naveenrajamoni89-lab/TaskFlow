import cors from 'cors'
import express from 'express'
import { databaseStatus } from './config/db.js'
import { errorMiddleware, httpError } from './middleware/errorMiddleware.js'
import authRoutes from './routes/authRoutes.js'
import userRoutes from './routes/userRoutes.js'
import projectRoutes from './routes/projectRoutes.js'
import taskRoutes from './routes/taskRoutes.js'
import reportRoutes from './routes/reportRoutes.js'
import { limitAuthentication } from './middleware/authRateLimit.js'

function requireDatabase(_request, _response, next) {
  if (databaseStatus() !== 'connected') throw httpError(503, 'Database is unavailable.')
  next()
}

export function createApp(clientOrigin) {
  const app = express()
  const origin = new URL(clientOrigin)
  if (!['http:', 'https:'].includes(origin.protocol) || origin.origin !== clientOrigin) {
    throw new Error('CLIENT_ORIGIN must be a single HTTP or HTTPS origin.')
  }

  app.disable('x-powered-by')
  app.set('query parser', 'simple')
  app.use((request, response, next) => {
    response.set({
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
    })
    response.vary('Origin')
    const suppliedOrigin = request.get('Origin')
    if (suppliedOrigin && suppliedOrigin !== origin.origin) {
      return next(httpError(403, 'This browser origin is not allowed.'))
    }
    next()
  })
  app.use(cors({
    origin: origin.origin,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    maxAge: 600,
  }))
  app.post('/api/auth/login', limitAuthentication(30))
  app.post('/api/auth/register', limitAuthentication(20))
  app.use(express.json({ limit: '64kb', inflate: false }))

  app.get('/api/health', (_request, response) => {
    response.set('Cache-Control', 'no-store')
    response.json({ status: 'ok', database: databaseStatus() })
  })

  app.use('/api/auth', requireDatabase, authRoutes)
  app.use('/api/users', requireDatabase, userRoutes)
  app.use('/api/projects', requireDatabase, projectRoutes)
  app.use('/api/tasks', requireDatabase, taskRoutes)
  app.use('/api/reports', requireDatabase, reportRoutes)
  app.use((_request, _response, next) => next(httpError(404, 'Endpoint not found.')))
  app.use(errorMiddleware)

  return app
}
