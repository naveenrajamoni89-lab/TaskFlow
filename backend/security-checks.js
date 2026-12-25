import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import { createApp } from './app.js'
import { connectDatabase } from './config/db.js'
import User from './models/User.js'
import Project from './models/Project.js'
import Task from './models/Task.js'
import { generateToken, tokenOptions } from './utils/generateToken.js'
import { removeAttachmentFile } from './utils/taskAttachments.js'

dotenv.config({ path: fileURLToPath(new URL('.env', import.meta.url)), quiet: true })
const dbName = 'taskflow_p7_' + randomBytes(8).toString('hex')
const origin = 'http://localhost:5173'
const password = 'TaskFlow-' + randomBytes(20).toString('hex')
let server
let temporaryTask
let checks = 0

try {
  const uri = new URL(process.env.MONGODB_URI)
  uri.pathname = '/' + dbName
  await connectDatabase(uri.href)
  await Promise.all([User.init(), Project.init(), Task.init()])
  server = createApp(origin).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port + '/api'
  async function request(method, path, expected, { token, body, headers = {} } = {}) {
    if (token) headers.Authorization = 'Bearer ' + token
    if (body && Object.getPrototypeOf(body) === Object.prototype) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(body)
    }
    const response = await fetch(base + path, { method, headers, body })
    assert.equal(response.status, expected, method + ' ' + path + ' response status')
    checks++
    return response
  }
  async function json(method, path, expected, options) {
    const response = await request(method, path, expected, options)
    return response.json()
  }
  const health = await request('GET', '/health', 200)
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(health.headers.get('x-frame-options'), 'DENY')
  assert.match(health.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  assert.equal(health.headers.get('x-powered-by'), null)
  const preflight = await request('OPTIONS', '/tasks', 204, {
    headers: { Origin: origin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' },
  })
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin)
  const denied = await request('GET', '/health', 403, { headers: { Origin: 'https://other.example' } })
  assert.equal(denied.headers.get('access-control-allow-origin'), null)

  const [admin, manager, otherManager, outsider] = await User.create(
    ['admin', 'manager', 'otherManager', 'outsider'].map((name) => ({
      name, email: name.toLowerCase() + '@example.com', password,
      role: { otherManager: 'manager', outsider: 'employee' }[name] ?? name,
    })),
  )
  const adminToken = generateToken(admin.id)
  const managerToken = generateToken(manager.id)
  const otherManagerToken = generateToken(otherManager.id)
  const outsiderToken = generateToken(outsider.id)
  const registration = { name: 'Employee', email: 'employee@example.com', password }
  for (const role of ['admin', 'manager']) {
    await request('POST', '/auth/register', 400, { body: { ...registration, role } })
  }
  const { user: employee } = await json('POST', '/auth/register', 201, { body: registration })
  assert.equal(employee.role, 'employee')
  assert.equal('password' in employee, false)
  const saved = await User.findById(employee._id).select('+password')
  assert.notEqual(saved.password, password)
  assert.ok(await bcrypt.compare(password, saved.password))
  await request('POST', '/auth/register', 409, { body: { ...registration, email: registration.email.toUpperCase() } })
  await request('POST', '/auth/login', 400, { body: { email: { $ne: null }, password } })
  await request('POST', '/auth/login', 400, { body: { email: [registration.email], password } })
  await request('POST', '/auth/login', 401, { body: { email: 'unknown@example.com', password } })
  await request('POST', '/auth/login', 401, { body: { email: registration.email, password: 'wrong-password' } })
  const login = await json('POST', '/auth/login', 200, { body: registrationLogin() })
  assert.equal('password' in login.user, false)
  const employeeToken = login.token
  function registrationLogin() { return { email: registration.email, password } }
  const tokenClaims = { ...tokenOptions, subject: employee._id, algorithm: 'HS256' }
  const expired = jwt.sign({}, process.env.JWT_SECRET, { ...tokenClaims, expiresIn: -1 })
  const missingExpiry = jwt.sign({}, process.env.JWT_SECRET, tokenClaims)
  const wrongSignature = jwt.sign({}, password, { ...tokenClaims, expiresIn: '1h' })
  for (const token of [undefined, 'invalid-token', expired, missingExpiry, wrongSignature]) {
    await request('GET', '/auth/me', 401, { token })
  }
  assert.equal((await json('GET', '/auth/me', 200, { token: employeeToken })).user._id, employee._id)
  await request('GET', '/auth/me?extra=1', 400, { token: employeeToken })
  await request('GET', '/users', 403, { token: employeeToken })
  const directory = await json('GET', '/users', 200, { token: managerToken })
  assert.ok(directory.users.every((user) => user.role === 'employee' && !('password' in user)))
  await request('GET', '/users/' + admin.id, 404, { token: managerToken })
  await request('GET', '/users/' + employee._id, 200, { token: adminToken })
  await request('GET', '/users?extra=1', 400, { token: adminToken })
  await request('PUT', '/users/' + employee._id, 403, { token: employeeToken, body: { role: 'admin' } })
  await request('PUT', '/users/' + admin.id, 403, { token: adminToken, body: { role: 'manager' } })
  await request('PUT', '/users/' + admin.id, 403, { token: adminToken, body: { isActive: false } })
  await request('PUT', '/users/' + employee._id, 400, { token: adminToken, body: { password } })
  await request('PUT', '/users/' + employee._id, 200, { token: adminToken, body: { name: 'Updated Employee' } })

  const project = (await json('POST', '/projects', 201, {
    token: managerToken, body: { name: 'Security fixture', members: [employee._id] },
  })).project
  const other = (await json('POST', '/projects', 201, {
    token: adminToken, body: { name: 'Other project', manager: otherManager.id },
  })).project
  await request('GET', '/projects', 200, { token: employeeToken })
  await request('GET', '/projects/' + project._id, 200, { token: employeeToken })
  await request('GET', '/projects/' + other._id, 404, { token: employeeToken })
  await request('GET', '/projects/invalid', 400, { token: adminToken })
  await request('PUT', '/projects/' + project._id, 404, { token: otherManagerToken, body: { name: 'Rejected' } })
  await request('PUT', '/projects/' + project._id, 403, { token: managerToken, body: { manager: otherManager.id } })
  await request('PUT', '/projects/' + project._id, 400, { token: managerToken, body: { members: [{ id: employee._id }] } })
  await request('PUT', '/projects/' + project._id, 200, { token: managerToken, body: { status: 'active' } })
  const fields = { title: '＝2+2', description: 'A "quote", then\na line', project: project._id, assignedTo: employee._id }
  await request('POST', '/tasks', 400, { token: managerToken, body: { ...fields, assignedTo: outsider.id } })
  await request('POST', '/tasks', 403, { token: employeeToken, body: fields })
  const task = (await json('POST', '/tasks', 201, { token: managerToken, body: fields })).task
  temporaryTask = task._id
  const taskPath = '/tasks/' + task._id
  await request('GET', taskPath, 200, { token: employeeToken })
  for (const token of [otherManagerToken, outsiderToken]) {
    await request('GET', taskPath, 404, { token })
    await request('GET', taskPath + '/attachment', 404, { token })
    await request('GET', taskPath + '/attachment/download', 404, { token })
    await request('DELETE', taskPath + '/attachment', 404, { token })
  }
  await request('GET', '/tasks/invalid', 400, { token: employeeToken })
  await request('PUT', taskPath, 403, { token: employeeToken, body: { priority: 'high' } })
  await request('PUT', taskPath, 400, { token: employeeToken, body: { createdBy: outsider.id } })
  await request('PUT', taskPath, 400, { token: managerToken, body: { attachment: 'private.pdf' } })
  await request('PUT', taskPath, 400, { token: managerToken, body: { status: { $ne: null } } })
  await request('PUT', taskPath, 200, { token: employeeToken, body: { status: 'completed' } })
  await request('PUT', '/projects/' + project._id, 409, { token: managerToken, body: { members: [] } })
  await request('GET', '/tasks?status%5B%24ne%5D=completed', 400, { token: adminToken })
  for (const filter of ['sort=unknown', 'page=0', 'limit=101', 'priority=low&priority=high']) {
    await request('GET', '/tasks?' + filter, 400, { token: adminToken })
  }
  const mine = await json('GET', '/tasks/my-tasks?status=completed&search=quote', 200, { token: employeeToken })
  assert.deepEqual(mine.tasks.map(({ _id }) => _id), [task._id])

  function attachment(bytes, name = 'review.pdf', type = 'application/pdf') {
    const form = new FormData()
    form.append('attachment', new Blob([bytes], { type }), name)
    return form
  }
  const pdf = Buffer.from('%PDF-1.4\n%%EOF\n')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=', 'base64')
  await request('POST', taskPath + '/attachment', 404, { token: outsiderToken, body: attachment(pdf) })
  await request('POST', taskPath + '/attachment', 415, { token: employeeToken, body: attachment(Buffer.from('plain text')) })
  await request('POST', taskPath + '/attachment', 413, { token: employeeToken, body: attachment(Buffer.alloc(5 * 1024 * 1024 + 1)) })
  await request('POST', taskPath + '/attachment', 201, { token: employeeToken, body: attachment(pdf) })
  await request('POST', taskPath + '/attachment', 200, { token: managerToken, body: attachment(png, 'review.png', 'image/png') })
  const meta = await json('GET', taskPath + '/attachment', 200, { token: adminToken })
  assert.equal(meta.attachment.originalName, 'review.png')
  const file = await request('GET', taskPath + '/attachment/download', 200, { token: employeeToken })
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), png)
  assert.match(file.headers.get('content-disposition'), /^attachment/)
  await request('DELETE', taskPath + '/attachment', 204, { token: employeeToken })
  await request('GET', taskPath + '/attachment/download', 404, { token: employeeToken })
  const csv = await (await request('GET', '/tasks/export', 200, { token: employeeToken })).text()
  assert.ok(csv.includes(`"'＝2+2"`) && csv.includes('"A ""quote"", then\na line"'))
  assert.ok(!(await (await request('GET', '/tasks/export', 200, { token: otherManagerToken })).text()).includes(task._id))
  for (const [token, total] of [[adminToken, 1], [managerToken, 1], [employeeToken, 1], [outsiderToken, 0], [otherManagerToken, 0]]) {
    const { report } = await json('GET', '/reports/overview', 200, { token })
    assert.equal(report.metrics.totalTasks, total)
  }
  await request('GET', '/reports/overview?project=bad', 400, { token: adminToken })
  await request('DELETE', taskPath, 204, { token: managerToken })
  await request('DELETE', '/projects/' + project._id, 204, { token: managerToken })
  await request('DELETE', '/projects/' + other._id, 204, { token: adminToken })
  await request('DELETE', '/users/' + employee._id, 204, { token: adminToken })
  await request('GET', '/tasks', 401, { token: employeeToken })
  await request('POST', '/auth/login', 401, { body: registrationLogin() })
  await User.deleteOne({ _id: outsider.id })
  await request('GET', '/tasks', 401, { token: outsiderToken })

  const jsonHeaders = { 'Content-Type': 'application/json' }
  await request('POST', '/auth/register', 400, { headers: { ...jsonHeaders }, body: '{' })
  await request('POST', '/auth/register', 400, { headers: { ...jsonHeaders }, body: '[]' })
  await request('POST', '/auth/register', 413, { headers: { ...jsonHeaders }, body: JSON.stringify({ name: 'x'.repeat(70000) }) })
  await request('POST', '/auth/register', 415, { headers: { ...jsonHeaders, 'Content-Encoding': 'gzip' }, body: '{}' })
  let throttled = false
  for (let index = 0; index < 35; index++) {
    const response = await fetch(base + '/auth/login', { method: 'POST', headers: jsonHeaders, body: '{}' })
    if (response.status === 429) {
      assert.ok(Number(response.headers.get('retry-after')) > 0)
      throttled = true
      break
    }
    assert.equal(response.status, 400)
  }
  assert.ok(throttled)
  console.log(checks + ' HTTP status checks passed, plus throttling, data integrity, security headers, and response assertions.')
} finally {
  server?.close()
  if (mongoose.connection.db?.databaseName === dbName) {
    if (temporaryTask) await removeAttachmentFile((await Task.findById(temporaryTask))?.attachment)
    await mongoose.connection.dropDatabase()
    console.log('Removed the disposable Atlas database.')
  }
  await mongoose.disconnect()
}
