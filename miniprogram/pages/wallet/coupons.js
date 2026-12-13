const haptic = require('../../utils/haptic')
const service = require('../../utils/service')
const { spawnParticles } = require('../../utils/page')
const { confirmOnce, submit } = require('../panel-state')

module.exports = {
  onCouponOp(e) {
    if (this._busy) return
    haptic()
    const { id, op } = e.currentTarget.dataset
    const c = (op === 'verify' ? this.data.pendingVerifyCoupons : this.data.myCoupons).find((x) => x.id === id), title = (c && c.title) || '心意券'
    if (!c || (op === 'use' ? c.status !== 'available' : c.status !== 'pending')) return wx.showToast({ title: '卡券状态已变化，请刷新', icon: 'none' })
    if (op === 'use') confirmOnce(this, { title: `使用「${title}」`, editable: true, placeholderText: '可选：给 TA 留句话（如时间/要求）', confirmText: '发起核销', success: ({ confirm, content }) => confirm && submit(this, id, () => service.call('requestUseCoupon', { id, note: (content || '').trim() }), { toast: '已向 TA 发起核销确认', toastIcon: 'none' }) })
    else if (op === 'cancel') confirmOnce(this, { title: '撤回使用申请', content: `确定撤回「${title}」的核销申请吗？撤回后卡券恢复可用。`, success: ({ confirm }) => confirm && submit(this, id, () => service.call('cancelUseCoupon', { id }), { failMsg: '撤回失败', toast: '已撤回，卡券恢复可用', toastIcon: 'none' }) })
    else confirmOnce(this, { title: '确认核销', content: `确定已兑现并核销 TA 的「${title}」吗？`, success: ({ confirm }) => confirm && submit(this, id, () => service.call('confirmCoupon', { couponId: id }), { failMsg: '核销失败', toast: '已确认核销 ♡', onSuccess: () => { haptic('medium'); spawnParticles(this, e) } }) })
  }
}
