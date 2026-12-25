import { body, checkExact, matchedData, param, validationResult } from 'express-validator'
import { httpError } from './errorMiddleware.js'

export const recordId = param('id').isString().bail().isMongoId().withMessage('Invalid record ID.')
export const emailField = body('email').isString().bail().trim().toLowerCase()
  .isLength({ max: 254 }).isEmail().withMessage('Enter a valid email address.')

export function validate(...rules) {
  return [
    (request, _response, next) => {
      if (request.body !== undefined && (!request.body || typeof request.body !== 'object' || Array.isArray(request.body))) {
        return next(httpError(400, 'Send a JSON object.'))
      }
      next()
    },
    checkExact(rules, { locations: ['body', 'query'] }),
    (request, response, next) => {
      const errors = validationResult(request)
      if (!errors.isEmpty()) {
        const details = errors.array({ onlyFirstError: true }).flatMap((error) =>
          error.type === 'unknown_fields'
            ? error.fields.map(({ path }) => ({ field: path, message: 'Unknown field.' }))
            : [{ field: error.path, message: error.msg }])
        return response.status(400).json({ message: 'Validation failed.', details })
      }
      request.input = matchedData(request)
      next()
    },
  ]
}
