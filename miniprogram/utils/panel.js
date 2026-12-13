const { layoutHeader, captureHeaderReader, openHeaderMine, snapHeader } = require('./sticky-header')

module.exports = ({ data, onReady, onUnload, afterHeaderResize, ...methods }) => Component({
  options: { styleIsolation: 'apply-shared' },
  data: { geometry: layoutHeader(), refreshing: false, refreshDone: 0, pullTop: getApp().globalData.statusBarHeight + 6, ...data },
  lifetimes: {
    ready() { captureHeaderReader.call(this); if (onReady) onReady.call(this) },
    detached() { if (onUnload) onUnload.call(this) }
  },
  pageLifetimes: {
    resize() { this.setData({ geometry: layoutHeader() }, afterHeaderResize && (() => afterHeaderResize.call(this))) }
  },
  methods: {
    openHeaderMine,
    snapDetail: snapHeader,
    ...methods,
    async refreshPanel() {
      if (this.data.refreshing) return
      this.setData({ refreshing: true })
      try { await this.onPullDownRefresh() }
      finally { this.setData({ refreshing: false, refreshDone: this.data.refreshDone + 1 }) }
    }
  }
})
