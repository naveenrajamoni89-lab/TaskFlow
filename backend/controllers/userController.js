import Project from '../models/Project.js'
import User from '../models/User.js'
import { httpError } from '../middleware/errorMiddleware.js'

export async function listUsers(request, response) {
  const filter = request.user.role === 'manager' ? { role: 'employee', isActive: true } : {}
  response.json({ users: await User.find(filter).sort({ name: 1, _id: 1 }) })
}

export async function getUser(request, response) {
  const filter = { _id: request.input.id }
  if (request.user.role === 'manager') Object.assign(filter, { role: 'employee', isActive: true })
  const user = await User.findOne(filter)
  if (!user) throw httpError(404, 'User not found.')
  response.json({ user })
}

async function checkAccountChange(request, user, { role = user.role, isActive = user.isActive }) {
  if (request.user.id === user.id && (role !== 'admin' || !isActive)) {
    throw httpError(409, 'You cannot deactivate or demote your own admin account.')
  }
  if ((role !== 'manager' || !isActive) && user.role === 'manager' &&
      await Project.exists({ manager: user.id })) {
    throw httpError(409, 'Transfer this manager’s projects before changing their access.')
  }
  if (user.role === 'employee' && role !== 'employee' && await Project.exists({ members: user.id })) {
    throw httpError(409, 'Remove this employee from their projects before changing their role.')
  }
}

export async function updateUser(request, response) {
  const { id, ...changes } = request.input
  const user = await User.findById(id)
  if (!user) throw httpError(404, 'User not found.')
  if (!Object.keys(changes).length) throw httpError(400, 'Supply at least one account field.')
  if (request.user.id === user.id && ('role' in changes || 'isActive' in changes)) {
    throw httpError(403, 'You cannot change your own role or account status.')
  }
  await checkAccountChange(request, user, changes)
  user.set(changes)
  await user.save()
  response.json({ user })
}

export async function deleteUser(request, response) {
  const user = await User.findById(request.input.id)
  if (!user) throw httpError(404, 'User not found.')
  await checkAccountChange(request, user, { isActive: false })
  user.isActive = false
  await user.save()
  response.sendStatus(204)
}
