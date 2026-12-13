const { cloud } = require('./runtime')
const { getHomeByOpenid, homeResult, bindByCode, writeHome } = require('./homes')
const chatlab = require('./chatlab')
const ACTIONS = require('./actions')

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext(), { action, payload = {} } = event
  if (!OPENID) return { ok: false, msg: '请重新登录' }
  if (!action) return { ok: false, msg: 'missing action' }
  if (action === 'bindByCode') return bindByCode(OPENID, payload)
  if (action === 'requestChatlabSync' || action === 'getChatlabSyncStatus') {
    return chatlab.sync(OPENID, action)
  }
  if (action === 'getHome') {
    if (payload.mode === 'game') {
      const found = await getHomeByOpenid(OPENID, { todGame: true, bombGame: true, emojiGame: true })
      if (!found.doc) return found
      const { doc, myRole } = found
      const gameVer = Math.max((doc.todGame && doc.todGame.updatedAt) || 0, (doc.bombGame && doc.bombGame.updatedAt) || 0, (doc.emojiGame && doc.emojiGame.updatedAt) || 0)
      if (payload.since && gameVer <= payload.since) return { ok: true, unchanged: true, gameVer }
      return { ok: true, myRole, gameVer, games: { todGame: doc.todGame, bombGame: doc.bombGame, emojiGame: doc.emojiGame } }
    }
    const wantCl = !!payload.withChatlab, allowed = wantCl && chatlab.canAccessChatlab(OPENID)
    const [found, clDoc] = await Promise.all([
      getHomeByOpenid(OPENID),
      allowed ? chatlab.snapshot() : null
    ])
    if (!found.doc) return found
    const result = found.doc.v >= 2 ? homeResult(found.doc, found.myRole) : await writeHome(OPENID, found)
    if (!result.ok || !wantCl) return result
    if (!allowed) return { ...result, chatlab: null, chatlabDenied: true }
    if (clDoc && payload.chatlabAt && clDoc.updatedAt === payload.chatlabAt) return { ...result, chatlabUnchanged: true, chatlabDenied: false }
    return { ...result, chatlab: chatlab.decryptChatlab(clDoc), chatlabDenied: false }
  }
  if (!Object.prototype.hasOwnProperty.call(ACTIONS, action)) return { ok: false, msg: `unknown action: ${action}` }
  const found = await getHomeByOpenid(OPENID, {})
  if (!found.doc) return found
  const result = await writeHome(OPENID, found, action, payload)
  if (!result.unbound) return result
  const current = await getHomeByOpenid(OPENID)
  return current.doc ? homeResult(current.doc, current.myRole) : current
}
