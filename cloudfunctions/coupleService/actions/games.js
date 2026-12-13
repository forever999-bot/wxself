function duelBase(doc, key, role, other, p, patch, pushNotify, cfg) {
  const cur = doc[key] || cfg.init()
  const op = p.op, now = Date.now()
  const markInv = (text) => {
    let ch = false
    ;(doc.notifications || []).forEach((n) => { if (n.type === cfg.nt && !n.handled) { n.read = n.handled = true; n.handledText = text; ch = true } })
    if (ch) patch.notifications = doc.notifications
  }
  if (op === 'invite') {
    const roundId = (cur.roundId || 0) + 1
    markInv('已过期')
    doc[key] = { ...cfg.onInvite(cur, p), roundId, status: 'inviting', inviter: role, invitee: other, turn: '', loser: '', penaltyType: '', dareText: '', dareDone: false, updatedAt: now }
    const myName = (doc.members && doc.members[role] && doc.members[role].name) || 'TA'
    pushNotify(cfg.nt, `${myName} 邀请你玩${cfg.name}`, cfg.invDesc(doc[key]), { roundId })
  } else if (op === 'cancel') {
    if (cur.status !== 'inviting' || cur.inviter !== role) return { ok: false, msg: '当前无法取消邀请' }
    markInv('对方已取消邀请'); doc[key] = { ...cur, status: 'idle', inviter: '', invitee: '', turn: '', updatedAt: now }
  } else if (op === 'reject') {
    if (cur.status !== 'inviting' || cur.invitee !== role) return { ok: false, msg: '当前没有待处理邀请' }
    markInv('已婉拒邀请'); doc[key] = { ...cur, status: 'idle', inviter: '', invitee: '', turn: '', updatedAt: now }
  } else if (op === 'accept') {
    if (cur.status !== 'inviting' || cur.invitee !== role) return { ok: false, msg: '当前没有待接受的邀请' }
    markInv('✓ 已接受邀请')
    doc[key] = { ...cur, ...cfg.onAccept(cur, p), status: 'playing', turn: cur.inviter, loser: '', penaltyType: '', dareText: '', dareDone: false, updatedAt: now }
  } else if (op === 'penalty') {
    if (!cfg.canPenalty(cur, role) || cur.penaltyType) return { ok: false, msg: '当前无法选择惩罚' }
    const penaltyType = p.penaltyType === 'coins' ? 'coins' : 'dare'
    doc[key] = { ...cur, penaltyType, dareText: penaltyType === 'dare' ? String(p.dareText || '').slice(0, 120) : '', dareDone: false, updatedAt: now }
  } else if (op === 'dareDone') {
    if (!cfg.canPenalty(cur, role) || cur.penaltyType !== 'dare') return { ok: false, msg: '当前无法完成大冒险' }
    doc[key] = { ...cur, dareDone: true, updatedAt: now }
  } else if (op === 'reset') {
    markInv('已结束')
    doc[key] = { ...cfg.onReset(cur, p), roundId: (cur.roundId || 0) + 1, status: 'idle', inviter: '', invitee: '', turn: '', loser: '', penaltyType: '', dareText: '', dareDone: false, updatedAt: now }
  } else {
    const res = cfg.extra(cur, op, role, other, p, now)
    if (res && res.ok === false) return res
    if (res) doc[key] = res
  }
  patch[key] = doc[key]
}
const bombCfg = {
  nt: 'bomb_invite', name: '数字炸弹',
  init: () => ({ roundId: 0, status: 'idle', maxInit: 100, min: 1, max: 100, secret: 0, inviter: '', invitee: '', turn: '', loser: '', hitNum: 0, tries: 0, history: [], penaltyType: '', dareText: '', dareDone: false }),
  invDesc: (g) => `范围 1~${g.maxInit}，接受后双方轮流输入数字`,
  canPenalty: (c, r) => c.status === 'boom' && c.loser === r,
  onInvite: (c, p) => { const m = [50, 100, 200].includes(Number(p.maxInit)) ? Number(p.maxInit) : 100; return { maxInit: m, min: 1, max: m, secret: 0, hitNum: 0, tries: 0, history: [] } },
  onAccept: (c) => { const m = [50, 100, 200].includes(Number(c.maxInit)) ? Number(c.maxInit) : 100; return { maxInit: m, min: 1, max: m, secret: ((Math.random() * (m - 2)) | 0) + 2, hitNum: 0, tries: 0, history: [] } },
  onReset: (c, p) => { const m = [50, 100, 200].includes(Number(p.maxInit)) ? Number(p.maxInit) : (c.maxInit || 100); return { maxInit: m, min: 1, max: m, secret: 0, hitNum: 0, tries: 0, history: [] } },
  extra: (c, op, role, other, p, now) => {
    if (op !== 'guess') return null
    if (c.status !== 'playing') return { ok: false, msg: '当前未在游戏中' }
    if (c.turn !== role) return { ok: false, msg: '还没轮到你输入哦' }
    const num = Math.floor(Number(p.num))
    if (!Number.isFinite(num) || num <= c.min || num >= c.max) return { ok: false, msg: `请输入 ${c.min} 到 ${c.max} 之间的整数` }
    const tries = (c.tries || 0) + 1, hit = num === c.secret, history = [{ num, by: role, hit }, ...(c.history || [])].slice(0, 12)
    return hit ? { ...c, status: 'boom', loser: role, hitNum: num, tries, history, updatedAt: now }
      : { ...c, min: num < c.secret ? num : c.min, max: num > c.secret ? num : c.max, turn: other, tries, history, updatedAt: now }
  }
}
const pickIdx = (prev, total) => { let i = (Math.random() * total) | 0; return i === prev ? (i + 1) % total : i }
const emojiCfg = {
  nt: 'emoji_invite', name: '表情包猜谜',
  init: () => ({ roundId: 0, status: 'idle', total: 20, riddleIdx: 0, inviter: '', invitee: '', turn: '', showHint: false, revealed: false, missed: false, loser: '', scores: { A: 0, B: 0 }, streak: 0, best: 0, penaltyType: '', dareText: '', dareDone: false }),
  invDesc: () => '接受后双方轮流看表情猜谜底',
  canPenalty: (c, r) => c.status === 'playing' && c.missed && c.loser === r,
  onInvite: (c, p) => ({ total: Math.max(2, Number(p.total) || c.total || 20), riddleIdx: 0, showHint: false, revealed: false, missed: false, scores: { A: 0, B: 0 }, streak: 0, best: c.best || 0 }),
  onAccept: (c, p) => { const total = Math.max(2, Number(p.total) || c.total || 20); return { total, riddleIdx: pickIdx(-1, total), showHint: false, revealed: false, missed: false, scores: { A: 0, B: 0 }, streak: 0 } },
  onReset: (c, p) => ({ total: Math.max(2, Number(p.total) || c.total || 20), riddleIdx: 0, showHint: false, revealed: false, missed: false, scores: { A: 0, B: 0 }, streak: 0, best: c.best || 0 }),
  extra: (c, op, role, other, p, now) => {
    const total = Math.max(2, Number(p.total) || c.total || 20)
    if (op === 'hint' || op === 'reveal') {
      if (c.status !== 'playing' || c.turn !== role || c.revealed) return { ok: false, msg: op === 'hint' ? '当前无法查看提示' : '当前无法揭晓答案' }
      return { ...c, [op === 'hint' ? 'showHint' : 'revealed']: true, updatedAt: now }
    }
    if (op === 'judge') {
      if (c.status !== 'playing' || c.turn !== role || !c.revealed || c.missed) return { ok: false, msg: '当前无法判定结果' }
      const scores = { A: (c.scores && c.scores.A) || 0, B: (c.scores && c.scores.B) || 0 }
      if (p.ok) { scores[role] += 1; const streak = (c.streak || 0) + 1; return { ...c, total, riddleIdx: pickIdx(c.riddleIdx, total), turn: other, showHint: false, revealed: false, missed: false, loser: '', scores, streak, best: Math.max(c.best || 0, streak), penaltyType: '', dareText: '', dareDone: false, updatedAt: now } }
      return { ...c, missed: true, loser: role, streak: 0, penaltyType: '', dareText: '', dareDone: false, updatedAt: now }
    }
    if (op === 'next') {
      if (c.status !== 'playing' || !c.missed) return { ok: false, msg: '当前无法切换下一题' }
      return { ...c, total, riddleIdx: pickIdx(c.riddleIdx, total), turn: c.loser ? (c.loser === 'A' ? 'B' : 'A') : other, showHint: false, revealed: false, missed: false, loser: '', penaltyType: '', dareText: '', dareDone: false, updatedAt: now }
    }
    return null
  }
}

