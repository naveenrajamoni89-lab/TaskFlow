import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { connectDatabase } from './config/db.js'
import User from './models/User.js'
import Task from './models/Task.js'

dotenv.config({ path: fileURLToPath(new URL('.env', import.meta.url)), quiet: true })

const {
  PORT = '5000',
  CLIENT_ORIGIN = 'http://localhost:5173',
  MONGODB_URI = '',
} = process.env

const port = Number(PORT)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('PORT must be an integer between 1 and 65535.')
  process.exit(1)
}

async function start() {
  if (MONGODB_URI.trim()) {
    if (Buffer.byteLength(process.env.JWT_SECRET ?? '', 'utf8') < 32) {
      console.error('Set JWT_SECRET to a random secret of at least 32 bytes.')
      process.exitCode = 1
      return
    }
    try {
      await connectDatabase(MONGODB_URI.trim())
      await Promise.all([User.init(), Task.init()])
      console.info('MongoDB connected.')
    } catch (error) {
      console.error(`MongoDB connection failed (${error.name}). Check MONGODB_URI, database credentials, and Atlas network access.`)
      process.exit(1)
    }
  } else {
    console.warn('MONGODB_URI is empty. Starting the health API without MongoDB.')
  }

  createApp(CLIENT_ORIGIN).listen(port, () => {
    console.info(`TaskFlow API listening at http://localhost:${port}`)
  }).on('error', (error) => {
    console.error(`Could not start the API on port ${port} (${error.code}).`)
    process.exit(1)
  })
}

await start()
