const service = require('./service')
const GLYPHS = ['♡', '♥', '✦', '🐾', '❀', '★'], COLORS = ['#F06D8D', '#F7A1B5', '#F6B97A', '#7DDBC0', '#9BC5E8', '#FFD166'], FRESH_MS = 12000
function pickHeroHome(home) {
  if (!home) return null
  const cfg = home.themeConfig || {}, m = home.members || {}, p = (s) => ({ name: (s && s.name) || '', avatar: (s && s.avatar) || '' })
  return { startDate: home.startDate || '', themeConfig: { theme: cfg.theme || '', bannerImg: cfg.bannerImg || '' }, members: { A: p(m.A), B: p(m.B) } }
}
function pageMeta(home, tabIndex, fallback) {
  const cfg = (home && home.themeConfig) || {}
  return { home: pickHeroHome(home), themeClass: cfg.theme === 'sky-mint' ? 'theme-sky' : '', pageTitle: tabIndex === null ? fallback : ((cfg.tabLabels && cfg.tabLabels[tabIndex]) || fallback) }
}
function diffSetData(ctx, next, cb) {
  const refs = ctx._sdRefs || (ctx._sdRefs = {}), sigs = ctx._sdSigs || (ctx._sdSigs = {}), out = {}, cur = ctx.data || {}
  let changed = 0
  for (const k in next) {
    const v = next[k], cv = cur[k]
    if (v === cv && (v === null || typeof v !== 'object')) { refs[k] = v; continue }
    if (v && typeof v === 'object') {
      if (v === cv) continue
      const sig = JSON.stringify(v)
      if (cv === refs[k] && sig === sigs[k]) continue
      sigs[k] = sig
    }
    refs[k] = v; out[k] = v; changed++
  }
  if (changed) ctx.setData(out, cb)
  else if (cb) cb()
}
function getCachedHome() {
  const g = getApp() && getApp().globalData
  return g && g.home ? { ok: true, home: g.home, myRole: g.myRole || 'A', chatlab: g.chatlab, chatlabDenied: !!g.chatlabDenied, _ver: g.stateVer } : null
}
async function loadHomeSWR(page, applyFn, { force = false, requireChatlab = false } = {}) {
  const req = page._homeReq = {}, g = getApp() && getApp().globalData, cached = !force ? getCachedHome() : null
  const okCache = cached && (!requireChatlab || cached.chatlab !== undefined)
  if (okCache && page._appliedVer !== cached._ver) { page._appliedVer = cached._ver; applyFn.call(page, cached) }
  if (!force && okCache && g && g.lastSyncAt && Date.now() - g.lastSyncAt < FRESH_MS) return cached
  const payload = requireChatlab ? { withChatlab: true, chatlabAt: (!force && g && g.chatlab && g.chatlab.syncedAt) || '' } : {}
  const res = await service.call('getHome', payload)
  if (req !== page._homeReq) return res
  if (res && res.ok) {
    if (res.chatlabUnchanged && g) res.chatlab = g.chatlab
    page._appliedVer = (g && g.stateVer) || 0
    applyFn.call(page, res)
  }
  return res
}
async function runAction(page, taskFn, { busyKey = '_busy', uiBusy = true, failMsg = '操作失败', toast = '', toastIcon = 'success', onSuccess, onError, apply = true } = {}) {
  if (page[busyKey]) return null
  page[busyKey] = true; if (uiBusy) page.setData({ busy: true })
  try {
    const res = await taskFn()
    if (!res || !res.ok) { if (onError) onError(res); wx.showToast({ title: (res && res.msg) || failMsg, icon: 'none' }); return null }
    if (onSuccess) onSuccess(res)
    if (toast) wx.showToast({ title: toast, icon: toastIcon })
    if (apply && page.applyHome) { const g = getApp() && getApp().globalData; page._appliedVer = (g && g.stateVer) || 0; page.applyHome(res) }
    return res
  } catch (err) { if (onError) onError(err); wx.showToast({ title: '网络异常，请重试', icon: 'none' }); return null }
  finally { page[busyKey] = false; if (uiBusy) page.setData({ busy: false }) }
}
function makeParticles(n, x, y, dMin, dSpan, dyOff, rotSpan, delayMax) {
  const base = Date.now(), out = new Array(n)
  for (let i = 0; i < n; i++) {
    const a = (6.283185 * i) / n + (Math.random() - 0.5) * 0.35, d = dMin + Math.random() * dSpan
    out[i] = { id: `${base}_${i}`, x, y, dx: Math.round(Math.cos(a) * d), dy: Math.round(Math.sin(a) * d - dyOff), rot: Math.round((Math.random() - 0.5) * rotSpan), size: Math.round(24 + Math.random() * 18), glyph: GLYPHS[i % GLYPHS.length], color: COLORS[i % COLORS.length], delay: Math.round(Math.random() * delayMax) }
  }
  return out
}
function spawnParticles(page, e) {
  const t = (e && e.touches && e.touches[0]) || (e && e.changedTouches && e.changedTouches[0]) || (e && e.detail) || {}
  page.setData({ particles: makeParticles(14, t.clientX || t.x || 187, t.clientY || t.y || 360, 55, 75, 24, 90, 80) })
  clearTimeout(page._particleTimer)
  page._particleTimer = setTimeout(() => page.setData({ particles: [] }), 800)
}
module.exports = { pickHeroHome, pageMeta, diffSetData, getCachedHome, loadHomeSWR, runAction, makeParticles, spawnParticles }
