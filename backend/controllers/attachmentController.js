import Task from '../models/Task.js'
import { findTask } from './taskController.js'
import { httpError } from '../middleware/errorMiddleware.js'
import { attachmentAvailable, cleanupAttachment, readAttachment, writeAttachment } from '../utils/taskAttachments.js'

export async function loadAttachmentTask(request, _response, next) {
  request.task = await findTask(request)
  next()
}

export async function getAttachment(request, response) {
  const { attachment, attachmentMetadata } = request.task
  const metadata = attachment && attachmentMetadata
  response.set('Cache-Control', 'private, no-store')
  response.json({
    attachment: metadata ? {
      ...metadata.toObject(),
      available: await attachmentAvailable(attachment, metadata.size),
    } : null,
  })
}

export async function uploadAttachment(request, response) {
  const task = request.task
  const previous = task.attachment
  const { filename, metadata } = await writeAttachment(request.file)

  try {
    // Optimistic concurrency prevents concurrent task edits from overwriting a newer attachment.
    task.attachment = filename
    task.attachmentMetadata = metadata
    await task.save()
  } catch (error) {
    let committed = false
    if (['VersionError', 'DocumentNotFoundError', 'ValidationError'].includes(error.name)) {
      await cleanupAttachment(filename)
    } else {
      // A lost database acknowledgement can leave the write committed. Check before removing the file.
      try {
        committed = Boolean(await Task.exists({ _id: task.id, attachment: filename }).read('primary'))
      } catch (checkError) {
        console.error('Could not verify attachment after failed save:', filename, checkError.name)
        throw error
      }
      if (!committed) await cleanupAttachment(filename)
    }
    if (!committed) throw error
  }

  const warning = await cleanupAttachment(previous)
  response.status(previous ? 200 : 201).json({
    attachment: { ...metadata, available: true },
    ...(warning && { warning }),
  })
}

export async function downloadAttachment(request, response) {
  const { attachment, attachmentMetadata } = request.task
  if (!attachment || !attachmentMetadata) throw httpError(404, 'Task has no attachment.')
  const file = await readAttachment(attachment, attachmentMetadata.size)
  response.attachment(attachmentMetadata.originalName)
  response.set({
    'Content-Type': attachmentMetadata.mimeType,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  response.send(file)
}

export async function deleteAttachment(request, response) {
  const task = request.task
  const previous = task.attachment
  if (!previous) throw httpError(404, 'Task has no attachment.')
  task.attachment = null
  task.attachmentMetadata = null
  await task.save()
  const warning = await cleanupAttachment(previous)
  if (warning) return response.json({ attachment: null, warning })
  return response.sendStatus(204)
}
