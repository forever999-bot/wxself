const crypto = require('crypto')
const { db } = require('./runtime')
const { defaultHome, migrateDefaults } = require('./defaults')
const { todayStr, nowTime, uid } = require('./common')
const ACTIONS = require('./actions')
const _ = db.command, COL = 'youme_homes'

// Never cache membership per process. A different function instance can bind/unbind
// a user; projected game reads must check membership just like full home reads.
const memberFields = { _id: true, 'members.A.openid': true, 'members.B.openid': true, joinedHomeId: true }
const changedHome = () => ({ ok: false, msg: '小家绑定状态已变化，请刷新后重试' })
const isMember = (doc, role, openid) => !!(openid && doc && !doc.joinedHomeId && doc.members && doc.members[role] && doc.members[role].openid === openid)
function homeResult(doc, myRole) {
  const { joinedHomeId, partnerHomeId, ...home } = doc
  return { ok: true, home, myRole }
}
async function findHome(openid, projection) {
  const query = db.collection(COL).where(_.or([{ 'members.A.openid': openid }, { 'members.B.openid': openid }]))
  const rows = (await (projection ? query.field({ ...memberFields, ...projection }) : query).limit(21).get()).data
  // Legacy accounts can have a pre-bind solo home as well as a shared one.
  const active = rows.filter((d) => isMember(d, 'A', openid) || isMember(d, 'B', openid))
  const paired = active.filter((d) => d.members.A && d.members.A.openid && d.members.B && d.members.B.openid)
  if (rows.length > 20 || paired.length > 1 || (rows.length && !active.length)) return changedHome()
  const doc = paired[0] || active.sort((a, b) => a._id.localeCompare(b._id))[0]
  return doc ? { doc, myRole: isMember(doc, 'A', openid) ? 'A' : 'B' } : null
}
async function getHomeByOpenid(openid, projection) {
  let found
  try { found = await findHome(openid, projection) }
  catch (e) {
    if (!/collection.*(does not exist|not exist|not found)|DATABASE_COLLECTION_NOT_EXIST/i.test(e.errMsg || e.message || '')) throw e
    try { await db.createCollection(COL) } catch (err) { /* another first launch may have created it */ }
    found = await findHome(openid, projection)
  }
  if (found) return found
  // Concurrent first launches must lock the same document, never overwrite a home.
  const id = crypto.createHash('sha256').update('youme:home:' + openid).digest('hex').slice(0, 32)
  return db.runTransaction(async (tx) => {
    const ref = tx.collection(COL).doc(id)
    const current = (await ref.get()).data
    if (current) return isMember(current, 'A', openid) ? { doc: current, myRole: 'A' } : changedHome()
    const init = defaultHome(openid)
    await ref.set({ data: init })
    return { doc: { _id: id, ...init }, myRole: 'A' }
  })
}
async function bindByCode(openid, payload) {
  const code = String(payload.code || '').trim().toUpperCase()
  if (!code) return { ok: false, msg: '请输入邀请码' }
  const targets = (await db.collection(COL).where({ inviteCode: code }).field(memberFields).limit(2).get()).data
  const target = targets[0], owner = target && target.members && target.members.A && target.members.A.openid
  if (targets.length !== 1 || !owner || target.joinedHomeId) return { ok: false, msg: '邀请码无效' }
  const current = await getHomeByOpenid(openid, {})
  if (!current.doc) return current
  const targetId = target._id, sourceId = current.doc._id
  // Reject invites from a legacy solo home whose owner is already paired elsewhere.
  const host = await findHome(owner, {})
  if (!host || !host.doc || host.doc._id !== targetId) return changedHome()
  return db.runTransaction(async (tx) => {
    const homes = tx.collection(COL), dest = homes.doc(targetId), t = (await dest.get()).data
    if (!isMember(t, 'A', owner) || t.inviteCode !== code) return changedHome()
    if (sourceId === targetId) return isMember(t, current.myRole, openid) ? homeResult(t, current.myRole) : changedHome()
    if (t.members.B.openid) return { ok: false, msg: '该小家已满员' }
    const src = homes.doc(sourceId), s = (await src.get()).data
    if (!isMember(s, 'A', openid) || s.members.B.openid) return { ok: false, msg: '请先解除现有绑定' }
    // Keep the original home intact, but retire it as a routing and invite target.
    // Locking both documents prevents two users claiming one slot or one user joining twice.
    t.members.B.openid = openid
    if (payload.name) t.members.B.name = payload.name
    await src.update({ data: { joinedHomeId: targetId } })
    await dest.update({ data: { 'members.B': t.members.B, partnerHomeId: sourceId } })
    return homeResult(t, 'B')
  })
}

// Every writer that can replace memories, notifications or other shared fields
// must re-read the current snapshot on each retry, not reuse the preflight query.
async function writeHome(openid, found, action, payload) {
  const { doc: original, myRole: role } = found, other = role === 'A' ? 'B' : 'A'
  return db.runTransaction(async (tx) => {
    const homes = tx.collection(COL), ref = homes.doc(original._id)
    const doc = (await ref.get()).data, patch = {}
    if (!isMember(doc, role, openid)) return changedHome()
    // The actor can still own the home while the intended partner has changed.
    const partnerId = (d) => (d.members[other] && d.members[other].openid) || ''
    if (partnerId(doc) !== partnerId(original)) return changedHome()
    if (action === 'unbindPartner' && doc.partnerHomeId) {
      const source = homes.doc(doc.partnerHomeId), solo = (await source.get()).data
      if (!solo || solo.joinedHomeId !== doc._id || !solo.members || !solo.members.A ||
          solo.members.A.openid !== doc.members.B.openid) return changedHome()
      await source.update({ data: { joinedHomeId: '' } })
    }
    migrateDefaults(doc, patch)
    const pushNotify = (type, title, content, extra = {}) => { doc.notifications.unshift({ id: uid('nt'), type, from: role, to: other, title, content, read: false, time: nowTime(), ...extra }); patch.notifications = doc.notifications }
    const out = action && ACTIONS[action](doc, role, other, payload, patch, pushNotify, todayStr())
    if (out && out.ok === false) return out
    if (Object.keys(patch).length) await ref.update({ data: patch })
    if (action === 'unbindPartner' && role === 'B') return { ok: true, unbound: true }
    return { ...homeResult(doc, role), ...(out || {}) }
  })
}

module.exports = { getHomeByOpenid, homeResult, bindByCode, writeHome }
