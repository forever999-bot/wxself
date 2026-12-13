const haptic = require('../utils/haptic'), { buildTabs } = require('../utils/tabs')
Component({
  options: { multipleSlots: true },
  data: { selected: 0, hidden: false, unread: 0, popIdx: -1, themeClass: '', tabs: buildTabs(), dockRect: null },
  lifetimes: { attached() { this.syncFromApp() }, ready() { this.measure() }, detached() { clearTimeout(this._popTimer) } },
  pageLifetimes: { show() { this.measure() }, resize() { this.measure() } },
  methods: {
    syncFromApp() {
      const app = getApp(), g = app && app.globalData
      if (!g) return
      const cfg = (g.home && g.home.themeConfig) || {}, unread = g.unreadCount || 0, themeClass = cfg.theme === 'sky-mint' ? 'theme-sky' : ''
      const sig = `${unread}|${themeClass}|${(cfg.tabLabels || []).join(',')}|${(cfg.tabIcons || []).join(',')}`
      if (this._syncSig === sig) return
      this._syncSig = sig
      this.setData({ tabs: buildTabs(cfg.tabLabels, cfg.tabIcons), unread, themeClass })
    },
    measure() {
      this.createSelectorQuery().select('.tabbar-inner').boundingClientRect((r) => {
        if (r && r.width) this.setData({ dockRect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, count: this.data.tabs.length, mode: 'dock' } })
      }).exec()
    },
    onSliderTick({ warm } = {}) {
      if (warm && !this._dockWarmed) { this._dockWarmed = true; this.triggerEvent('warm') }
      haptic()
    },
    onSliderSelect({ index, fromTap }) { if (fromTap) haptic(); this.selectTab(index) },
    selectTab(index) {
      if (!this.data.tabs[index]) return
      const changed = index !== this.data.selected
      this.setData({ selected: index, popIdx: changed ? index : this.data.popIdx })
      if (changed) {
        clearTimeout(this._popTimer)
        this._popTimer = setTimeout(() => this.setData({ popIdx: -1 }), 380)
        this.triggerEvent('change', { index })
      }
    }
  }
})
