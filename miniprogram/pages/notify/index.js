const { snapHeader } = require('../../utils/sticky-header')
const { enter, leave, removeRow } = require('../../utils/motion'), haptic = require('../../utils/haptic'), service = require('../../utils/service')
const { loadData, retryLoad, confirmOnce, submit } = require('../panel-state')
const { pageMeta, diffSetData, runAction } = require('../../utils/page'), registerPanel = require('../../utils/panel')
const TYPE_ICON = { coins: '/images/plush/bag1.png', mall: '/images/plush/bag1.png', blindbox: '/images/plush/star1.png', verify_coupon: '/images/plush/bell1.png', coupon_done: '/images/plush/heart1.png', wish: '/images/plush/star0.png', memory: '/images/plush/heart1.png', bomb_invite: '/images/plush/star1.png', emoji_invite: '/images/plush/star1.png' }
registerPanel({
  data: { home: null, myRole: 'A', themeClass: '', pageTitle: '动态', unreadCount: 0, list: [], openId: '', swipeReset: 0, busy: false, selectMode: false, selectedMap: {}, selectedCount: 0, allSelected: false },
  snapDetail(event) { if (!this.data.selectMode && !this.data.busy) snapHeader.call(this, event) },
  onShow() { enter(this, 2); this.loadData() },
  onHide() { leave(this); this._homeReq = null; this.closeSwipe(); this.exitSelectMode() },
  onUnload() { this.exitSelectMode() },
  openWallet() { haptic(); this.triggerEvent('navigate', { index: 1 }) },
  onPageScroll() { this.closeSwipe() },
  async onPullDownRefresh() { this.closeSwipe(); this.exitSelectMode(); await this.loadData(true) },
  loadData, retryLoad,
  applyHome(res) {
    if (!res || !res.ok) return
    const { home, myRole } = res, cMap = {}, bomb = home.bombGame || {}, emoji = home.emojiGame || {}
    ;(home.coupons || []).forEach((c) => { cMap[c.id] = c })
    const invCheck = (g, n, forMe) => !!(forMe && !n.handled && g.status === 'inviting' && g.invitee === myRole && (!n.roundId || g.roundId === n.roundId))
    const list = (home.notifications || []).map((n) => {
      const c = n.couponId ? cMap[n.couponId] : null, isForMe = n.to === myRole, req = n.type === 'verify_coupon'
      const isB = n.type === 'bomb_invite', isE = n.type === 'emoji_invite'
      const canAcceptBomb = isB && invCheck(bomb, n, isForMe), canAcceptEmoji = isE && invCheck(emoji, n, isForMe)
      const cancelled = /撤回/.test(n.handledText || '') || (req && !n.handled && c && c.status === 'available')
      const pending = req && !n.handled && c && c.status === 'pending'
      const done = n.type === 'coupon_done' || (req && (n.handled || (c && c.status === 'used')))
      const invStat = (g, can) => (can ? '待应战' : (n.handledText || (g.status === 'playing' && g.roundId === n.roundId ? '游戏进行中' : '已结束')))
      const status = isB ? invStat(bomb, canAcceptBomb) : isE ? invStat(emoji, canAcceptEmoji) : (cancelled ? '已撤回' : pending ? (isForMe ? '待处理' : '等待对方确认') : done ? '已完成' : req ? '已失效' : '')
      return { ...n, isForMe, status, canConfirm: !!(pending && isForMe), canAcceptBomb, canAcceptEmoji, title: req && !isForMe ? n.title.replace(/^TA/, '我') : n.title, content: req && n.content === '点击确认核销这张心意券' ? '' : n.content, iconUrl: TYPE_ICON[n.type] || '/images/plush/cat1.png' }
    }).sort((a, b) => Number(b.canConfirm || b.canAcceptBomb || b.canAcceptEmoji) - Number(a.canConfirm || a.canAcceptBomb || a.canAcceptEmoji))
    const extra = {}
    if (this.data.selectMode) {
      if (!list.length) this.exitSelectMode()
      else {
        const selectedMap = {}
        list.forEach((n) => { if (this.data.selectedMap[n.id]) selectedMap[n.id] = true })
        const selectedCount = Object.keys(selectedMap).length
        Object.assign(extra, { selectedMap, selectedCount, allSelected: selectedCount > 0 && selectedCount === list.length })
      }
    }
    this.closeSwipe()
    diffSetData(this, { ...pageMeta(home, 2, '动态'), myRole, unreadCount: list.filter((n) => n.isForMe && !n.read).length, list, ...extra })
  },
  syncUnread(list) {
    const unreadCount = list.filter((n) => n.isForMe && !n.read).length, g = getApp() && getApp().globalData
    if (g) { g.unreadCount = unreadCount; if (getApp().notifyTabBar) getApp().notifyTabBar() }
    this.setData({ list, unreadCount })
  },
  closeSwipe() { if (this.data.openId || this._swipeOpen) { this._swipeOpen = false; this.setData({ openId: '', swipeReset: this.data.swipeReset + 1 }) } },
  onSwipeArm() { haptic('medium') },
  onSwipeDelete({ id }) { this._swipeOpen = false; this.setData({ openId: '' }); this.requestDelete(id) },
  onSwipeState({ openId, slid, opened, closedOther }) {
    if (slid || closedOther) this._blockTapUntil = Date.now() + 160
    if (opened && openId !== this.data.openId) haptic()
    this._swipeOpen = !!openId
    if (openId !== this.data.openId) this.setData({ openId: openId || '' })
  },
  doDeleteNotify(id) {
    if (this._busy) return
    haptic()
    const prev = this.data.list, next = prev.filter((n) => n.id !== id)
    this.closeSwipe()
    return submit(this, 'delete', () => removeRow(this, id, service.call('deleteNotify', { id })), { uiBusy: false, failMsg: '删除失败', onSuccess: () => this.syncUnread(next), onError: () => this.syncUnread(prev) })
  },
  onDeleteNotify(e) { const id = e.currentTarget.dataset.id; if (!this.data.selectMode && this.data.openId === id) this.requestDelete(id) },
  requestDelete(id) {
    if (this._busy) return
    const it = (this.data.list || []).find((n) => n.id === id)
    if (!it) return
    this.closeSwipe()
    confirmOnce(this, { title: '删除这条动态？', confirmText: '删除', confirmColor: '#C93855', content: (it.canConfirm ? '这张心意券还没核销。' : '') + '删除后双方都将看不到这条动态。', success: ({ confirm }) => confirm && this.doDeleteNotify(id) })
  },
  markSingleRead(id) {
    if (this._busy) return
    const it = (this.data.list || []).find((n) => n.id === id)
    if (!it || !it.isForMe || it.read) return
    haptic()
    const prev = this.data.list
    this.syncUnread(prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
    return runAction(this, () => service.call('markRead', { id }), { uiBusy: false, onError: () => this.syncUnread(prev) })
  },
  enterSelectMode(id) {
    this.closeSwipe()
    const selectedMap = id ? { [id]: true } : {}, selectedCount = id ? 1 : 0
    getApp().setTabBarHidden(true)
    this.setData({ selectMode: true, selectedMap, selectedCount, allSelected: selectedCount > 0 && selectedCount === (this.data.list || []).length })
  },
  exitSelectMode() {
    if (!this.data.selectMode) return
    getApp().setTabBarHidden(false)
    this.setData({ selectMode: false, selectedMap: {}, selectedCount: 0, allSelected: false })
  },
  toggleSelect(id) {
    if (!id || this._busy) return
    haptic()
    const selectedMap = { ...this.data.selectedMap }
    if (selectedMap[id]) delete selectedMap[id]; else selectedMap[id] = true
    const selectedCount = Object.keys(selectedMap).length, total = (this.data.list || []).length
    this.setData({ selectedMap, selectedCount, allSelected: total > 0 && selectedCount === total })
  },
  onToggleSelectAll() {
    if (this._busy) return
    haptic()
    const list = this.data.list || []
    if (!list.length) return
    if (this.data.allSelected) return this.setData({ selectedMap: {}, selectedCount: 0, allSelected: false })
    const selectedMap = {}; list.forEach((n) => { selectedMap[n.id] = true })
    this.setData({ selectedMap, selectedCount: list.length, allSelected: true })
  },
  onBatchDelete() {
    if (this._busy) return
    const ids = Object.keys(this.data.selectedMap || {})
    if (!ids.length) return
    const idSet = new Set(ids), hasP = (this.data.list || []).some((n) => idSet.has(n.id) && n.canConfirm)
    confirmOnce(this, {
      title: '删除所选动态？', confirmText: '删除', confirmColor: '#C93855', content: hasP ? `已选 ${ids.length} 条动态（含未核销心意券），确定删除吗？` : `删除后，双方都将看不到这 ${ids.length} 条动态。`,
      success: ({ confirm }) => {
        if (!confirm) return
        haptic('medium')
        const prev = this.data.list, next = prev.filter((n) => !idSet.has(n.id))
        runAction(this, () => service.call('deleteNotify', { ids }), { failMsg: '删除失败', toast: `已删除 ${ids.length} 条动态`, toastIcon: 'none', onSuccess: () => { this.exitSelectMode(); this.syncUnread(next) }, onError: () => this.syncUnread(prev) })
      }
    })
  },
  onLongPressNotify(e) {
    if (this._busy) return
    this._ignoreTapUntil = Date.now() + 500
    const id = e.currentTarget.dataset.id
    if (!(this.data.list || []).some((n) => n.id === id)) return
    if (this.data.selectMode) return this.toggleSelect(id)
    haptic('medium'); this.enterSelectMode(id)
  },
  onTapNotify(e) {
    if (this._ignoreTapUntil && Date.now() < this._ignoreTapUntil) return
    if (this.data.selectMode) return this.toggleSelect(e.currentTarget.dataset.id)
    if (Date.now() < this._blockTapUntil) return
    if (this.data.openId) return this.closeSwipe()
    this.markSingleRead(e.currentTarget.dataset.id)
  },
  markAllRead() {
    this.closeSwipe()
    if (!this.data.unreadCount || this._busy) return
    haptic()
    const prev = this.data.list
    this.syncUnread(prev.map((n) => (n.isForMe ? { ...n, read: true } : n)))
    return runAction(this, () => service.call('markAllRead'), { toast: '已全部标为已读', toastIcon: 'none', onError: () => this.syncUnread(prev) })
  },
  onConfirmCoupon(e) {
    if (this.data.selectMode) return this.toggleSelect(e.currentTarget.dataset.id)
    if (Date.now() < this._blockTapUntil) return
    this.closeSwipe()
    if (this._busy) return
    haptic()
    const couponId = e.currentTarget.dataset.couponId
    confirmOnce(this, { title: '确认核销', confirmText: '核销', content: '确定已兑现并核销这张心意券吗？', success: ({ confirm }) => confirm && submit(this, couponId, () => service.call('confirmCoupon', { couponId }), { failMsg: '核销失败', toast: '已确认核销 ♡', onSuccess: () => haptic('medium') }) })
  },
  onAcceptGame(e) {
    if (this.data.selectMode || Date.now() < this._blockTapUntil || this._busy) return
    this.closeSwipe(); haptic('medium')
    const game = e.currentTarget.dataset.game
    return submit(this, e.currentTarget.dataset.id, () => service.call(game === 'bomb' ? 'bombGame' : 'emojiGame', { op: 'accept' }), { failMsg: '邀请已失效', toast: '已接受，进入游戏！', onSuccess: () => this.triggerEvent('navigate', { index: 4, gameId: game }) })
  }
})
