import mongoose from 'mongoose'
import Project from '../models/Project.js'
import Task from '../models/Task.js'
import User from '../models/User.js'
import { visibleProjects } from './projectController.js'
import { taskScope } from './taskController.js'

const recentOrder = { createdAt: -1, _id: -1 }
const openStatuses = ['pending', 'in-progress']

function monthlyCounts(start, today) {
  return [
    { $match: { createdAt: { $gte: start, $lte: today } } },
    { $group: {
      _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: 'UTC' } },
      count: { $sum: 1 },
    } },
    { $sort: { _id: 1 } },
  ]
}

function groupCounts(field) {
  return [{ $group: { _id: '$' + field, count: { $sum: 1 } } }]
}

function employeeWorkload() {
  return [
    { $group: {
      _id: '$assignedTo',
      total: { $sum: 1 },
      completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
    } },
    { $lookup: {
      from: User.collection.name,
      localField: '_id',
      foreignField: '_id',
      pipeline: [{ $match: { role: 'employee' } }, { $project: { _id: 0, name: 1 } }],
      as: 'employee',
    } },
    { $unwind: '$employee' },
    { $sort: { total: -1, 'employee.name': 1, _id: 1 } },
    { $limit: 20 },
    { $project: { name: '$employee.name', total: 1, completed: 1 } },
  ]
}

function projectProgress(scope) {
  return [
    { $sort: recentOrder },
    { $limit: 12 },
    { $lookup: {
      from: Task.collection.name,
      localField: '_id',
      foreignField: 'project',
      pipeline: [
        { $match: scope },
        { $group: {
          _id: null,
          total: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
        } },
      ],
      as: 'progress',
    } },
    { $set: {
      total: { $ifNull: [{ $arrayElemAt: ['$progress.total', 0] }, 0] },
      completed: { $ifNull: [{ $arrayElemAt: ['$progress.completed', 0] }, 0] },
    } },
    { $project: {
      name: 1, status: 1, deadline: 1, total: 1, completed: 1,
      percent: { $cond: [
        { $gt: ['$total', 0] },
        { $round: [{ $multiply: [{ $divide: ['$completed', '$total'] }, 100] }, 0] },
        0,
      ] },
    } },
  ]
}

function taskPreview(projectMatch) {
  return [
    { $project: { title: 1, status: 1, priority: 1, deadline: 1, project: 1 } },
    { $lookup: {
      from: Project.collection.name,
      localField: 'project',
      foreignField: '_id',
      pipeline: [{ $match: projectMatch }, { $project: { _id: 0, name: 1 } }],
      as: 'projectInfo',
    } },
    { $project: {
      title: 1, status: 1, priority: 1, deadline: 1,
      projectName: { $ifNull: [{ $arrayElemAt: ['$projectInfo.name', 0] }, null] },
    } },
  ]
}

function countMap(groups) {
  return Object.fromEntries(groups.map(({ _id, count }) => [_id, count]))
}

export async function getOverview(request, response) {
  const { project } = request.input
  const scope = await taskScope(request.user)
  const projectId = project ? new mongoose.Types.ObjectId(project) : null
  const taskMatch = projectId ? { $and: [scope, { project: projectId }] } : scope
  const projectMatch = { ...visibleProjects(request.user), ...(projectId && { _id: projectId }) }
  const now = new Date()
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1))

  const [[tasks], [projects], [overdue], recentTasks] = await Promise.all([
    Task.aggregate([
      { $match: taskMatch },
      { $project: { status: 1, priority: 1, assignedTo: 1, createdAt: 1 } },
      { $facet: {
        total: [{ $count: 'count' }],
        statuses: groupCounts('status'),
        priorities: groupCounts('priority'),
        activity: monthlyCounts(start, now),
        workload: employeeWorkload(),
      } },
    ]),
    Project.aggregate([
      { $match: projectMatch },
      { $project: { name: 1, status: 1, deadline: 1, createdAt: 1 } },
      { $facet: {
        total: [{ $count: 'count' }],
        statuses: groupCounts('status'),
        activity: monthlyCounts(start, now),
        progress: projectProgress(taskMatch),
      } },
    ]),
    Task.aggregate([
      { $match: { $and: [taskMatch, { status: { $in: openStatuses }, deadline: { $lt: today } }] } },
      { $project: { title: 1, status: 1, priority: 1, deadline: 1, project: 1 } },
      { $facet: {
        total: [{ $count: 'count' }],
        items: [{ $sort: { deadline: 1, _id: 1 } }, { $limit: 5 }, ...taskPreview(projectMatch)],
      } },
    ]),
    Task.aggregate([
      { $match: taskMatch },
      { $sort: recentOrder },
      { $limit: 5 },
      ...taskPreview(projectMatch),
    ]),
  ])

  const taskStatuses = countMap(tasks.statuses)
  const projectStatuses = countMap(projects.statuses)
  const taskMonths = countMap(tasks.activity)
  const projectMonths = countMap(projects.activity)
  const totalTasks = tasks.total[0]?.count ?? 0
  const completedTasks = taskStatuses.completed ?? 0

  response.set('Cache-Control', 'private, no-store')
  response.json({ report: {
    metrics: {
      totalProjects: projects.total[0]?.count ?? 0,
      activeProjects: projectStatuses.active ?? 0,
      totalTasks,
      pendingTasks: taskStatuses.pending ?? 0,
      completedTasks,
      overdueTasks: overdue.total[0]?.count ?? 0,
      completionPercent: totalTasks ? Math.round(completedTasks / totalTasks * 100) : 0,
    },
    taskStatuses,
    projectStatuses,
    priorities: countMap(tasks.priorities),
    activity: Array.from({ length: 6 }, (_, index) => {
      const month = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + index, 1)).toISOString().slice(0, 7)
      return { month, tasks: taskMonths[month] ?? 0, projects: projectMonths[month] ?? 0 }
    }),
    projectProgress: projects.progress,
    workload: tasks.workload,
    recentTasks,
    overdueTasks: overdue.items,
  } })
}
