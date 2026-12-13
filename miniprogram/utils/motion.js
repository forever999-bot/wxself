const enter = (p, i) => p.setData({ motion: i == null ? 'rise' : 'active' })
function finishSheet(p) {
  clearTimeout(p._sheetTimer)
  const st = p._sheetState
  if (!st) return
  p._sheetState = null; p.setData({ ...st, closing: false }); getApp().setTabBarHidden(false)
}
function closeSheet(p, st) {
  if (p._sheetState || !Object.keys(st).some((k) => p.data[k])) return
  p._sheetState = st
  if (!p.data.motion) return finishSheet(p)
  p.setData({ closing: true }); p._sheetTimer = setTimeout(() => finishSheet(p), 285)
}
function leave(p) {
  p.setData({ motion: '' }); finishSheet(p); clearTimeout(p._particleTimer)
  if (p.data.particles && p.data.particles.length) p.setData({ particles: [] })
}
function removeRow(p, id, req) {
  p.setData({ leavingId: id })
  return Promise.all([req, new Promise((r) => setTimeout(r, 250))]).then(([res]) => res).finally(() => p.setData({ leavingId: '' }))
}
function counter(from, to) {
  if (from === to || from == null) return [to]
  const n = Math.min(Math.abs(to - from), 12)
  return Array.from({ length: n + 1 }, (_, i) => Math.round(from + ((to - from) * i) / n))
}
module.exports = { enter, leave, closeSheet, removeRow, counter }
