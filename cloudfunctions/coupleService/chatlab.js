const crypto = require('crypto')
const { db } = require('./runtime')
const { uid } = require('./common')
const AAD = Buffer.from('youme_chatlab:v1', 'utf8')
let secret = {}, clCache = { at: '', data: null }
try { secret = require('./chatlab.secret.json') } catch (e) {}
const canAccessChatlab = (id) => !!id && (process.env.CHATLAB_ALLOWED_OPENIDS ? process.env.CHATLAB_ALLOWED_OPENIDS.split(',').map((s) => s.trim()).filter(Boolean) : (secret.allowedOpenids || [])).includes(id)
function decryptChatlab(doc) {
  if (!doc || doc.enc !== 'aes-256-gcm' || !doc.iv || !doc.tag || !doc.data) return null
  if (doc.updatedAt && clCache.at === doc.updatedAt) return clCache.data
  const key = Buffer.from(String(process.env.CHATLAB_CRYPTO_KEY || secret.cryptoKey || '').trim(), 'hex')
  if (key.length !== 32) return null
  try {
    const dc = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(doc.iv, 'base64'))
    dc.setAAD(AAD); dc.setAuthTag(Buffer.from(doc.tag, 'base64'))
    const data = JSON.parse(Buffer.concat([dc.update(Buffer.from(doc.data, 'base64')), dc.final()]).toString('utf8'))
    if (doc.updatedAt) clCache = { at: doc.updatedAt, data }
    return data
  } catch (e) { return null }
}

async function sync(OPENID, action) {
  if (!canAccessChatlab(OPENID)) return { ok: false, msg: '无权访问 ChatLab 数据' }
  const ref = db.collection('youme_chatlab').doc('sync_request')
  let cur = null
  try { cur = (await ref.get()).data } catch (e) {}
  if (action === 'getChatlabSyncStatus') return { ok: true, sync: cur }
  const now = Date.now()
  if (cur && (cur.status === 'pending' || cur.status === 'running') && now - (cur.requestedAt || 0) < 60000) return { ok: true, requestId: cur.requestId, status: cur.status, reused: true }
  const requestId = uid('clsync')
  await ref.set({ data: { requestId, status: 'pending', requestedAt: now, startedAt: 0, finishedAt: 0, ok: null, msg: '' } })
  return { ok: true, requestId, status: 'pending' }
}

function snapshot() {
  return db.collection('youme_chatlab').doc('couple_snapshot_main').get().then((r) => r.data).catch(() => null)
}

module.exports = { canAccessChatlab, decryptChatlab, sync, snapshot }
