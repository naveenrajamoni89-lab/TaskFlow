import dotenv from 'dotenv'
import mongoose from 'mongoose'
import { fileURLToPath } from 'node:url'
import { connectDatabase } from './config/db.js'

function summarizePlan(explanation) {
  const stages = new Set()
  const indexes = new Set()
  function visit(plan) {
    if (!plan || typeof plan !== 'object') return
    if (plan.stage) stages.add(plan.stage)
    if (plan.indexName) indexes.add(plan.indexName)
    for (const child of Object.values(plan)) visit(child)
  }
  const { winningPlan } = explanation.queryPlanner
  visit(winningPlan.queryPlan ?? winningPlan)
  const { nReturned, totalDocsExamined, totalKeysExamined, executionTimeMillis } = explanation.executionStats
  return { stages: [...stages], indexes: [...indexes], nReturned, totalDocsExamined, totalKeysExamined, executionTimeMillis }
}

export async function explainTaskQueries(tasks, now = new Date()) {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const recent = await tasks.find({}).sort({ createdAt: -1, _id: -1 }).limit(5).explain('executionStats')
  const overdue = await tasks.find({
    status: { $in: ['pending', 'in-progress'] },
    deadline: { $lt: today },
  }).explain('executionStats')
  return { recentTasks: summarizePlan(recent), overdueMatch: summarizePlan(overdue) }
}

if (import.meta.main) {
  dotenv.config({ path: fileURLToPath(new URL('.env', import.meta.url)), quiet: true })
  try {
    if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI before running this script.')
    await connectDatabase(process.env.MONGODB_URI)
    console.log(JSON.stringify(await explainTaskQueries(mongoose.connection.db.collection('tasks')), null, 2))
  } catch (error) {
    console.error('Could not explain task queries:', error.name === 'Error' ? error.message : error.name)
    process.exitCode = 1
  } finally {
    await mongoose.disconnect()
  }
}
