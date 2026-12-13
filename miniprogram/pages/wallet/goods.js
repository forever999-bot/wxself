const haptic = require('../../utils/haptic')
const service = require('../../utils/service')
const { removeRow } = require('../../utils/motion')
const { spawnParticles } = require('../../utils/page')
const { confirmOnce, submit } = require('../panel-state')
const { positiveInt, filterGoods } = require('./helpers')

module.exports = {
  switchFilter(e) { haptic(); const filter = e.currentTarget.dataset.filter; this.setData({ filter, goodsList: filterGoods(this._allGoods || [], filter) }) },
  openAddGoodsModal() { this.openSheet({ showAddGoodsModal: true, editingGoodsId: '', goodsForm: { title: '', desc: '', price: '60', stock: '5', icon: 'cake' } }) },
  openGoodsDetail(e) {
    if (this._ignoreTapUntil && Date.now() < this._ignoreTapUntil) return
    const item = this.data.goodsList.find((g) => g.id === e.currentTarget.dataset.id)
    if (item) this.openSheet({ detailGoods: item })
  },
  openGoodsEditor(item) {
    if (!item || !item.isMine) return wx.showToast({ title: '只能管理自己上架的心意', icon: 'none' })
    this.openSheet({ detailGoods: null, showAddGoodsModal: true, editingGoodsId: item.id, goodsForm: { title: item.title || '', desc: item.desc || '', price: String(item.price || 1), stock: item.stock < 0 ? '' : String(item.stock), icon: item.icon || 'cake' } })
  },
  onLongPressGoods(e) {
    this._ignoreTapUntil = Date.now() + 500
    const item = this.data.goodsList.find((g) => g.id === e.currentTarget.dataset.id)
    if (!item) return
    if (!item.isMine) { haptic(); return wx.showToast({ title: '只能管理自己上架的心意', icon: 'none' }) }
    haptic('medium'); spawnParticles(this, e)
    wx.showActionSheet({ itemList: ['编辑心意', '下架删除'], success: ({ tapIndex }) => tapIndex === 0 ? this.openGoodsEditor(item) : this.confirmDeleteGoods(item) })
  },
  openEditFromDetail() { const it = this.data.detailGoods; if (it && it.isMine) this.openGoodsEditor(it) },
  deleteEditGoods() { if (this.data.editingGoodsId) this.confirmDeleteGoods({ id: this.data.editingGoodsId, title: this.data.goodsForm.title }) },
  confirmDeleteGoods(item) {
    if (!item || !item.id || this._busy) return
    haptic()
    confirmOnce(this, { title: '下架心意券', confirmText: '下架', content: `确定要下架删除「${item.title}」吗？`, confirmColor: '#C93855', success: ({ confirm }) => confirm && submit(this, 'delete', () => removeRow(this, item.id, service.call('deleteGoods', { id: item.id })), { failMsg: '下架失败', toast: '已下架', toastIcon: 'none', onSuccess: () => this.closeAllModals() }) })
  },
  onActionGoods(e) {
    if (this._busy) return
    haptic()
    const { id, mode } = e.currentTarget.dataset, item = (this._allGoods || this.data.goodsList).find((g) => g.id === id), isGift = mode === 'gift'
    if (!item) return
    if (item.stock === 0) return wx.showToast({ title: '该心意券已兑完', icon: 'none' })
    if (!isGift && this.data.myCoins < item.price) return wx.showToast({ title: `爱心币不足，还差 ${item.price - this.data.myCoins} 币`, icon: 'none' })
    confirmOnce(this, { title: isGift ? '赠送心意券' : '兑换心意券', content: isGift ? `确定将 1 张「${item.title}」赠送给 TA 吗？` : `确定消耗 ${item.price} 爱心币兑换「${item.title}」吗？（当前余额 ${this.data.myCoins}）`, success: ({ confirm }) => confirm && submit(this, id, () => service.call('buyOrGiftGoods', { id, mode }), { toast: isGift ? '已赠送给 TA' : '兑换成功，已入卡包', onSuccess: () => { this.closeAllModals(); haptic('medium'); spawnParticles(this, e) } }) })
  },
  pickGoodsIcon(e) { haptic(); this.setData({ 'goodsForm.icon': e.currentTarget.dataset.icon }) },
  submitGoods() {
    haptic()
    const { title, desc, price, stock, icon } = this.data.goodsForm, id = this.data.editingGoodsId, name = (title || '').trim(), num = Math.floor(Number(price))
    if (!name) return wx.showToast({ title: '请填写心意名称', icon: 'none' })
    if (!positiveInt(price)) return wx.showToast({ title: '请输入有效价格', icon: 'none' })
    const quantity = String(stock ?? '').trim()
    if (quantity && (!/^\d+$/.test(quantity) || !Number.isSafeInteger(Number(quantity)))) return wx.showToast({ title: '库存请填非负整数或留空', icon: 'none' })
    const p = { title: name, desc: (desc || '').trim(), price: num, stock: quantity === '' ? -1 : Number(quantity), icon }
    return submit(this, 'goods', () => service.call(id ? 'updateGoods' : 'addGoods', id ? { id, ...p } : p), { failMsg: id ? '修改失败' : '上架失败', toast: id ? '已修改' : '已上架心意', onSuccess: () => this.closeAllModals() })
  }
}
