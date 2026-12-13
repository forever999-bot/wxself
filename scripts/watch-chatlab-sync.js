const { spawn } = require('child_process')
const fs = require('fs')
const path = require('path')
const https = require('https')

const CFG_PATH = path.join(__dirname, 'chatlab-sync.config.json')
const OUT_JS = path.join(__dirname, 'chatlabData.js')
const MINI_SYNC = path.join(__dirname, 'sync-chatlab-to-miniprogram.js')
const SYNC_DIR = path.join(process.env.USERPROFILE || '', '.chatlab', 'sync')
const WEFLOW_PS1 = path.join(SYNC_DIR, 'sync-weflow.ps1')
const PID_FILE = path.join(SYNC_DIR, 'watcher.pid')
const LOG_FILE = path.join(SYNC_DIR, 'watcher.log')

const POLL_MS = 4000
const REQ_TTL_MS = 120000
const TOKEN_TTL_MS = 6000000

const cfg = JSON.parse(fs.readFileSync(CFG_PATH, 'utf8'))
const cloud = cfg.cloud || {}
const COL = cloud.collection || 'youme_chatlab'
const REQ_DOC = 'sync_request'

let cachedToken = ''
let tokenExpireAt = 0
let busy = false
let lastHandledId = ''

function log(msg) {
  try {
    fs.mkdirSync(SYNC_DIR, { recursive: true })
    const ts = new Date(Date.now() + 8 * 3600000).toISOString().replace('T', ' ').slice(0, 19)
    fs.appendFileSync(LOG_FILE, `[${ts}] ${msg}\n`, 'utf8')
    const lines = fs.readFileSync(LOG_FILE, 'utf8').trim().split(/\r?\n/)
    if (lines.length > 200) fs.writeFileSync(LOG_FILE, lines.slice(-200).join('\n') + '\n', 'utf8')
  } catch (e) {}
}

function ensureSingleInstance() {
  fs.mkdirSync(SYNC_DIR, { recursive: true })
  if (fs.existsSync(PID_FILE)) {
    const oldPid = Number(fs.readFileSync(PID_FILE, 'utf8').trim())
    if (oldPid && oldPid !== process.pid) {
      try { process.kill(oldPid, 0); process.exit(0) } catch (e) {}
    }
  }
  fs.writeFileSync(PID_FILE, String(process.pid), 'utf8')
  const cleanup = () => { try { if (fs.readFileSync(PID_FILE, 'utf8').trim() === String(process.pid)) fs.unlinkSync(PID_FILE) } catch (e) {} }
  process.on('exit', cleanup)
  process.on('SIGINT', () => process.exit(0))
  process.on('SIGTERM', () => process.exit(0))
}

function httpsJson(url, method = 'GET', bodyObj = null) {
  return new Promise((resolve, reject) => {
    const payload = bodyObj ? Buffer.from(JSON.stringify(bodyObj), 'utf8') : null
    const req = https.request(url, {
      method,
      timeout: 15000,
      headers: payload ? { 'Content-Type': 'application/json', 'Content-Length': payload.length } : {}
    }, (res) => {
      let raw = ''
      res.on('data', (c) => { raw += c })
      res.on('end', () => { try { resolve(JSON.parse(raw)) } catch (e) { reject(new Error(raw.slice(0, 200))) } })
    })
    req.on('timeout', () => { req.destroy(new Error('HTTP timeout')) })
    req.on('error', reject)
    if (payload) req.write(payload)
    req.end()
  })
}

async function getToken(force = false) {
  if (!force && cachedToken && Date.now() < tokenExpireAt) return cachedToken
  const tk = await httpsJson(`https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${encodeURIComponent(cloud.appId)}&secret=${encodeURIComponent(cloud.appSecret)}`)
  if (!tk.access_token) throw new Error(`token error: ${JSON.stringify(tk)}`)
  cachedToken = tk.access_token
  tokenExpireAt = Date.now() + TOKEN_TTL_MS
  return cachedToken
}

async function tcbCall(endpoint, query, retry = true) {
  const token = await getToken(!retry)
  const res = await httpsJson(`https://api.weixin.qq.com/tcb/${endpoint}?access_token=${token}`, 'POST', { env: cloud.envId, query })
  if ((res.errcode === 40001 || res.errcode === 42001) && retry) return tcbCall(endpoint, query, false)
  return res
}

async function readSyncRequest() {
  const res = await tcbCall('databasequery', `db.collection("${COL}").where({_id:"${REQ_DOC}"}).limit(1).get()`)
  if (res.errcode !== 0 || !Array.isArray(res.data) || !res.data.length) return null
  return JSON.parse(res.data[0])
}

async function writeSyncRequest(data) {
  const clean = { ...data }
  delete clean._id
  await tcbCall('databaseupdate', `db.collection("${COL}").doc("${REQ_DOC}").set({data:${JSON.stringify(clean)}})`)
}

function runProc(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { windowsHide: true, stdio: 'ignore' })
    child.on('error', reject)
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exit ${code}`))))
  })
}

async function executeSync() {
  const beforeMtime = fs.existsSync(OUT_JS) ? fs.statSync(OUT_JS).mtimeMs : 0
  if (fs.existsSync(WEFLOW_PS1)) {
    try {
      await runProc('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', WEFLOW_PS1])
    } catch (e) {
      log(`weflow sync err: ${e.message}`)
    }
  }
  const afterMtime = fs.existsSync(OUT_JS) ? fs.statSync(OUT_JS).mtimeMs : 0
  if (afterMtime <= beforeMtime) {
    await runProc(process.execPath, [MINI_SYNC])
  }
}

async function tick() {
  if (busy) return
  try {
    const doc = await readSyncRequest()
    if (!doc || doc.status !== 'pending' || !doc.requestId) return
    if (doc.requestId === lastHandledId) return
    if (Date.now() - (doc.requestedAt || 0) > REQ_TTL_MS) return

    busy = true
    lastHandledId = doc.requestId
    log(`PICK ${doc.requestId}`)
    await writeSyncRequest({ ...doc, status: 'running', startedAt: Date.now() })
    try {
      await executeSync()
      await writeSyncRequest({ ...doc, status: 'done', finishedAt: Date.now(), ok: true, msg: '' })
      log(`DONE ${doc.requestId}`)
    } catch (err) {
      await writeSyncRequest({ ...doc, status: 'error', finishedAt: Date.now(), ok: false, msg: String(err.message || err).slice(0, 120) })
      log(`ERR ${doc.requestId}: ${err.message}`)
    } finally {
      busy = false
    }
  } catch (err) {
    log(`POLL_ERR: ${err.message}`)
  }
}

if (!cloud.enabled || !cloud.appId || !cloud.appSecret || !cloud.envId) {
  console.error('cloud config incomplete')
  process.exit(1)
}
ensureSingleInstance()
log(`STARTED pid=${process.pid}`)
tick()
setInterval(tick, POLL_MS)
