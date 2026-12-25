import { api } from './api.js'
import { downloadFile } from './download.js'

export async function signIn(fields) {
  return (await api.post('/auth/login', fields, { publicRequest: true })).data
}

export async function register(fields) {
  return (await api.post('/auth/register', fields, { publicRequest: true })).data.user
}

export async function currentUser(signal) {
  return (await api.get('/auth/me', { signal })).data.user
}

export async function getProjects(signal) {
  return (await api.get('/projects', { signal })).data.projects
}

export async function getProject(id, signal) {
  return (await api.get('/projects/' + id, { signal })).data.project
}

export async function saveProject(id, fields) {
  const result = id ? await api.put('/projects/' + id, fields) : await api.post('/projects', fields)
  return result.data.project
}

export async function deleteProject(id) {
  await api.delete('/projects/' + id)
}

export async function getTasks(params, { mine = false, signal } = {}) {
  return (await api.get(mine ? '/tasks/my-tasks' : '/tasks', { params: taskParams(params), signal })).data
}

function taskParams(params) {
  return Object.fromEntries(Object.entries(params).filter(([, value]) => value !== ''))
}

export async function exportTasks(params, signal) {
  await downloadFile('/tasks/export', 'taskflow-tasks.csv', { params: taskParams(params), signal, timeout: 0 })
}

export async function getAllTasks(params = {}, options = {}) {
  const first = await getTasks({ ...params, page: 1, limit: 100 }, options)
  const tasks = [...first.tasks]
  for (let page = 2; page <= first.pagination.pages; page += 1) {
    const next = await getTasks({ ...params, page, limit: 100 }, options)
    tasks.push(...next.tasks)
  }
  return tasks
}

export async function getTask(id, signal) {
  return (await api.get('/tasks/' + id, { signal })).data.task
}

export async function saveTask(id, fields) {
  const result = id ? await api.put('/tasks/' + id, fields) : await api.post('/tasks', fields)
  return result.data.task
}

export async function deleteTask(id) {
  return (await api.delete('/tasks/' + id)).data
}

export async function getUsers(signal) {
  return (await api.get('/users', { signal })).data.users
}

export async function getUser(id, signal) {
  return (await api.get('/users/' + id, { signal })).data.user
}

export async function saveUser(id, fields) {
  return (await api.put('/users/' + id, fields)).data.user
}

export async function deactivateUser(id) {
  await api.delete('/users/' + id)
}

export async function getOverview(signal) {
  return (await api.get('/reports/overview', { signal })).data.report
}
