const { todayStr, nowTime } = require('./date')
const { uid } = require('./mock/uid')
const { load, save, getRole, setRole, resetSeed } = require('./mock/store')
const ACTIONS = require('./mock/actions')

function dispatch(action, payload = {}) {
  const doc = load(), role = payload.forceRole || getRole(), other = role === 'A' ? 'B' : 'A'
  if (action === 'getHome') {
    if (payload.mode === 'game') {
      const gameVer = Math.max((doc.todGame && doc.todGame.updatedAt) || 0, (doc.bombGame && doc.bombGame.updatedAt) || 0, (doc.emojiGame && doc.emojiGame.updatedAt) || 0)
      if (payload.since && gameVer <= payload.since) return { ok: true, unchanged: true, gameVer }
      return { ok: true, myRole: role, gameVer, games: { todGame: doc.todGame, bombGame: doc.bombGame, emojiGame: doc.emojiGame } }
    }
    return { ok: true, home: doc, myRole: role }
  }
  if (action === 'requestChatlabSync') return { ok: true, requestId: '', status: 'done' }
  if (action === 'getChatlabSyncStatus') return { ok: true, sync: null }
  const fn = ACTIONS[action]
  if (!fn) return { ok: false, msg: `unknown action: ${action}` }
  const pn = (type, title, content, extra = {}) => doc.notifications.unshift({ id: uid('nt'), type, from: role, to: other, title, content, read: false, time: nowTime(), ...extra })
  const out = fn(doc, role, other, payload, pn, todayStr())
  if (out && out.ok === false) return out
  save(doc)
  return { ok: true, home: doc, myRole: role, ...(out || {}) }
}
module.exports = { dispatch, getRole, setRole, resetSeed }
