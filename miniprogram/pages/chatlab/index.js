const { enter, leave } = require('../../utils/motion'), haptic = require('../../utils/haptic'), service = require('../../utils/service')
const { ASSETS } = require('../../utils/assets'), { computeAnnivMeta } = require('../../utils/date')
const { pageMeta, diffSetData, loadHomeSWR } = require('../../utils/page'), registerPanel = require('../../utils/panel')
function compare(people, field, valKey) {
  const names = [], maps = people.map((p) => { const m = {}; (p[field] || []).forEach((r) => { if (!(r.name in m)) { m[r.name] = r[valKey]; if (!names.includes(r.name)) names.push(r.name) } }); return m })
  return names.map((name) => ({ name, values: people.map((p, i) => ({ key: p.key, amount: name in maps[i] ? maps[i][name] : null })) }))
}
function forViewer(cl, home, role) {
  if (!cl || !cl.summary) return null
  if (role !== 'B') return cl
  const partner = (home && home.members && home.members.A && home.members.A.name) || 'TA', { summary: s, yesterdayMemory: ym } = cl
  const swap = (rows = []) => rows.map((p) => {
    const key = p.key === 'me' ? 'ta' : 'me', name = key === 'me' ? '我' : partner, row = { ...p, key, name, label: name }
    if (p.name && p.summary && p.summary.startsWith(p.name + '日均发送')) row.summary = name + p.summary.slice(p.name.length)
    return row
  }).sort((a, b) => Number(b.key === 'me') - Number(a.key === 'me'))
  return {
    ...cl, sessionName: partner,
    summary: { ...s, meCount: s.taCount, taCount: s.meCount, meRatio: s.taRatio, taRatio: s.meRatio },
    personProfiles: swap(cl.personProfiles), languagePreference: swap(cl.languagePreference),
    yesterdayMemory: ym && { ...ym, people: swap(ym.people) },
    milestones: (cl.milestones || []).map((m) => (m.id === 'cl_ms_first' ? { ...m, title: `第一次和${partner}聊天` } : m))
  }
}
let _vCache = null
function buildView(chatlab, home, myRole) {
  const role = myRole || 'A', taRole = role === 'A' ? 'B' : 'A', ms = (home && home.members) || {}
  const meAv = (ms[role] && ms[role].avatar) || (role === 'A' ? ASSETS.avatarA : ASSETS.avatarB)
  const taAv = (ms[taRole] && ms[taRole].avatar) || (role === 'A' ? ASSETS.avatarB : ASSETS.avatarA)
  const partner = (ms.A && ms.A.name) || 'TA', yesterday = new Date(Date.now() + 28800000 - 86400000).toISOString().slice(0, 10)
  const sig = `${role}|${meAv}|${taAv}|${partner}|${yesterday}`
  if (_vCache && _vCache.cl === chatlab && _vCache.sig === sig) return _vCache.view
  const cl = forViewer(chatlab, home, myRole)
  const milestones = ((cl && cl.milestones) || []).map((m, i) => ({ ...m, meta: computeAnnivMeta(m.date), coverUrl: ['/images/plush/notify.png', '/images/plush/mine.png', '/images/plush/pair.png'][i % 3] }))
  const profiles = ((cl && cl.personProfiles) || []).map((p) => ({ ...p, avatar: p.key === 'me' ? meAv : taAv }))
  const preferences = ((cl && cl.languagePreference) || []).map((p) => ({ ...p, name: p.label, avatar: p.key === 'me' ? meAv : taAv }))
  const sections = [{ key: 'overview', title: '聊天概览' }]
  if (profiles.length) sections.push({ key: 'profiles', title: '人物分析' })
  if (preferences.length) sections.push({ key: 'language', title: '语言偏好' })
  const mem = cl && cl.yesterdayMemory, ready = mem && mem.date === yesterday && Array.isArray(mem.people)
  const moods = ready ? mem.people.map((p) => { const pr = profiles.find((x) => x.key === p.key); return { ...p, name: pr ? pr.name : (p.key === 'me' ? '我' : 'TA'), avatar: p.key === 'me' ? meAv : taAv } }) : []
  // The view only needs the overview here; the other sections have their own model.
  const overview = cl && { syncedAt: cl.syncedAt, sessionName: cl.sessionName, summary: cl.summary }
  const view = { chatlab: overview, profiles, preferences, sections, milestones, yesterday, moods, metrics: compare(profiles, 'metrics', 'score'), channels: compare(preferences, 'channels', 'pct'), yesterdaySummary: ready ? mem.summary : '昨天的记录尚未同步' }
  _vCache = { cl: chatlab, sig, view }
  return view
}
registerPanel({
  data: { home: null, myRole: 'A', themeClass: '', pageTitle: 'ChatLab', chatlab: null, section: 'overview', selected: 0, tabsRect: null, loading: true, failed: false, denied: false },
  onSliderTick() { haptic() },
  onSliderSelect({ index }) {
    const s = this.data.sections && this.data.sections[index]
    if (!s || index === this.data.selected) return
    this.setData({ section: s.key, selected: index })
  },
  measureTabs() {
    const n = (this.data.sections || []).length
    if (n <= 1) return
    this.createSelectorQuery().select('.tabs').boundingClientRect((r) => {
      if (r && r.width) this.setData({ tabsRect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, count: n, mode: 'tabs' } })
    }).exec()
  },
  afterHeaderResize() { this.measureTabs() },
  async onPullDownRefresh() {
    if (this.data.denied) return this.loadData(true)
    const req = await service.call('requestChatlabSync')
    if (req && req.ok && req.requestId) {
      let picked = req.status === 'running'
      const ackEnd = Date.now() + 9000, maxEnd = Date.now() + 50000
      while (!this._hidden && Date.now() < maxEnd) {
        await new Promise((r) => setTimeout(r, 1500))
        if (this._hidden) break
        const sync = (await service.call('getChatlabSyncStatus') || {}).sync
        if (sync && sync.requestId === req.requestId) {
          if (sync.status === 'running') picked = true
          if (sync.status === 'done' || sync.status === 'error') break
        }
        if (!picked && Date.now() >= ackEnd) break
      }
    }
    return this.loadData(true)
  },
  retry() { if (this.data.loading || this.data.refreshing || this.data.retrying) return; haptic(); return this.loadData(true) },
  onHide() { this._hidden = true; leave(this); this._homeReq = null },
  onShow() { this._hidden = false; enter(this, 3); this.loadData() },
  async loadData(force = false) {
    if (!this.data.chatlab) this.setData({ loading: true, failed: false })
    else if (force) this.setData({ retrying: true })
    const pending = loadHomeSWR(this, this.applyHome, { force, requireChatlab: true }), req = this._homeReq
    const res = await pending
    if (req !== this._homeReq) return
    if (this.data.chatlab) return diffSetData(this, { retrying: false, loadFailed: !(res && res.ok) })
    // 同版本空缓存会跳过 applyHome，仍需结束当前请求的加载状态。
    diffSetData(this, { loading: false, retrying: false, failed: !(res && res.ok) })
  },
  applyHome(res) {
    if (!res || !res.ok) return
    const { home, myRole, chatlab } = res, view = buildView(chatlab, home, myRole)
    const selected = Math.max(0, view.sections.findIndex((s) => s.key === this.data.section))
    diffSetData(this, { loading: false, failed: false, denied: !!res.chatlabDenied, section: view.sections[selected].key, selected, ...pageMeta(home, 3, 'ChatLab'), myRole, ...view }, () => this.measureTabs())
  }
})
