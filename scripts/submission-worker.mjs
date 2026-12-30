import process from 'node:process'

function parsePositiveInt(raw, fallback, max) {
  if (raw === undefined || raw.trim() === '') return fallback
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed < 1) return fallback
  return Math.min(parsed, max)
}

const baseUrl = (process.env.WORKER_BASE_URL || 'http://localhost:3456').replace(/\/$/, '')
const workerToken = process.env.INTERNAL_WORKER_TOKEN || ''
const batchSize = parsePositiveInt(process.env.WORKER_BATCH_SIZE, 25, 50)
const idleMs = parsePositiveInt(process.env.WORKER_IDLE_MS, 250, 60_000)
const errorMs = parsePositiveInt(process.env.WORKER_ERROR_MS, 1000, 60_000)
const FETCH_TIMEOUT_MS = 30_000
const MAX_ERROR_BODY_LENGTH = 200

if (!workerToken) {
  throw new Error('INTERNAL_WORKER_TOKEN wajib diisi untuk submission worker')
}

let stopping = false
let sleepTimer = null
let sleepResolve = null

function requestShutdown(signal) {
  if (stopping) return
  stopping = true
  console.log(`[submission-worker] received ${signal}, shutting down after current batch`)
  if (sleepTimer) {
    clearTimeout(sleepTimer)
    sleepTimer = null
  }
  if (sleepResolve) {
    const resolve = sleepResolve
    sleepResolve = null
    resolve()
  }
}

process.on('SIGTERM', () => requestShutdown('SIGTERM'))
process.on('SIGINT', () => requestShutdown('SIGINT'))

function sleep(ms) {
  if (stopping) return Promise.resolve()
  return new Promise((resolve) => {
    sleepResolve = resolve
    sleepTimer = setTimeout(() => {
      sleepTimer = null
      sleepResolve = null
      resolve()
    }, ms)
  })
}

async function processBatch() {
  const response = await fetch(`${baseUrl}/api/internal/submission-jobs/process?batch=${batchSize}`, {
    method: 'POST',
    headers: {
      'x-worker-token': workerToken,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })

  if (!response.ok) {
    const body = (await response.text()).slice(0, MAX_ERROR_BODY_LENGTH)
    throw new Error(`Worker process route failed: ${response.status} ${body}`)
  }

  const payload = await response.json()
  return Number(payload.processed || 0)
}

async function processFileJobsBatch() {
  const response = await fetch(`${baseUrl}/api/internal/file-jobs/process?batch=${batchSize}`, {
    method: 'POST',
    headers: {
      'x-worker-token': workerToken,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })

  if (!response.ok) {
    const body = (await response.text()).slice(0, MAX_ERROR_BODY_LENGTH)
    throw new Error(`Worker file-jobs process route failed: ${response.status} ${body}`)
  }

  const payload = await response.json()
  return Number(payload.synced || 0)
}

async function main() {
  while (!stopping) {
    try {
      const processedSubmissions = await processBatch()
      if (stopping) break
      const processedFiles = await processFileJobsBatch()
      if (stopping) break
      const hasWork = processedSubmissions > 0 || processedFiles > 0
      await sleep(hasWork ? 25 : idleMs)
    } catch (error) {
      if (stopping) break
      console.error('[submission-worker]', error)
      await sleep(errorMs)
    }
  }
}

main().catch((error) => {
  console.error('[submission-worker] fatal', error)
  process.exit(1)
})
