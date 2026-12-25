import axios from 'axios'

export const sessionKey = 'taskflow.token'
const pagesBuild = import.meta.env.MODE === 'pages'
const configuredUrl = import.meta.env.VITE_API_URL?.trim()
export const apiUnavailable = pagesBuild && !configuredUrl?.startsWith('https://')

export const api = axios.create({
  baseURL: configuredUrl || (pagesBuild ? undefined : 'http://localhost:5000/api'),
  timeout: 10000,
})

api.interceptors.request.use((config) => {
  if (apiUnavailable) throw Object.assign(new Error('The hosted TaskFlow API has not been configured.'), { code: 'TASKFLOW_API_UNAVAILABLE' })
  const token = localStorage.getItem(sessionKey)
  if (token && !config.publicRequest) config.headers.Authorization = 'Bearer ' + token
  return config
})

api.interceptors.response.use(undefined, (error) => {
  const token = localStorage.getItem(sessionKey)
  if (token && error.config?.headers?.Authorization === 'Bearer ' + token) {
    if (error.response?.status === 401) {
      localStorage.removeItem(sessionKey)
      window.dispatchEvent(new Event('taskflow:expired'))
    } else if (error.response?.status === 403 && error.config?.url !== '/auth/me') {
      window.dispatchEvent(new Event('taskflow:refresh-account'))
    }
  }
  return Promise.reject(error)
})

export function errorMessage(error) {
  if (error.code === 'TASKFLOW_API_UNAVAILABLE') return error.message
  const data = error.response?.data
  const details = Array.isArray(data?.details) ? data.details
    .filter((item) => item && typeof item.message === 'string')
    .map(({ field, message }) => [typeof field === 'string' && field, message].filter(Boolean).join(' · '))
    .join(' ') : ''
  return details || (typeof data?.message === 'string' && data.message) ||
    (error.response ? 'The request could not be completed.' : 'Unable to reach TaskFlow. Check your connection and try again.')
}
