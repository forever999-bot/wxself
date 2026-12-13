const { invitationCard } = require('../../utils/invites')
const { enter, leave, closeSheet, removeRow } = require('../../utils/motion'), haptic = require('../../utils/haptic'), service = require('../../utils/service')
const { ASSETS, getCover } = require('../../utils/assets'), { computeAnnivMeta, daysBetween, todayStr, toUtcMs } = require('../../utils/date')
const { snapHeader } = require('../../utils/sticky-header')
const { pageMeta, diffSetData, spawnParticles } = require('../../utils/page'), registerPanel = require('../../utils/panel')
const { loadData, retryLoad, confirmOnce, submit } = require('../panel-state')
const COVERS = [{ key: 'annivSea', name: '双猫捧花', src: '/images/plush/mine.png' }, { key: 'annivSunset', name: '双猫送信', src: ASSETS.catCouple }]
const emptyAnniv = () => ({ id: '', title: '', date: todayStr(), cover: 'annivSea' })
registerPanel({
  haptic,
  data: {
    defaultBanner: ASSETS.banner, avatars: [ASSETS.avatarA, ASSETS.avatarB], togetherDays: 0,
    home: null, myRole: 'A', themeClass: '', pageTitle: '我们', nextAnniv: null, annivList: [], annivCovers: COVERS, catCoupleImg: '', annivCardImg: '', memories: [], busy: false, pickingPhoto: false, memoryReady: false, annivReady: false, showAnnivModal: false, annivForm: emptyAnniv(), particles: [], showMemoryModal: false, memoryForm: { title: '', content: '', photo: '' }
  },
  snapDetail(event) {
    if (!this.data.showAnnivModal && !this.data.showMemoryModal && !this.data.closing) snapHeader.call(this, event)
  },
  onShow() { enter(this, 0); if (this.data.showMemoryModal) getApp().setTabBarHidden(true); this.loadData() },
  onHide() { leave(this); this._homeReq = null; if (!this.data.showMemoryModal) this.closeModals() },
  async onPullDownRefresh() { await this.loadData(true) },
  loadData, retryLoad,
  onShareAppMessage() { return invitationCard(this._home) },
  applyHome(res) {
    if (!res || !res.ok) return
    const { home, myRole } = res, cfg = home.themeConfig || {}, today = toUtcMs()
    this._home = home
    let upcoming
    const list = (home.anniversaries || []).map((a) => {
      const meta = computeAnnivMeta(a.date, today), cov = COVERS.find((c) => c.key === (a.cover || 'annivSea'))
      const item = { ...a, meta, coverUrl: cov ? cov.src : getCover(a.cover) }
      if (meta.diff >= 0 && (!upcoming || meta.diff < upcoming.meta.diff)) upcoming = item
      return item
    })
    const meta = pageMeta(home, 0, '我们')
    const roles = myRole === 'B' ? ['B', 'A'] : ['A', 'B']
    diffSetData(this, {
      ...meta, myRole, nextAnniv: upcoming || list[0] || null, annivList: list,
      avatars: roles.map(role => meta.home.members[role].avatar || ASSETS['avatar' + role]),
      togetherDays: home.startDate ? Math.max(1, daysBetween(home.startDate) + 1) : 0,
      catCoupleImg: cfg.catCoupleImg || '', annivCardImg: cfg.annivCardImg || '',
      memories: home.memories || []
    })
  },
  onField(e) {
    if (this._busy || this.data.closing) return
    const path = e.currentTarget.dataset.path, value = e.detail.value, patch = { [path]: value }
    if (path === 'memoryForm.title') patch.memoryReady = !!value.trim()
    if (path === 'annivForm.title') patch.annivReady = !!value.trim()
    this.setData(patch)
  },
  closeModals(e) { if (e && (this._busy || this.data.pickingPhoto)) return; if (e) haptic(); closeSheet(this, { showAnnivModal: false, showMemoryModal: false }) },
  openAnnivModal(target) {
    if (this._busy || this.data.closing || this.data.showAnnivModal || this.data.showMemoryModal) return
    haptic(); getApp().setTabBarHidden(true)
    const f = target && target.id && target.date ? { id: target.id, title: target.title, date: target.date, cover: target.cover || 'annivSea' } : emptyAnniv()
    this.setData({ showAnnivModal: true, annivForm: f, annivReady: !!f.title.trim() })
  },
  pickAnnivCover(e) { if (this._busy) return; haptic(); this.setData({ 'annivForm.cover': e.currentTarget.dataset.cover }) },
  submitAnniv() {
    if (this._busy || !this.data.showAnnivModal || this.data.closing) return
    haptic()
    const { id, title, date, cover } = this.data.annivForm
    if (!title.trim()) return wx.showToast({ title: '请输入纪念日名称', icon: 'none' })
    const p = { title: title.trim(), date, cover: cover || 'annivSea' }
    return submit(this, 'anniversary', () => service.call(id ? 'updateAnniversary' : 'addAnniversary', id ? { id, ...p } : p), { failMsg: id ? '修改失败' : '添加失败', toast: id ? '已修改纪念日' : '已添加纪念日', onSuccess: () => this.closeModals() })
  },
  onTapNextAnniv() { this.openAnnivModal(this.data.nextAnniv) },
  onTapAnniv(e) { if (this._ignoreAnnivTapUntil && Date.now() < this._ignoreAnnivTapUntil) return; const t = (this.data.annivList || []).find((a) => a.id === e.currentTarget.dataset.id); if (t) this.openAnnivModal(t) },
  onLongPressAnniv(e) {
    haptic('medium'); this._ignoreAnnivTapUntil = Date.now() + 500; spawnParticles(this, e)
    const t = (this.data.annivList || []).find((a) => a.id === e.currentTarget.dataset.id)
    if (t) wx.showActionSheet({ itemList: ['编辑纪念日', '删除纪念日'], success: ({ tapIndex }) => tapIndex === 0 ? this.openAnnivModal(t) : this.confirmDeleteAnniv(t) })
  },
  deleteEditAnniv() { this.confirmDeleteAnniv(this.data.annivForm) },
  confirmDeleteAnniv(t) {
    if (!t || !t.id || this._busy) return
    haptic()
    confirmOnce(this, { confirmText: '删除', title: '删除纪念日', content: `确定要删除「${t.title}」吗？`, confirmColor: '#C93855', success: ({ confirm }) => confirm && submit(this, 'delete', () => removeRow(this, t.id, service.call('deleteAnniversary', { id: t.id })), { failMsg: '删除失败', toast: '已删除纪念日', toastIcon: 'none', onSuccess: () => this.closeModals() }) })
  },
  openMemoryModal() {
    if (this._busy || this.data.closing || this.data.showAnnivModal || this.data.showMemoryModal) return
    haptic(); getApp().setTabBarHidden(true)
    this.setData({ showMemoryModal: true, memoryReady: false, memoryForm: { title: '', content: '', photo: '' } })
  },
  chooseMemoryPhoto() {
    if (this._busy || this.data.pickingPhoto || this.data.closing) return
    haptic()
    this.setData({ pickingPhoto: true })
    wx.chooseMedia({
      count: 1, mediaType: ['image'],
      success: async ({ tempFiles }) => {
        try {
          const photo = await service.uploadImage(tempFiles[0].tempFilePath)
          if (this.data.showMemoryModal) this.setData({ 'memoryForm.photo': photo })
        } catch (_) { wx.showToast({ title: '上传失败，请重新选择照片', icon: 'none' }) }
        finally { this.setData({ pickingPhoto: false }) }
      },
      fail: ({ errMsg }) => {
        this.setData({ pickingPhoto: false })
        if (!/cancel/i.test(errMsg || '')) wx.showToast({ title: '无法选图，请检查相册权限', icon: 'none' })
      }
    })
  },
  clearMemoryPhoto() { if (this._busy || this.data.pickingPhoto) return; haptic(); this.setData({ 'memoryForm.photo': '' }) },
  previewMemoryPhoto(e) { const u = e.currentTarget.dataset.url; if (u) wx.previewImage({ current: u, urls: [u] }) },
  submitMemory() {
    if (this._busy || !this.data.showMemoryModal || this.data.pickingPhoto || this.data.closing) return
    haptic()
    const { title, content, photo } = this.data.memoryForm
    if (!title.trim()) return wx.showToast({ title: '请填写回忆标题', icon: 'none' })
    return submit(this, 'memory', () => service.call('addMemory', { title: title.trim(), content: content.trim(), photo }), { failMsg: '发布失败', toast: '已记录回忆', onSuccess: () => this.setData({ memoryReady: false, memoryForm: { title: '', content: '', photo: '' } }) })
  },
  onLongPressMemory(e) {
    if (this._busy || this.data.pickingPhoto) return
    const { id, title } = e.currentTarget.dataset
    if (!id) return
    haptic('medium')
    wx.showActionSheet({ itemList: ['删除这条回忆'], success: ({ tapIndex }) => tapIndex === 0 && confirmOnce(this, { confirmText: '删除', title: '删除回忆', content: `确定要删除「${title || '这条回忆'}」吗？`, confirmColor: '#C93855', success: ({ confirm }) => confirm && submit(this, 'delete', () => removeRow(this, id, service.call('deleteMemory', { id })), { failMsg: '删除失败', toast: '已删除回忆', toastIcon: 'none', onSuccess: () => haptic('medium') }) }) })
  }
})
