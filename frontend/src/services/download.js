import { api } from './api.js'

export async function downloadFile(path, filename, options) {
  let data
  try {
    ({ data } = await api.get(path, { ...options, responseType: 'blob' }))
  } catch (error) {
    if (error.response?.data instanceof Blob) {
      error.response.data = await error.response.data.text().then(JSON.parse).catch(() => null)
    }
    throw error
  }

  const url = URL.createObjectURL(data)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
