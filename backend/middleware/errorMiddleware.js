class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function httpError(status, message) {
  return new HttpError(status, message)
}

export function errorMiddleware(error, _request, response, next) {
  if (response.headersSent) return next(error)

  if (error.code === 11000) {
    return response.status(409).json({ message: 'That email is already registered.' })
  }
  if (error.name === 'VersionError' || error.name === 'DocumentNotFoundError') {
    return response.status(409).json({ message: 'This record changed. Reload it and try again.' })
  }
  if (['ValidationError', 'CastError', 'URIError'].includes(error.name) ||
    ['entity.parse.failed', 'request.size.invalid', 'request.aborted'].includes(error.type)) {
    return response.status(400).json({ message: 'Invalid request data.' })
  }
  if (error.type === 'entity.too.large') {
    return response.status(413).json({ message: 'Request body is too large.' })
  }
  if (error.type === 'encoding.unsupported' || error.type === 'charset.unsupported') {
    return response.status(415).json({ message: 'Unsupported request encoding.' })
  }
  if (error instanceof HttpError) return response.status(error.status).json({ message: error.message })
  console.error('Request failed:', error.name)
  return response.status(500).json({ message: 'Internal server error.' })
}
