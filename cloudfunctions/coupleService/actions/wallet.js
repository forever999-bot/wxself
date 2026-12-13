const { nowTime, uid } = require('../common')

module.exports = {
  adjustCoins: (d, r, o, p, pt, pn) => {
    const delta = Number(p.delta) || 0
    if (!delta) return { ok: false, msg: '分值不能为 0' }
    d.members[o].coins = Math.max(0, d.members[o].coins + delta)
    const label = delta > 0 ? `TA 给你加了 ${delta} 爱心币` : `TA 扣除了 ${Math.abs(delta)} 爱心币`
    d.bills.unshift({ id: uid('bl'), role: o, delta, reason: `${p.reason || label}`, time: nowTime() })
    pt[`members.${o}.coins`] = d.members[o].coins; pt.bills = d.bills
    pn('coins', label, p.reason || '来自小金库的爱意变动')
  },
  addGoods: (d, r, o, p, pt) => {
    d.goods.unshift({ id: uid('gd'), title: p.title, desc: p.desc || '', price: Number(p.price) || 50, stock: p.stock === '' || p.stock === undefined ? -1 : Number(p.stock), limitPerUser: Number(p.limitPerUser) || 0, owner: r, icon: p.icon || 'cake', usedRule: p.usedRule || '每次使用 1 张，需要 TA 确认' })
    pt.goods = d.goods
  },
  updateGoods: (d, r, o, p, pt) => {
    const g = d.goods.find((x) => x.id === p.id)
    if (!g) return { ok: false, msg: '商品不存在' }
    if (g.owner !== r) return { ok: false, msg: '只能修改自己上架的心意' }
    const title = String(p.title || '').trim(), price = Math.floor(Number(p.price))
    if (!title) return { ok: false, msg: '名称不能为空' }
    if (!price || price < 1) return { ok: false, msg: '价格需为正整数' }
    g.title = title; g.price = price; g.customEdited = true
    if (p.desc !== undefined) g.desc = String(p.desc || '').trim()
    if (p.stock !== undefined) g.stock = p.stock === '' || p.stock === null ? -1 : Math.max(-1, Math.floor(Number(p.stock)))
    if (p.icon) g.icon = p.icon
    pt.goods = d.goods
  },
  deleteGoods: (d, r, o, p, pt) => {
    const g = d.goods.find((x) => x.id === p.id)
    if (!g) return { ok: false, msg: '商品不存在' }
    if (g.owner !== r) return { ok: false, msg: '只能下架自己上架的心意' }
    d.goods = d.goods.filter((x) => x.id !== p.id); pt.goods = d.goods
  },
  buyOrGiftGoods: (d, r, o, p, pt, pn) => {
    const g = d.goods.find((x) => x.id === p.id)
    if (!g) return { ok: false, msg: '商品不存在' }
    if (g.stock === 0) return { ok: false, msg: '库存不足' }
    const isGift = p.mode === 'gift'
    if (!isGift) {
      if (d.members[r].coins < g.price) return { ok: false, msg: '爱心币不足' }
      d.members[r].coins -= g.price; d.bills.unshift({ id: uid('bl'), role: r, delta: -g.price, reason: `兑换：${g.title}`, time: nowTime() })
      pt[`members.${r}.coins`] = d.members[r].coins; pt.bills = d.bills
    }
    if (g.stock > 0) { g.stock -= 1; pt.goods = d.goods }
    d.coupons.unshift({ id: uid('cp'), goodsId: g.id, title: g.title, desc: g.desc, icon: g.icon, owner: isGift ? o : r, from: isGift ? r : g.owner, status: 'available', createdAt: nowTime() })
    pt.coupons = d.coupons; pn('mall', isGift ? `TA 送你一张「${g.title}」` : `TA 兑换了「${g.title}」`, g.desc)
  }
}
