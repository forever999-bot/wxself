const { loadHomeSWR, diffSetData, runAction } = require('../utils/page')

// Keep a usable snapshot visible if revalidation fails. Only the current request
// may update the notice (hidden panels invalidate _homeReq in onHide).
async function loadData(force = false) {
  if (this.data.loadFailed) this.setData({ retrying: true })
  const pending = loadHomeSWR(this, this.applyHome, { force }), req = this._homeReq
  let timer, res
  const timeout = new Promise(resolve => { timer = setTimeout(() => resolve({ ok: false, timedOut: true }), 12000) })
  try { res = await Promise.race([pending, timeout]) } catch (_) { res = { ok: false } }
  finally { clearTimeout(timer) }
  if (req === this._homeReq) {
    if (res && res.timedOut) this._homeReq = null
    diffSetData(this, { loadFailed: !(res && res.ok && res.home), retrying: false })
  }
  return res
}

function retryLoad() {
  if (!this.data.retrying && !this._busy) return this.loadData(true)
}

function confirmOnce(page, options) {
  if (page._promptOpen || page._busy || page.data.closing) return
  page._promptOpen = true
  wx.showModal({
    ...options,
    success(result) { page._promptOpen = false; if (options.success) options.success(result) },
    fail(error) {
      page._promptOpen = false
      if (!/cancel/i.test(error.errMsg || '')) wx.showToast({ title: '暂时无法打开，请重试', icon: 'none' })
    }
  })
}

async function submit(page, key, task, options) {
  if (page._busy || page.data.closing) return
  page.setData({ busyAction: key })
  try { return await runAction(page, task, options) }
  finally {
    const patch = { busyAction: '' }
    if (page.data.leavingId) patch.leavingId = ''
    page.setData(patch)
  }
}

module.exports = { loadData, retryLoad, confirmOnce, submit }
