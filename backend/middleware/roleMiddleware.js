import { httpError } from './errorMiddleware.js'

export function allowRoles(...roles) {
  return (request, _response, next) => {
    if (!roles.includes(request.user.role)) throw httpError(403, 'You do not have permission for this action.')
    next()
  }
}
