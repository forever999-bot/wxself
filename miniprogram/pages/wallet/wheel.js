const haptic = require('../../utils/haptic')
const service = require('../../utils/service')
const { getIcon } = require('../../utils/assets')
const { submit } = require('../panel-state')
const { positiveInt } = require('./helpers')

module.exports = {
  openWheelModal() {
    if (this._busy || this.data.closing) return
    if (!this.data.wheelPool.length) return wx.showToast({ title: '先上架一张有库存的心意券', icon: 'none' })
    this.openSheet({ showWheelModal: true })
  },
  openBlindConfig() { const { price, dailyLimit } = this.data.blindBox; this.openSheet({ showBlindConfigModal: true, blindForm: { price: String(price), dailyLimit: String(dailyLimit) } }) },
  openWheelConfigFromModal() { if (this._busy) return; const { price, dailyLimit } = this.data.blindBox; this.setData({ showWheelModal: false, showBlindConfigModal: true, blindForm: { price: String(price), dailyLimit: String(dailyLimit) } }) },
  async onWheelDraw() {
    const wheel = this.selectComponent('#luckyWheel'), { price, remain } = this.data.blindBox
    if (this._busy || this.data.closing) { if (!this._drawing && wheel) wheel.abortSpin(); return }
    if (remain <= 0) { wheel && wheel.abortSpin(); return wx.showToast({ title: '今日转盘次数已用完', icon: 'none' }) }
    if (this.data.myCoins < price) { wheel && wheel.abortSpin(); return wx.showToast({ title: `爱心币不足，还差 ${price - this.data.myCoins} 币`, icon: 'none' }) }
    this._drawing = this._busy = true; this.setData({ busy: true })
    try {
      const res = await service.call('drawBlindBox')
      if (!res || !res.ok) { this._drawing = this._busy = false; this.setData({ busy: false }); wheel && wheel.abortSpin(); return wx.showToast({ title: (res && res.msg) || '抽取失败', icon: 'none' }) }
      this._pendingWheelHome = res
      if (!res.picked) { this.onWheelSettled(); if (wheel) wheel.abortSpin(); return wx.showToast({ title: '结果已同步，请查看账单', icon: 'none' }) }
      const ci = (res.home && res.home.themeConfig && res.home.themeConfig.customIcons) || {}, t = (res.picked && res.picked.gifted) || res.picked
      const picked = { ...res.picked, iconUrl: getIcon(t.icon, ci, t.title) }
      if (wheel && this.data.showWheelModal && !this.data.closing) wheel.spinTo(picked)
      else this.onWheelSettled()
    } catch (e) { this._drawing = this._busy = false; this.setData({ busy: false }); wheel && wheel.abortSpin(); wx.showToast({ title: '网络异常，请重试', icon: 'none' }) }
  },
  onWheelSettled() { const p = this._pendingWheelHome; this._pendingWheelHome = null; this._drawing = this._busy = false; this.setData({ busy: false }); if (p) this.applyHome(p) },
  saveBlindConfig() {
    haptic()
    const { price, dailyLimit } = this.data.blindForm
    if (!positiveInt(price) || !positiveInt(dailyLimit)) return wx.showToast({ title: '价格和次数都要填正整数', icon: 'none' })
    return submit(this, 'blind', () => service.call('updateBlindBoxConfig', { price: Number(price), dailyLimit: Number(dailyLimit) }), { failMsg: '保存失败', toast: '转盘设置已保存', onSuccess: () => this.closeAllModals() })
  }
}
