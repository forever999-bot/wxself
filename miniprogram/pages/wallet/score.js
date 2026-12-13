const haptic = require('../../utils/haptic')
const service = require('../../utils/service')
const { submit } = require('../panel-state')
const { positiveInt } = require('./helpers')

module.exports = {
  updateScorePreview() {
    const { amount, sign } = this.data.scoreForm, current = this.data.taCoins
    const valid = positiveInt(amount) && Number.isSafeInteger(current + sign * Number(amount))
    const next = valid ? current + sign * Number(amount) : current
    this.setData({ scoreValid: valid && next >= 0, scoreHint: !valid ? '请输入正整数' : next < 0 ? '扣分不能超过 TA 的余额' : `TA 的余额：${current} → ${next} 爱心币` })
  },
  openScoreModal(e) {
    const sign = Number(e.currentTarget.dataset.sign)
    if (sign < 0 && !this.data.taCoins) return wx.showToast({ title: 'TA 还没有可扣的爱心币', icon: 'none' })
    this.openSheet({ showScoreModal: true, scoreForm: { sign, amount: String(sign < 0 ? Math.min(20, this.data.taCoins) : 20), reason: '' } })
    this.updateScorePreview()
  },
  submitScore() {
    if (this._busy || !this.data.showScoreModal || this.data.closing) return
    const { sign, amount, reason } = this.data.scoreForm
    this.updateScorePreview()
    if (!this.data.scoreValid) return wx.showToast({ title: this.data.scoreHint, icon: 'none' })
    haptic()
    return submit(this, 'score', () => service.call('adjustCoins', { delta: sign * Number(amount), reason: reason.trim() }), { toast: sign > 0 ? '已给 TA 加分 ♡' : '已记录扣分', onSuccess: () => this.closeAllModals() })
  }
}