module.exports = {
  todGame: (d, r, o, p, pt) => {
    const c = d.todGame || { roundId: 1, rolls: { A: 0, B: 0 }, stage: 'dice', loser: '', tie: false, mode: 'truth', level: 'sweet', result: '' }, op = p.op, now = Date.now()
    if (op === 'reset') d.todGame = { roundId: (c.roundId || 0) + 1, rolls: { A: 0, B: 0 }, stage: 'dice', loser: '', tie: false, mode: c.mode || 'truth', level: c.level || 'sweet', result: '', updatedAt: now }
    else if (op === 'roll') {
      const rolls = c.tie ? { A: 0, B: 0 } : { A: (c.rolls && c.rolls.A) || 0, B: (c.rolls && c.rolls.B) || 0 }
      if (!rolls[r]) rolls[r] = Math.min(6, Math.max(1, Number(p.val) || (((Math.random() * 6) | 0) + 1)))
      const both = rolls.A > 0 && rolls.B > 0, tie = both && rolls.A === rolls.B
      d.todGame = { ...c, rolls, tie, loser: both && !tie ? (rolls.A < rolls.B ? 'A' : 'B') : '', stage: both && !tie ? 'choose' : 'dice', result: '', updatedAt: now }
    } else if (op === 'choose') d.todGame = { ...c, mode: p.mode === 'dare' ? 'dare' : 'truth', wheelItems: Array.isArray(p.wheelItems) ? p.wheelItems.slice(0, 6) : [], stage: 'wheel', result: '', updatedAt: now }
    else if (op === 'refreshWheel') d.todGame = { ...c, wheelItems: Array.isArray(p.wheelItems) ? p.wheelItems.slice(0, 6) : [], result: '', updatedAt: now }
    else if (op === 'backChoose') d.todGame = { ...c, stage: 'choose', result: '', updatedAt: now }
    else if (op === 'finish') d.todGame = { ...c, result: String(p.result || '').slice(0, 120), updatedAt: now }
    pt.todGame = d.todGame
  },
  bombGame: (d, r, o, p, pt, pn) => duelBase(d, 'bombGame', r, o, p, pt, pn, bombCfg),
  emojiGame: (d, r, o, p, pt, pn) => duelBase(d, 'emojiGame', r, o, p, pt, pn, emojiCfg)
}
