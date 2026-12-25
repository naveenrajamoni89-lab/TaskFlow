import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, mkdir, open, unlink } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { httpError } from '../middleware/errorMiddleware.js'

export const maxAttachmentBytes = 5 * 1024 * 1024
export const uploadDirectory = fileURLToPath(new URL('../uploads/', import.meta.url))

const types = new Map([
  ['.pdf', 'application/pdf'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
])

export function attachmentExtension(name, mimeType) {
  if (!name || name.length > 200 || /[\x00-\x1f\x7f]/.test(name) || name !== path.win32.basename(name)) {
    throw httpError(400, 'Use a filename without path separators or control characters (200 characters max).')
  }
  const extension = path.extname(name).toLowerCase()
  if (!types.has(extension) || types.get(extension) !== mimeType) {
    throw httpError(415, 'Upload a PDF, PNG, JPG, JPEG, or DOCX with a matching file type.')
  }
  return extension
}

// Check the ZIP directory for the two required Word parts without decompressing the archive.
function looksLikeDocx(buffer) {
  if (buffer.length < 22 || buffer.readUInt32LE(0) !== 0x04034b50) return false
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (end < 0 || end + 22 > buffer.length || end + 22 + buffer.readUInt16LE(end + 20) !== buffer.length) return false
  const count = buffer.readUInt16LE(end + 10)
  const start = buffer.readUInt32LE(end + 16)
  const directoryEnd = start + buffer.readUInt32LE(end + 12)
  if (directoryEnd !== end || buffer.readUInt16LE(end + 4) || buffer.readUInt16LE(end + 6)) return false

  const required = new Set(['[Content_Types].xml', 'word/document.xml'])
  let offset = start
  for (let index = 0; index < count; index += 1) {
    if (offset + 46 > directoryEnd || buffer.readUInt32LE(offset) !== 0x02014b50) return false
    const nameEnd = offset + 46 + buffer.readUInt16LE(offset + 28)
    const next = nameEnd + buffer.readUInt16LE(offset + 30) + buffer.readUInt16LE(offset + 32)
    if (next > directoryEnd) return false
    required.delete(buffer.toString('utf8', offset + 46, nameEnd))
    offset = next
  }
  return offset === directoryEnd && required.size === 0
}

function matchesSignature(buffer, extension) {
  if (extension === '.pdf') return buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))
  if (extension === '.png') {
    return buffer.length >= 24 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
      buffer.toString('ascii', 12, 16) === 'IHDR'
  }
  if (extension === '.docx') return looksLikeDocx(buffer)
  return buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
}

function storagePath(filename) {
  if (typeof filename !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:pdf|png|jpe?g|docx)$/.test(filename)) return null
  return path.join(uploadDirectory, filename)
}

export async function writeAttachment(file) {
  if (!file) throw httpError(400, 'Select a file to upload.')
  const extension = attachmentExtension(file.originalname, file.mimetype)
  const { buffer } = file
  if (buffer.length > maxAttachmentBytes) throw httpError(413, 'Attachments must be 5 MB or smaller.')
  if (!matchesSignature(buffer, extension)) throw httpError(415, 'The file content does not match its declared type.')

  await mkdir(uploadDirectory, { recursive: true, mode: 0o700 })
  const filename = randomUUID() + extension
  const handle = await open(storagePath(filename), 'wx', 0o600)
  try {
    try {
      await handle.writeFile(buffer)
    } finally {
      await handle.close()
    }
  } catch (error) {
    await removeAttachmentFile(filename).catch(() => console.error('Attachment cleanup failed for', filename))
    throw error
  }

  return {
    filename,
    metadata: {
      originalName: file.originalname,
      mimeType: types.get(extension),
      size: buffer.length,
      uploadedAt: new Date(),
    },
  }
}

export async function attachmentAvailable(filename, expectedSize) {
  const location = storagePath(filename)
  if (!location || expectedSize < 1 || expectedSize > maxAttachmentBytes) return false
  try {
    const stats = await lstat(location)
    return stats.isFile() && stats.size === expectedSize
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}

export async function readAttachment(filename, expectedSize) {
  if (!await attachmentAvailable(filename, expectedSize)) throw httpError(404, 'Attachment file is missing.')
  try {
    const handle = await open(storagePath(filename), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
    try {
      const stats = await handle.stat()
      if (!stats.isFile() || stats.size !== expectedSize) throw httpError(404, 'Attachment file is missing.')
      const data = Buffer.alloc(expectedSize + 1)
      let total = 0
      while (total < data.length) {
        const { bytesRead } = await handle.read(data, total, data.length - total)
        if (bytesRead === 0) break
        total += bytesRead
      }
      if (total !== expectedSize) throw httpError(404, 'Attachment file is missing.')
      return data.subarray(0, total)
    } finally {
      await handle.close()
    }
  } catch (error) {
    if (['ENOENT', 'ELOOP'].includes(error.code)) throw httpError(404, 'Attachment file is missing.')
    throw error
  }
}

export async function removeAttachmentFile(filename) {
  const location = storagePath(filename)
  if (!location) return
  try {
    await unlink(location)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

export async function cleanupAttachment(filename) {
  try {
    await removeAttachmentFile(filename)
    return null
  } catch (error) {
    console.error('Attachment cleanup failed:', filename, error.code)
    return 'The previous attachment file could not be removed from storage.'
  }
}
