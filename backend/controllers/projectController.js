import Project from '../models/Project.js'
import Task from '../models/Task.js'
import User from '../models/User.js'
import { httpError } from '../middleware/errorMiddleware.js'

export function visibleProjects(user) {
  if (user.role === 'manager') return { manager: user._id }
  if (user.role === 'employee') return { members: user._id }
  return {}
}

async function findProject(request) {
  const project = await Project.findOne({ ...visibleProjects(request.user), _id: request.input.id })
  if (!project) throw httpError(404, 'Project not found.')
  return project
}

async function validateProject(project) {
  if (project.startDate && project.deadline && project.startDate > project.deadline) {
    throw httpError(400, 'Project deadline must be on or after the start date.')
  }
  if (project.isModified('manager') &&
      !await User.exists({ _id: project.manager, role: 'manager', isActive: true })) {
    throw httpError(400, 'Select an active manager.')
  }
  if (project.isModified('members') && project.members.length) {
    const members = project.members.map(String)
    if (new Set(members).size !== members.length) throw httpError(400, 'Project members must be unique.')
    const count = await User.countDocuments({ _id: { $in: members }, role: 'employee', isActive: true })
    if (count !== members.length) throw httpError(400, 'Project members must be active employees.')
  }
}

export async function listProjects(request, response) {
  response.json({ projects: await Project.find(visibleProjects(request.user)).sort({ createdAt: -1, _id: -1 }) })
}

export async function getProject(request, response) {
  const project = await findProject(request)
  const people = await User.find({ _id: { $in: [project.manager, ...project.members] } })
    .select('name isActive')
  const byId = new Map(people.map((person) => [person.id, person]))
  response.json({
    project: {
      ...project.toJSON(),
      managerProfile: byId.get(String(project.manager)) ?? null,
      memberProfiles: project.members.map((id) => byId.get(String(id))).filter(Boolean),
    },
  })
}

export async function createProject(request, response) {
  const { manager, ...fields } = request.input
  if (request.user.role === 'manager' && manager && !request.user._id.equals(manager)) {
    throw httpError(403, 'Managers can only create projects they own.')
  }
  const owner = request.user.role === 'admin' ? manager : request.user.id
  if (!owner) throw httpError(400, 'Select a project manager.')
  const project = new Project({ ...fields, manager: owner })
  await validateProject(project)
  await project.save()
  response.status(201).json({ project })
}

export async function updateProject(request, response) {
  const project = await findProject(request)
  const { id, ...changes } = request.input
  if (!Object.keys(changes).length) throw httpError(400, 'Supply at least one project field.')
  if (changes.manager && request.user.role !== 'admin') {
    throw httpError(403, 'Only admins can change a project manager.')
  }
  const previousMembers = project.members.map(String)
  const previousManager = project.manager
  project.set(changes)
  await validateProject(project)
  if (project.isModified('manager') && await Task.exists({ project: project.id, assignedTo: previousManager })) {
    throw httpError(409, 'Reassign the current manager’s tasks before transferring the project.')
  }
  if (changes.members) {
    const currentMembers = new Set(project.members.map(String))
    const removedMembers = previousMembers.filter((member) => !currentMembers.has(member))
    if (removedMembers.length && await Task.exists({ project: project.id, assignedTo: { $in: removedMembers } })) {
      throw httpError(409, 'Reassign tasks before removing their assignees from the project.')
    }
  }
  await project.save()
  response.json({ project })
}

export async function deleteProject(request, response) {
  const project = await findProject(request)
  if (await Task.exists({ project: project.id })) {
    throw httpError(409, 'Delete the project’s tasks before deleting the project.')
  }
  const result = await Project.deleteOne({ _id: project.id, __v: project.__v })
  if (!result.deletedCount) throw httpError(409, 'This project changed. Reload it and try again.')
  response.sendStatus(204)
}
