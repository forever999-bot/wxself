const { DEFAULT_TABS } = require('../../utils/tabs'), GAMES_TAB = 4
Page({
  data: { mounted: DEFAULT_TABS.map((_, i) => i === 0) },
  onReady() {
    this.dock = this.selectComponent('#dock')
    this.active = 0
    this.ready = true
    this.onShow()
  },
  onUnload() { this._visible = false; clearTimeout(this._warmTimer) },
  panel(i) { return this.selectComponent('#panel' + i) },
  mount(i, cb) {
    if (this.data.mounted[i]) return cb && cb()
    this.setData({ ['mounted[' + i + ']']: true }, cb)
  },
  warmForDrag() {
    clearTimeout(this._warmTimer)
    if (this._visible && this.data.mounted.some((mounted) => !mounted)) {
      this.setData({ mounted: DEFAULT_TABS.map(() => true) })
    }
  },
  showActivePanel() {
    if (!this._visible || (this.active === GAMES_TAB && !this._gamesReady)) return
    const panel = this.panel(this.active)
    if (panel && panel !== this._shownPanel) {
      this._shownPanel = panel
      if (panel.onShow) panel.onShow()
    }
    if (this.active === GAMES_TAB) this.openPendingGame()
  },
  hideActivePanel() {
    const panel = this._shownPanel
    this._shownPanel = null
    if (panel && panel.onHide) panel.onHide()
  },
  onShow() {
    if (!this.ready) return
    this._visible = true
    this.syncPanels()
    this.showActivePanel()
    if (this.active === 0 && !this.data.mounted[1]) {
      clearTimeout(this._warmTimer)
      this._warmTimer = setTimeout(() => { if (this._visible && this.active === 0) this.mount(1) }, 900)
    }
  },
  onHide() {
    this._visible = false
    clearTimeout(this._warmTimer)
    this.hideActivePanel()
  },
  syncPanels() { if (this.dock) this.dock.syncFromApp() },
  openPendingGame() {
    const id = this._pendingGameId, panel = this.panel(GAMES_TAB)
    if (!id || !this._visible || this.active !== GAMES_TAB || !this._gamesReady || !panel || !panel.openGameById) return
    this._pendingGameId = ''
    panel.openGameById(id)
  },
  onGamesReady() {
    this._gamesReady = true
    if (this.active === GAMES_TAB) this.showActivePanel()
  },
  changePanel({ detail: { index } }) {
    if (!DEFAULT_TABS[index] || this.active === index) return
    clearTimeout(this._warmTimer)
    this.hideActivePanel()
    if (index !== GAMES_TAB) this._pendingGameId = ''
    this.active = index
    this.mount(index, () => { if (this.active === index) this.showActivePanel() })
  },
  navigate({ detail } = {}) {
    const { index, gameId } = detail || {}
    if (!this.dock || !DEFAULT_TABS[index]) return
    if (index === GAMES_TAB && gameId) this._pendingGameId = gameId
    this.dock.selectTab(index)
    this.openPendingGame()
  },
  onShareAppMessage() { const p = this.active === 0 && this.panel(0); return p ? p.onShareAppMessage() : { title: 'Youme', path: '/pages/home/index' } }
})
