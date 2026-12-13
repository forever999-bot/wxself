const { nowTime, uid } = require('../common')

function pickWeightedGoods(pool, boxPrice) {
  const n = pool.length
  if (n <= 1) return pool[0]
  const ps = new Float64Array(n), ws = new Float64Array(n)
  let minP = 1e9, maxP = 0
  for (let i = 0; i < n; i++) { const p = Math.max(1, Number(pool[i].price) || 1); ps[i] = p; if (p < minP) minP = p; if (p > maxP) maxP = p }
  if (minP === maxP) return pool[(Math.random() * n) | 0]
  const target = Math.min(maxP - 0.01, Math.max(minP + 0.01, boxPrice - 7.5))
  const evalLam = (lam) => {
    let shift = 1e9, sumW = 0, sumPW = 0
    for (let i = 0; i < n; i++) { const v = lam * ps[i]; if (v < shift) shift = v }
    for (let i = 0; i < n; i++) { const w = Math.exp(-(lam * ps[i] - shift)); ws[i] = w; sumW += w; sumPW += ps[i] * w }
    return { ev: sumPW / sumW, sumW }
  }
  let lo = -1, hi = 1
  while (evalLam(lo).ev < target && lo > -100) lo *= 2
  while (evalLam(hi).ev > target && hi < 100) hi *= 2
  for (let i = 0; i < 32; i++) { const m = (lo + hi) * 0.5; if (evalLam(m).ev > target) lo = m; else hi = m }
  let r = Math.random() * evalLam((lo + hi) * 0.5).sumW
  for (let i = 0; i < n; i++) { r -= ws[i]; if (r <= 0) return pool[i] }
  return pool[n - 1]
}

module.exports = {
  drawBlindBox: (d, r, o, p, pt, pn, td) => {
    const bb = d.blindBox, rec = bb.drawnToday[r] || { date: td, count: 0 }
    if (rec.date !== td) { rec.date = td; rec.count = 0 }
    if (rec.count >= bb.dailyLimit) return { ok: false, msg: '今日转盘次数已用完' }
    const pool = d.goods.filter((g) => g.stock !== 0)
    if (!pool.length) return { ok: false, msg: '商城还没有可抽的心意券' }
    if (d.members[r].coins < bb.price) return { ok: false, msg: '爱心币不足' }
    const roll = Math.random(), t = nowTime()
    d.members[r].coins -= bb.price; rec.count += 1; bb.drawnToday[r] = rec
    let picked
    if (roll < 0.14) {
      const g = pool[(Math.random() * pool.length) | 0]
      d.bills.unshift({ id: uid('bl'), role: r, delta: -bb.price, reason: `心意转盘惩罚：送 TA「${g.title}」`, time: t })
      d.coupons.unshift({ id: uid('cp'), goodsId: g.id, title: g.title, desc: g.desc, icon: g.icon, owner: o, from: r, status: 'available', createdAt: t })
      pn('blindbox', `TA 抽中惩罚，送你一张「${g.title}」`, '幸运降临到你头上啦~')
      picked = { id: '__penalty_gift__', isPenalty: true, title: '惩罚·送TA券', desc: `随机赠送给 TA 一张「${g.title}」`, icon: g.icon, price: g.price, gifted: { id: g.id, title: g.title, desc: g.desc, icon: g.icon, price: g.price } }
    } else if (roll < 0.28) {
      const gc = 30
      d.members[o].coins = (d.members[o].coins || 0) + gc
      d.bills.unshift({ id: uid('bl'), role: o, delta: gc, reason: '来自 TA 的心意转盘「慷慨的人」', time: t })
      d.bills.unshift({ id: uid('bl'), role: r, delta: -bb.price, reason: `心意转盘抽中：慷慨的人（送 TA ${gc} 币）`, time: t })
      pn('blindbox', `TA 抽中「慷慨的人」，送你 ${gc} 爱心币`, '快去小金库看看吧~')
      picked = { id: '__generous_coins__', isGenerous: true, title: '慷慨的人', effectText: `效果：已赠送给对方 ${gc} 个爱心币`, desc: `已自动将 ${gc} 爱心币送入 TA 的小金库`, icon: '/images/plush/wallet.png', giftCoins: gc }
    } else {
      picked = pickWeightedGoods(pool, bb.price)
      d.bills.unshift({ id: uid('bl'), role: r, delta: -bb.price, reason: `心意转盘抽中：${picked.title}`, time: t })
      d.coupons.unshift({ id: uid('cp'), goodsId: picked.id, title: picked.title, desc: picked.desc, icon: picked.icon, owner: r, from: o, status: 'available', createdAt: t })
      pn('blindbox', `TA 抽中了「${picked.title}」`, '快去准备兑现这份惊喜吧~')
    }
    Object.assign(pt, { [`members.${r}.coins`]: d.members[r].coins, [`members.${o}.coins`]: d.members[o].coins, blindBox: d.blindBox, bills: d.bills, coupons: d.coupons, notifications: d.notifications })
    return { picked }
  },
  updateBlindBoxConfig: (d, r, o, p, pt) => { d.blindBox.price = Math.max(1, Number(p.price) || 30); d.blindBox.dailyLimit = Math.max(1, Number(p.dailyLimit) || 2); pt.blindBox = d.blindBox }
}
