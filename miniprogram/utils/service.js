const { normalizeTabs } = require('./tabs'), config = require('../config'), DEBUG_KEY = 'YOUME_DEBUG_LOCAL_V1'
let _localFlag = null, _mockDb = null
const inflight = {}
const getMockDb = () => _mockDb || (_mockDb = require('./mockDb'))
const isLocalMode = () => (!config.useCloud || !config.envId || !wx.cloud) || (_localFlag === null ? (_localFlag = !!wx.getStorageSync(DEBUG_KEY)) : _localFlag)
const setLocalDebugMode = (v) => { _localFlag = !!v; wx.setStorageSync(DEBUG_KEY, _localFlag) }
function syncResult(res) {
  if (res && res.ok) {
    if (res.home && res.home.themeConfig) normalizeTabs(res.home.themeConfig)
    const app = getApp()
    if (app && app.syncState) app.syncState(res)
  }
  return res
}
async function call(action, payload = {}) {
  if (isLocalMode()) return syncResult(getMockDb().dispatch(action, payload))
  const key = action === 'getHome' ? `gh_${payload.mode || ''}_${payload.withChatlab ? 1 : 0}` : ''
  if (key && inflight[key]) return inflight[key]
  const task = (async () => {
    try { return syncResult((await wx.cloud.callFunction({ name: 'coupleService', data: { action, payload } })).result) }
    catch (err) { return { ok: false, msg: err.errMsg || '云端请求失败', chatlab: null } }
    finally { if (key) delete inflight[key] }
  })()
  if (key) inflight[key] = task
  return task
}
async function uploadImage(filePath) {
  if (isLocalMode()) return filePath
  wx.showLoading({ title: '上传中…', mask: true })
  try {
    const ext = (filePath.match(/\.(\w+)$/) || [])[1] || 'png'
    return (await wx.cloud.uploadFile({ cloudPath: `youme/${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`, filePath })).fileID
  } finally { wx.hideLoading() }
}
const clearAppCache = () => { const a = getApp(); if (a && a.clearCache) a.clearCache() }
module.exports = { call, uploadImage, isLocalMode, setLocalDebugMode, getDebugRole: () => getMockDb().getRole(), setDebugRole: (r) => { clearAppCache(); return getMockDb().setRole(r) }, resetDemoData: () => { clearAppCache(); return getMockDb().resetSeed() } }
