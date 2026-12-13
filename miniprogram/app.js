const config = require('./config'), service = require('./utils/service'), SNAP_KEY = 'YOUME_HOME_SNAP_V1'
App({
  globalData: { statusBarHeight: 44, windowWidth: 375, home: null, myRole: 'A', chatlab: undefined, chatlabDenied: false, unreadCount: 0, stateVer: 0, lastSyncAt: 0 },
  onLaunch() {
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    this.globalData.statusBarHeight = win.statusBarHeight || 44
    this.globalData.windowWidth = win.windowWidth || 375
    if (config.useCloud && config.envId && wx.cloud) wx.cloud.init({ env: config.envId, traceUser: true })
    try { const snap = wx.getStorageSync(SNAP_KEY); if (snap && snap.home) { this.syncState(snap, true); this.globalData.lastSyncAt = 0 } } catch (e) {}
    service.call('getHome')
  },
  syncState(res, fromCache = false) {
    if (!res) return
    const g = this.globalData
    if (res.games && g.home) {
      for (const k in res.games) if (res.games[k] !== undefined) g.home[k] = res.games[k]
      g.stateVer += 1; return
    }
    if (!res.home) return
    g.home = res.home; g.myRole = res.myRole || 'A'
    if (res.chatlab !== undefined) g.chatlab = res.chatlab
    if (res.chatlabDenied !== undefined) g.chatlabDenied = !!res.chatlabDenied
    g.unreadCount = (res.home.notifications || []).filter((n) => n.to === g.myRole && !n.read).length
    g.stateVer += 1
    if (!fromCache) {
      g.lastSyncAt = Date.now()
      clearTimeout(this._saveT)
      this._saveT = setTimeout(() => wx.setStorage({ key: SNAP_KEY, data: { home: g.home, myRole: g.myRole, chatlab: g.chatlab, chatlabDenied: g.chatlabDenied } }), 250)
    }
    this.notifyTabBar()
  },
  clearCache() {
    const g = this.globalData
    g.home = null; g.chatlab = undefined; g.chatlabDenied = false; g.stateVer += 1; g.lastSyncAt = 0
    clearTimeout(this._saveT); wx.removeStorage({ key: SNAP_KEY })
  },
  notifyTabBar() { const p = getCurrentPages(), cur = p[p.length - 1]; if (cur && cur.syncPanels) cur.syncPanels() },
  setTabBarHidden(hidden) { const p = getCurrentPages(), cur = p[p.length - 1], bar = cur && cur.selectComponent('#dock'); if (bar) bar.setData({ hidden: !!hidden }) }
})
