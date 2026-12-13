const haptic = require('./haptic')

function layoutHeader() {
  const api = typeof wx === 'undefined' ? {} : wx
  const { windowWidth: w = 375, windowHeight: h = 667, statusBarHeight: sb = 20 } =
    (api.getWindowInfo ? api.getWindowInfo() : api.getSystemInfoSync ? api.getSystemInfoSync() : {}) || {}
  const menu = (api.getMenuButtonBoundingClientRect && api.getMenuButtonBoundingClientRect()) || {}
  const navCenter = menu.height ? menu.top + menu.height / 2 : sb + 22
  const navHeight = Math.round(2 * navCenter - sb), range = Math.max(1, Math.round(Math.min(240, w * 0.5, h * 0.4)))
  const coverTop = navHeight + 9
  const heroHeight = coverTop + range, titleY = Math.max(navCenter, heroHeight - 76)
  const gutter = w * 34 / 750
  return { gutter, cardWidth: w - 2 * gutter, navCenter, navHeight, coverTop, range, heroHeight, titleY, travel: titleY - navCenter, center: w / 2 }
}

function captureHeaderReader() {
  this.createSelectorQuery().select('.reader').node(result => { this._reader = result && result.node }).exec()
}

function snapHeader({ speed, offset }) {
  const { range } = this.data.geometry
  if (!this._reader || typeof this._reader.scrollTo !== 'function' || !Number.isFinite(offset) || offset <= 0 || offset >= range) return
  const collapse = Math.abs(speed) >= 0.35 ? speed > 0 : offset >= range / 2
  const dist = collapse ? range - offset : offset
  this._reader.scrollTo({ top: collapse ? range : 0.01, duration: Math.round(150 + 120 * dist / range), animated: true })
}

function openHeaderMine() {
  const now = Date.now()
  if (this._headerNavAt && now - this._headerNavAt < 500) return
  this._headerNavAt = now
  haptic()
  wx.navigateTo({ url: '/pages/mine/index' })
}

module.exports = { layoutHeader, captureHeaderReader, snapHeader, openHeaderMine }
