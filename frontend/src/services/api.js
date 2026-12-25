import axios from 'axios'

export const sessionKey = 'taskflow.token'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  timeout: 10000,
})

api.interceptors.request.use((config) => {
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
  const data = error.response?.data
  const details = Array.isArray(data?.details) ? data.details
    .filter((item) => item && typeof item.message === 'string')
    .map(({ field, message }) => [typeof field === 'string' && field, message].filter(Boolean).join(' · '))
    .join(' ') : ''
  return details || (typeof data?.message === 'string' && data.message) ||
    (error.response ? 'The request could not be completed.' : 'Unable to reach TaskFlow. Check your connection and try again.')
}
