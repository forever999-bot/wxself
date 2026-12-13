const { nowTime } = require('../common')

module.exports = {
  requestUseCoupon: (d, r, o, p, pt, pn) => {
    const c = d.coupons.find((x) => x.id === p.id)
    if (!c) return { ok: false, msg: '卡券不存在' }
    if (c.owner !== r) return { ok: false, msg: '仅持券人可发起使用' }
    if (c.status === 'pending') return { ok: false, msg: '已发起核销，等待 TA 确认' }
    if (c.status !== 'available') return { ok: false, msg: '该卡券已使用' }
    const note = String(p.note || '').trim().slice(0, 40)
    c.status = 'pending'; c.requestedAt = nowTime(); c.useNote = note; pt.coupons = d.coupons
    pn('verify_coupon', `TA 想使用「${c.title}」`, note ? `留言：${note}` : '点击确认核销这张心意券', { couponId: c.id })
  },
  cancelUseCoupon: (d, r, o, p, pt) => {
    const c = d.coupons.find((x) => x.id === p.id)
    if (!c || c.owner !== r || c.status !== 'pending') return { ok: false, msg: '当前无法撤回' }
    c.status = 'available'; delete c.requestedAt; delete c.useNote
    d.notifications.forEach((n) => { if (n.couponId === c.id && n.type === 'verify_coupon' && !n.handled) { n.read = n.handled = true; n.handledText = '对方已撤回使用申请' } })
    pt.coupons = d.coupons; pt.notifications = d.notifications
  },
  confirmCoupon: (d, r, o, p, pt, pn) => {
    const c = d.coupons.find((x) => x.id === p.couponId)
    if (!c) return { ok: false, msg: '卡券不存在' }
    if (c.owner === r) return { ok: false, msg: '需由 TA 确认核销' }
    if (c.status === 'used') return { ok: false, msg: '该卡券已核销' }
    if (c.status !== 'pending') return { ok: false, msg: '卡券未处于待核销状态' }
    c.status = 'used'; c.usedAt = nowTime()
    d.notifications.forEach((n) => { if (n.couponId === p.couponId && n.type === 'verify_coupon' && !n.handled) { n.read = n.handled = true; n.handledText = '✓ 已完成核销' } })
    pt.coupons = d.coupons; pn('coupon_done', `「${c.title}」已确认核销`, '祝你们拥有开心的一天 ♡')
  }
}
