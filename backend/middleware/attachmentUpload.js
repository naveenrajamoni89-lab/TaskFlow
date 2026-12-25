import multer from 'multer'
import { httpError } from './errorMiddleware.js'
import { attachmentExtension, maxAttachmentBytes } from '../utils/taskAttachments.js'

const parseAttachment = multer({
  storage: multer.memoryStorage(),
  preservePath: true,
  defParamCharset: 'utf8',
  limits: { fileSize: maxAttachmentBytes, files: 1, fields: 0, parts: 1, headerPairs: 30 },
  fileFilter(_request, file, done) {
    try {
      attachmentExtension(file.originalname, file.mimetype)
      done(null, true)
    } catch (error) {
      done(error)
    }
  },
}).single('attachment')

export function attachmentUpload(request, response, next) {
  if (!request.is('multipart/form-data')) return next(httpError(415, 'Use multipart/form-data to upload a file.'))
  parseAttachment(request, response, (error) => {
    if (!error) return next()
    if (error.code === 'LIMIT_FILE_SIZE') return next(httpError(413, 'Attachments must be 5 MB or smaller.'))
    if (error.status) return next(error)
    return next(httpError(400, 'Send exactly one file in the attachment field.'))
  })
}
