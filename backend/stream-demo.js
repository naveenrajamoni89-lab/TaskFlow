import { createWriteStream } from 'node:fs'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createCsvTransform } from './utils/csv.js'

const output = process.argv[2] ?? 'stream-demo.csv'
const rows = [
  ['Write a brief', 'pending', 'Discuss scope, budget, and deadlines.'],
  ['Review the draft', 'completed', 'The team said "approved".\nReady to share.'],
]

try {
  await pipeline(
    Readable.from(rows),
    createCsvTransform(['Task', 'Status', 'Notes'], (row) => row),
    createWriteStream(output, { flags: 'wx' }),
  )
  console.log('CSV written to ' + output)
} catch (error) {
  console.error(error.code === 'EEXIST' ? 'Output already exists. Choose a new filename.' : 'CSV write failed: ' + error.message)
  process.exitCode = 1
}
