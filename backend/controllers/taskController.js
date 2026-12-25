import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import Project from '../models/Project.js'
import mongoose from 'mongoose'
import Task from '../models/Task.js'
import User from '../models/User.js'
import { httpError } from '../middleware/errorMiddleware.js'
import { cleanupAttachment } from '../utils/taskAttachments.js'
import { createCsvTransform } from '../utils/csv.js'

const taskColumns = [
  'Task ID', 'Task Title', 'Description', 'Project Name', 'Assigned Employee',
  'Created By', 'Priority', 'Status', 'Deadline', 'Created Date',
]

export async function taskScope(user, ownOnly = false) {
  if (user.role === 'admin') return ownOnly ? { assignedTo: user._id } : {}
  if (user.role === 'employee') return { assignedTo: user._id }

  const projects = await Project.find({ manager: user.id }).distinct('_id')
  const scope = { project: { $in: projects } }
  if (ownOnly) scope.assignedTo = user._id
  return scope
}

export async function findTask(request) {
  const task = await Task.findOne({ ...await taskScope(request.user), _id: request.input.id })
  if (!task) throw httpError(404, 'Task not found.')
  return task
}

async function lockProjectForAssignment(user, projectId, assigneeId, session) {
  const scope = user.role === 'manager' ? { manager: user.id } : {}
  const project = await Project.findOneAndUpdate(
    { ...scope, _id: projectId },
    { $inc: { __v: 1 } },
    { session, timestamps: false },
  )
  if (!project) throw httpError(404, 'Project not found.')

  const assignee = await User.findOne({ _id: assigneeId, isActive: true }).session(session)
  if (!assignee) throw httpError(400, 'Select an active assignee.')
  const member = assignee.role === 'employee' && project.members.some((id) => id.equals(assignee._id))
  const owner = assignee.role === 'manager' && project.manager.equals(assignee._id)
  if (!member && !owner) throw httpError(400, 'Assign the task to a project member or its manager.')
}

async function taskQuery(user, input, ownOnly) {
  const { project, assignedTo, status, priority, search } = input
  const scope = await taskScope(user, ownOnly)
  const filters = {}
  if (project) filters.project = new mongoose.Types.ObjectId(project)
  if (assignedTo) filters.assignedTo = new mongoose.Types.ObjectId(assignedTo)
  if (status) filters.status = status
  if (priority) filters.priority = priority
  if (search) {
    const literal = new RegExp(RegExp.escape(search), 'i')
    filters.$or = [{ title: literal }, { description: literal }]
  }
  return { $and: [scope, filters] }
}

async function fetchTasks(request, response, ownOnly) {
  const { page = 1, limit = 20, sort = 'createdAt', order = 'desc' } = request.input
  const query = await taskQuery(request.user, request.input, ownOnly)
  const direction = order === 'asc' ? 1 : -1
  const [tasks, total] = await Promise.all([
    Task.find(query).sort({ [sort]: direction, _id: direction }).skip((page - 1) * limit).limit(limit),
    Task.countDocuments(query),
  ])
  response.json({ tasks, pagination: { page, limit, total, pages: Math.ceil(total / limit) } })
}

function lookupName(model, localField, as) {
  return { $lookup: {
    from: model.collection.name, localField, foreignField: '_id',
    pipeline: [{ $project: { _id: 0, name: 1 } }], as,
  } }
}

async function* readTasks(cursor, firstTask) {
  let task = firstTask
  while (task !== null) {
    yield task
    try {
      task = await cursor.next()
    } catch (error) {
      // Close before pipeline destroys the HTTP response and triggers the abort signal.
      await closeExportCursor(cursor)
      throw error
    }
  }
}

async function closeExportCursor(cursor) {
  await cursor.close().catch((error) => console.error('Could not close task export cursor:', error.name))
}

function taskCsvRow(task) {
  return [
    task._id, task.title, task.description, task.projectName[0]?.name, task.assigneeName[0]?.name,
    task.creatorName[0]?.name, task.priority, task.status,
    task.deadline?.toISOString().slice(0, 10), task.createdAt?.toISOString(),
  ]
}

export async function exportTasks(request, response) {
  const controller = new AbortController()
  const { signal } = controller
  const stop = () => { if (!response.writableFinished) controller.abort() }
  response.once('close', stop)
  let cursor

  try {
    const query = await taskQuery(request.user, request.input)
    if (signal.aborted || response.destroyed) return
    cursor = Task.collection.aggregate([
      { $match: query },
      { $project: {
        title: 1, description: 1, project: 1, assignedTo: 1, createdBy: 1,
        priority: 1, status: 1, deadline: 1, createdAt: 1,
      } },
      lookupName(Project, 'project', 'projectName'),
      lookupName(User, 'assignedTo', 'assigneeName'),
      lookupName(User, 'createdBy', 'creatorName'),
    ], { batchSize: 100, signal })

    // Fetch one row before sending CSV headers so initial database errors can return JSON.
    const firstTask = await cursor.next()
    if (signal.aborted || response.destroyed) return
    response.attachment('taskflow-tasks.csv')
    response.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    await pipeline(
      Readable.from(readTasks(cursor, firstTask), { highWaterMark: 1 }),
      createCsvTransform(taskColumns, taskCsvRow),
      response,
      { signal },
    )
  } catch (error) {
    if (signal.aborted && (error === signal.reason || ['ABORT_ERR', 'ERR_STREAM_PREMATURE_CLOSE'].includes(error.code))) return
    if (!response.headersSent && !response.destroyed) throw error
    console.error('Task CSV export ended early:', error.name)
  } finally {
    response.off('close', stop)
    if (cursor) await closeExportCursor(cursor)
  }
}

export async function listTasks(request, response) {
  await fetchTasks(request, response, false)
}

export async function listMyTasks(request, response) {
  await fetchTasks(request, response, true)
}

export async function getTask(request, response) {
  response.json({ task: await findTask(request) })
}

export async function createTask(request, response) {
  const { project, assignedTo } = request.input
  const task = await mongoose.connection.transaction(async (session) => {
    // Serialize assignment with project membership changes and deletion.
    await lockProjectForAssignment(request.user, project, assignedTo, session)
    return new Task({ ...request.input, createdBy: request.user.id }).save({ session })
  })
  response.status(201).json({ task })
}

export async function updateTask(request, response) {
  const task = await findTask(request)
  const { id, ...changes } = request.input
  if (!Object.keys(changes).length) throw httpError(400, 'Supply at least one task field.')
  if (request.user.role === 'employee' && Object.keys(changes).some((field) => field !== 'status')) {
    throw httpError(403, 'Employees can only update the status of their tasks.')
  }
  task.set(changes)
  if (changes.assignedTo) {
    await mongoose.connection.transaction(async (session) => {
      await lockProjectForAssignment(request.user, task.project, changes.assignedTo, session)
      await task.save({ session })
    })
  } else {
    await task.save()
  }
  response.json({ task })
}

export async function deleteTask(request, response) {
  const task = await findTask(request)
  const result = await Task.deleteOne({ _id: task.id, __v: task.__v })
  if (!result.deletedCount) throw httpError(409, 'This task changed. Reload it and try again.')
  const warning = await cleanupAttachment(task.attachment)
  if (warning) return response.json({ warning })
  response.sendStatus(204)
}
