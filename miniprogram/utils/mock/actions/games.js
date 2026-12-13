const pickIdx = (prev, total) => { let i = (Math.random() * total) | 0; return i === prev ? (i + 1) % total : i }
function duelOp(d, key, r, o, p, pn, cfg) {
  const c = d[key] || cfg.init(), op = p.op, now = Date.now()
  const mark = (t) => (d.notifications || []).forEach((n) => { if (n.type === cfg.nt && !n.handled) { n.read = n.handled = true; n.handledText = t } })
  if (op === 'invite') {
    const roundId = (c.roundId || 0) + 1
    mark('已过期')
    d[key] = { ...cfg.onInvite(c, p), roundId, status: 'inviting', inviter: r, invitee: o, turn: '', loser: '', penaltyType: '', dareText: '', dareDone: false, updatedAt: now }
    pn(cfg.nt, `${(d.members[r] && d.members[r].name) || 'TA'} 邀请你玩${cfg.name}`, cfg.invDesc(d[key]), { roundId })
  } else if (op === 'cancel') {
    if (c.status !== 'inviting' || c.inviter !== r) return { ok: false, msg: '当前无法取消邀请' }
    mark('对方已取消邀请'); d[key] = { ...c, status: 'idle', inviter: '', invitee: '', turn: '', updatedAt: now }
  } else if (op === 'reject') {
    if (c.status !== 'inviting' || c.invitee !== r) return { ok: false, msg: '当前没有待处理邀请' }
    mark('已婉拒邀请'); d[key] = { ...c, status: 'idle', inviter: '', invitee: '', turn: '', updatedAt: now }
  } else if (op === 'accept') {
    if (c.status !== 'inviting' || c.invitee !== r) return { ok: false, msg: '当前没有待接受的邀请' }
    mark('✓ 已接受邀请'); d[key] = { ...c, ...cfg.onAccept(c, p), status: 'playing', turn: c.inviter, loser: '', penaltyType: '', dareText: '', dareDone: false, updatedAt: now }
  } else if (op === 'penalty') {
    if (!cfg.canPenalty(c, r) || c.penaltyType) return { ok: false, msg: '当前无法选择惩罚' }
    const pt = p.penaltyType === 'coins' ? 'coins' : 'dare'
    d[key] = { ...c, penaltyType: pt, dareText: pt === 'dare' ? String(p.dareText || '').slice(0, 120) : '', dareDone: false, updatedAt: now }
  } else if (op === 'dareDone') {
    if (!cfg.canPenalty(c, r) || c.penaltyType !== 'dare') return { ok: false, msg: '当前无法完成大冒险' }
    d[key] = { ...c, dareDone: true, updatedAt: now }
  } else if (op === 'reset') {
    mark('已结束'); d[key] = { ...cfg.onReset(c, p), roundId: (c.roundId || 0) + 1, status: 'idle', inviter: '', invitee: '', turn: '', loser: '', penaltyType: '', dareText: '', dareDone: false, updatedAt: now }
  } else {
    const res = cfg.extra(c, op, r, o, p, now)
    if (res && res.ok === false) return res
    if (res) d[key] = res
  }
}
const bombCfg = {
  nt: 'bomb_invite', name: '数字炸弹', init: () => ({ roundId: 0, status: 'idle', maxInit: 100, min: 1, max: 100, secret: 0, inviter: '', invitee: '', turn: '', loser: '', hitNum: 0, tries: 0, history: [], penaltyType: '', dareText: '', dareDone: false }),
  invDesc: (g) => `范围 1~${g.maxInit}，接受后双方轮流输入数字`, canPenalty: (c, r) => c.status === 'boom' && c.loser === r,
  onInvite: (c, p) => { const m = [50, 100, 200].includes(Number(p.maxInit)) ? Number(p.maxInit) : 100; return { maxInit: m, min: 1, max: m, secret: 0, hitNum: 0, tries: 0, history: [] } },
  onAccept: (c) => { const m = [50, 100, 200].includes(Number(c.maxInit)) ? Number(c.maxInit) : 100; return { maxInit: m, min: 1, max: m, secret: ((Math.random() * (m - 2)) | 0) + 2, hitNum: 0, tries: 0, history: [] } },
  onReset: (c, p) => { const m = [50, 100, 200].includes(Number(p.maxInit)) ? Number(p.maxInit) : (c.maxInit || 100); return { maxInit: m, min: 1, max: m, secret: 0, hitNum: 0, tries: 0, history: [] } },
  extra: (c, op, r, o, p, now) => {
    if (op !== 'guess') return null
    if (c.status !== 'playing') return { ok: false, msg: '当前未在游戏中' }
    if (c.turn !== r) return { ok: false, msg: '还没轮到你输入哦' }
    const num = Math.floor(Number(p.num))
    if (!Number.isFinite(num) || num <= c.min || num >= c.max) return { ok: false, msg: `请输入 ${c.min} 到 ${c.max} 之间的整数` }
    const tries = (c.tries || 0) + 1, hit = num === c.secret, history = [{ num, by: r, hit }, ...(c.history || [])].slice(0, 12)
    return hit ? { ...c, status: 'boom', loser: r, hitNum: num, tries, history, updatedAt: now } : { ...c, min: num < c.secret ? num : c.min, max: num > c.secret ? num : c.max, turn: o, tries, history, updatedAt: now }
  }
}
const emojiCfg = {
  nt: 'emoji_invite', name: '表情包猜谜', init: () => ({ roundId: 0, status: 'idle', total: 20, riddleIdx: 0, inviter: '', invitee: '', turn: '', showHint: false, revealed: false, missed: false, loser: '', scores: { A: 0, B: 0 }, streak: 0, best: 0, penaltyType: '', dareText: '', dareDone: false }),
  invDesc: () => '接受后双方轮流看表情猜谜底', canPenalty: (c, r) => c.status === 'playing' && c.missed && c.loser === r,
  onInvite: (c, p) => ({ total: Math.max(2, Number(p.total) || c.total || 20), riddleIdx: 0, showHint: false, revealed: false, missed: false, scores: { A: 0, B: 0 }, streak: 0, best: c.best || 0 }),
  onAccept: (c, p) => { const total = Math.max(2, Number(p.total) || c.total || 20); return { total, riddleIdx: pickIdx(-1, total), showHint: false, revealed: false, missed: false, scores: { A: 0, B: 0 }, streak: 0 } },
  onReset: (c, p) => ({ total: Math.max(2, Number(p.total) || c.total || 20), riddleIdx: 0, showHint: false, revealed: false, missed: false, scores: { A: 0, B: 0 }, streak: 0, best: c.best || 0 }),
  extra: (c, op, r, o, p, now) => {
    const total = Math.max(2, Number(p.total) || c.total || 20)
    if (op === 'hint' || op === 'reveal') { if (c.status !== 'playing' || c.turn !== r || c.revealed) return { ok: false, msg: op === 'hint' ? '当前无法查看提示' : '当前无法揭晓答案' }; return { ...c, [op === 'hint' ? 'showHint' : 'revealed']: true, updatedAt: now } }
    if (op === 'judge') {
      if (c.status !== 'playing' || c.turn !== r || !c.revealed || c.missed) return { ok: false, msg: '当前无法判定结果' }
      const scores = { A: (c.scores && c.scores.A) || 0, B: (c.scores && c.scores.B) || 0 }
      if (p.ok) { scores[r] += 1; const streak = (c.streak || 0) + 1; return { ...c, total, riddleIdx: pickIdx(c.riddleIdx, total), turn: o, showHint: false, revealed: false, missed: false, loser: '', scores, streak, best: Math.max(c.best || 0, streak), penaltyType: '', dareText: '', dareDone: false, updatedAt: now } }
      return { ...c, missed: true, loser: r, streak: 0, penaltyType: '', dareText: '', dareDone: false, updatedAt: now }
    }
    if (op === 'next') { if (c.status !== 'playing' || !c.missed) return { ok: false, msg: '当前无法切换下一题' }; return { ...c, total, riddleIdx: pickIdx(c.riddleIdx, total), turn: c.loser ? (c.loser === 'A' ? 'B' : 'A') : o, showHint: false, revealed: false, missed: false, loser: '', penaltyType: '', dareText: '', dareDone: false, updatedAt: now } }
    return null
  }
}

module.exports = {
  todGame: (d, r, o, p) => {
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
  },
  bombGame: (d, r, o, p, pn) => duelOp(d, 'bombGame', r, o, p, pn, bombCfg),
  emojiGame: (d, r, o, p, pn) => duelOp(d, 'emojiGame', r, o, p, pn, emojiCfg)
}
