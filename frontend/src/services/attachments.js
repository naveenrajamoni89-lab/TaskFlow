import { api } from './api.js'
import { downloadFile } from './download.js'

const route = (taskId) => '/tasks/' + taskId + '/attachment'

export async function getAttachment(taskId, signal) {
  return (await api.get(route(taskId), { signal })).data.attachment
}

export async function uploadAttachment(taskId, file, onUploadProgress) {
  const form = new FormData()
  form.append('attachment', file)
  return (await api.post(route(taskId), form, { onUploadProgress, timeout: 60000 })).data
}

export async function deleteAttachment(taskId) {
  return (await api.delete(route(taskId))).data
}

export async function downloadAttachment(taskId, filename) {
  await downloadFile(route(taskId) + '/download', filename, { timeout: 60000 })
}
