const haptic = require('../../utils/haptic')
const service = require('../../utils/service')
const { spawnParticles } = require('../../utils/page')
const { EMOJI_RIDDLES } = require('./data')

const tileBadge = (st, isInviter, isInvitee, isMyTurn) => (isInvitee ? '💌 待接受' : isInviter ? '⏳ 等待中' : st === 'playing' ? (isMyTurn ? '🎯 轮到你' : '🎮 对战中') : '')
module.exports = {
  buildBombPatch(raw, myRole, meName, taName) {
    const g = raw || { status: 'idle', maxInit: 100, min: 1, max: 100, history: [] }, st = g.status || 'idle'
    const maxInit = st === 'idle' ? (this.data.bombMaxInit || g.maxInit || 100) : (g.maxInit || 100), min = st === 'idle' ? 1 : (g.min || 1), max = st === 'idle' ? maxInit : (g.max || maxInit)
    const isInviter = st === 'inviting' && g.inviter === myRole, isInvitee = st === 'inviting' && g.invitee === myRole, isMyTurn = st === 'playing' && g.turn === myRole, hit = st === 'boom', iLost = hit && g.loser === myRole
    const turnName = g.turn ? (g.turn === myRole ? meName : taName) : '', span = Math.max(1, max - min), ratio = span / maxInit
    const history = (g.history || []).map((h) => ({ ...h, byName: h.by === myRole ? '我' : taName }))
    const bombMsg = hit ? `BOOM！${iLost ? '你' : taName} 踩中了数字炸弹 ${g.hitNum || ''}！` : st === 'playing' ? (history.length ? `${history[0].byName} 猜了 ${history[0].num}，安全！范围缩小到 ${min} ~ ${max}` : `炸弹藏在 1 ~ ${maxInit} 之间，由 ${turnName} 先手`) : st === 'inviting' ? (isInviter ? `已向 ${taName} 发起邀请，等待对方接受…` : `${taName} 邀请你一起玩数字炸弹（1 ~ ${maxInit}）`) : `选择范围后向 ${taName} 发起游玩邀请`
    const patch = { bombStatus: st, bombIsInviter: isInviter, bombIsInvitee: isInvitee, bombIsMyTurn: isMyTurn, bombILost: iLost, bombLoserName: g.loser ? (g.loser === myRole ? meName : taName) : '', bombTurnName: turnName, bombHitNum: g.hitNum || 0, bombTileBadge: tileBadge(st, isInviter, isInvitee, isMyTurn), bombMaxInit: maxInit, bombMin: min, bombMax: max, bombState: hit ? 'boom' : (span <= 8 || ratio <= 0.12 ? 'danger' : ratio <= 0.35 ? 'warm' : 'calm'), bombHit: hit, bombTries: g.tries || 0, bombMsg, bombHistory: history, bombRangeLeft: Math.round(((min - 1) / Math.max(1, maxInit - 1)) * 100), bombRangeWidth: Math.max(4, Math.round(((max - min) / Math.max(1, maxInit - 1)) * 100)), bombPenaltyType: g.penaltyType || '', bombDareText: g.dareText || '', bombDareDone: !!g.dareDone }
    if (!isMyTurn) patch.bombInput = ''
    return patch
  },
  buildEmojiPatch(raw, myRole, meName, taName) {
    const g = raw || { status: 'idle', riddleIdx: 0, scores: { A: 0, B: 0 } }, other = myRole === 'A' ? 'B' : 'A', st = g.status || 'idle'
    const isInviter = st === 'inviting' && g.inviter === myRole, isInvitee = st === 'inviting' && g.invitee === myRole, isMyTurn = st === 'playing' && g.turn === myRole
    const idx = ((Number(g.riddleIdx) || 0) % EMOJI_RIDDLES.length + EMOJI_RIDDLES.length) % EMOJI_RIDDLES.length, item = EMOJI_RIDDLES[idx], sig = `${g.roundId || 0}_${idx}`
    const changed = this._lastEmojiSig !== sig; this._lastEmojiSig = sig
    const best = Math.max(Number(g.best || 0), Number(this.data.emojiBest || 0))
    const patch = { emojiStatus: st, emojiIsInviter: isInviter, emojiIsInvitee: isInvitee, emojiIsMyTurn: isMyTurn, emojiILost: !!(g.missed && g.loser === myRole), emojiTurnName: g.turn ? (g.turn === myRole ? meName : taName) : '', emojiTileBadge: tileBadge(st, isInviter, isInvitee, isMyTurn), emojiMsg: st === 'inviting' ? (isInviter ? `已向 ${taName} 发起邀请，等待对方接受…` : `${taName} 邀请你一起玩表情包猜谜`) : `向 ${taName} 发起邀请，对方接受后双方轮流猜谜`, emojiMeScore: (g.scores && g.scores[myRole]) || 0, emojiTaScore: (g.scores && g.scores[other]) || 0, emojiIdx: idx, emojiItem: item, emojiShowHint: !!g.showHint, emojiRevealed: !!g.revealed, emojiMissed: !!g.missed, emojiStreak: g.streak || 0, emojiBest: best, emojiPenaltyType: g.penaltyType || '', emojiDareText: g.dareText || '', emojiDareDone: !!g.dareDone }
    if (changed) { const k = this.data.emojiAnimKey + 1; patch.emojiAnimKey = k; patch.emojiChars = item.emojis.map((ch, i) => ({ k: `${k}_${i}`, ch })) }
    return patch
  },
  async runGameOp(game, payload, { toast = '', onOk } = {}) {
    const busyKey = game + 'Busy'
    if (this.data[busyKey]) return
    this.setData({ [busyKey]: true })
    const res = await service.call(game === 'bomb' ? 'bombGame' : 'emojiGame', game === 'emoji' ? { total: EMOJI_RIDDLES.length, ...payload } : payload)
    this.setData({ [busyKey]: false })
    if (res && res.ok) { this.applyHome(res); if (toast) wx.showToast({ title: toast, icon: 'none' }); if (onOk) onOk(res) }
    else wx.showToast({ title: (res && res.msg) || '操作失败，请重试', icon: 'none' })
  },
  onGameOp(e) {
    const { game, op, ok } = e.currentTarget.dataset, d = this.data
    if (op === 'refresh') { haptic(); return this.pollGame() }
    if (op === 'hint' && (d.emojiStatus !== 'playing' || !d.emojiIsMyTurn || d.emojiShowHint)) return
    if (op === 'reveal' && (d.emojiStatus !== 'playing' || !d.emojiIsMyTurn || d.emojiRevealed)) return
    if (op === 'judge' && (d.emojiStatus !== 'playing' || !d.emojiIsMyTurn || !d.emojiRevealed || d.emojiMissed)) return
    if (op === 'next' && (d.emojiStatus !== 'playing' || !d.emojiMissed)) return
    if (op === 'dareDone' && (game === 'bomb' ? (d.bombStatus !== 'boom' || !d.bombILost || d.bombDareDone) : (d.emojiStatus !== 'playing' || !d.emojiMissed || !d.emojiILost || d.emojiDareDone))) return
    haptic(op === 'accept' || op === 'dareDone' ? 'heavy' : (op === 'invite' || op === 'reveal' || ok === '1') ? 'medium' : 'light')
    if (ok === '1' || op === 'dareDone') spawnParticles(this, e)
    if (op === 'reset' && game === 'bomb') this.setData({ bombInput: '' })
    const toasts = { invite: `已向 ${d.taName} 发起邀请`, cancel: '已取消邀请', reject: '已婉拒邀请', accept: game === 'bomb' ? '游戏开始！双方轮流输入' : '游戏开始！双方轮流猜谜', dareDone: '大冒险已完成！' }
    const payload = { op, ...(game === 'bomb' && (op === 'invite' || op === 'reset') ? { maxInit: d.bombMaxInit || 100 } : {}), ...(op === 'judge' ? { ok: ok === '1' } : {}) }
    this.runGameOp(game, payload, { toast: toasts[op] || '' })
  },
  async onPenalty(e) {
    const { game, kind } = e.currentTarget.dataset, d = this.data, isB = game === 'bomb', busyKey = game + 'PenaltyBusy'
    if (isB ? (d.bombStatus !== 'boom' || !d.bombILost || d.bombPenaltyType || d[busyKey]) : (d.emojiStatus !== 'playing' || !d.emojiMissed || !d.emojiILost || d.emojiPenaltyType || d[busyKey])) return
    if (kind === 'dare') {
      const pool = this.pickWheelPool('dare', 1)
      if (!pool.length) return wx.showToast({ title: '大冒险题库为空', icon: 'none' })
      haptic('heavy'); spawnParticles(this, e)
      return this.runGameOp(game, { op: 'penalty', penaltyType: 'dare', dareText: pool[0] })
    }
    haptic('medium'); this.setData({ [busyKey]: true })
    const res = await service.call('adjustCoins', { delta: 5, reason: isB ? '数字炸弹踩雷惩罚' : '表情包猜谜没猜中惩罚' })
    if (res && res.ok) {
      haptic('heavy'); spawnParticles(this, e)
      const sRes = await service.call(isB ? 'bombGame' : 'emojiGame', { op: 'penalty', penaltyType: 'coins', ...(isB ? {} : { total: EMOJI_RIDDLES.length }) })
      this.applyHome(sRes && sRes.ok ? sRes : res); this.setData({ [busyKey]: false })
      wx.showToast({ title: `已送给 ${d.taName} 5 爱心币`, icon: 'success' })
    } else { this.setData({ [busyKey]: false }); wx.showToast({ title: (res && res.msg) || '发放失败，请重试', icon: 'none' }) }
  },
  setBombPreset(e) { if (this.data.bombStatus !== 'idle') return; haptic(); const m = Number(e.currentTarget.dataset.max) || 100; this.setData({ bombMaxInit: m, bombMin: 1, bombMax: m }) },
  onBombKey(e) {
    if (this.data.bombStatus !== 'playing' || !this.data.bombIsMyTurn || this.data.bombBusy) return
    haptic(); const k = e.currentTarget.dataset.key; let v = this.data.bombInput
    if (k === 'del') v = v.slice(0, -1); else if (v.length < 3) v = (v === '0' ? '' : v) + k
    this.setData({ bombInput: v })
  },
  async submitBombGuess(e) {
    if (this.data.bombStatus !== 'playing' || !this.data.bombIsMyTurn || this.data.bombBusy) return
    const num = Number(this.data.bombInput), { bombMin, bombMax } = this.data
    if (!this.data.bombInput || Number.isNaN(num) || num <= bombMin || num >= bombMax) { haptic('heavy'); return this.setData({ bombMsg: `请输入 ${bombMin} 到 ${bombMax} 之间的整数`, bombShakeTick: this.data.bombShakeTick + 1 }) }
    haptic('medium'); this.setData({ bombInput: '' })
    await this.runGameOp('bomb', { op: 'guess', num }, { onOk: (r) => { if (r.home && r.home.bombGame && r.home.bombGame.status === 'boom') { haptic('heavy'); spawnParticles(this, e) } } })
  }
}
