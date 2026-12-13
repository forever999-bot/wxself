// node --test tests/page-interactions.test.cjs (offline; no WeChat credentials)
const test = require('node:test')
const assert = require('node:assert/strict')
const mock = (path, exports) => {
  const id = require.resolve(path)
  require.cache[id] = { id, loaded: true, exports }
}
const service = { isLocalMode: () => false }
mock('../miniprogram/utils/service', service)
mock('../miniprogram/config', { defaultBlindBoxPrice: 30 })
const home = { members: { A: { name: 'A', coins: 100 }, B: { name: 'B', coins: 5 } }, inviteCode: 'ABC123' }
const success = { ok: true, home, myRole: 'A' }
const app = { globalData: { statusBarHeight: 44 }, setTabBarHidden() {} }
global.getApp = () => app
global.wx = { showToast() {}, showModal: opts => { wx.prompt = opts }, chooseMedia: opts => { wx.media = opts } }
const event = (dataset, value) => ({ currentTarget: { dataset }, detail: { value } })
const flush = () => new Promise(resolve => setImmediate(resolve))
const mount = path => {
  let config
  global.Component = obj => { config = obj.methods; config.data = obj.data }
  global.Page = obj => { config = obj }
  require('../miniprogram/pages/' + path)
  return () => ({
    ...config, data: structuredClone(config.data),
    setData(patch, done) {
      for (const [key, value] of Object.entries(patch)) {
        const keys = key.split('.'), last = keys.pop()
        keys.reduce((obj, k) => obj[k], this.data)[last] = value
      }
      if (done) done()
    }
  })
}
const homePanel = mount('home/panel'), walletPanel = mount('wallet/index'), profile = mount('mine/index'), notify = mount('notify/index')

test('All four panels: first load, offline retry and warm snapshot fallback', async () => {
  for (const make of [homePanel, walletPanel, profile, notify]) {
    const page = make()
    service.call = async () => ({ ok: false })
    page.onShow()
    await flush()
    assert.equal(page.data.loadFailed, true)
    service.call = async () => success
    await page.retryLoad()
    assert.equal(page.data.loadFailed, false)
    assert.ok(page.data.home)
    service.call = async () => ({ ok: false })
    await page.loadData(true)
    assert.equal(page.data.loadFailed, true)
    assert.ok(page.data.home)
  }
})

test('An unresponsive initial request turns into a retry instead of blocking the screen', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  service.call = () => new Promise(() => {})
  const page = homePanel(), first = page.loadData()
  t.mock.timers.tick(12001)
  await first
  assert.equal(page.data.loadFailed, true)
  service.call = async () => success
  await page.retryLoad()
  assert.equal(page.data.loadFailed, false)
})

test('Photo picker survives hiding; no early or duplicate memory submission', async () => {
  const page = homePanel(), sent = []
  service.call = async (key, data) => { sent.push([key, data]); return success }
  service.uploadImage = async () => 'image-fixture'
  page.openMemoryModal()
  page.onField(event({ path: 'memoryForm.title' }, 'Draft'))
  page.chooseMemoryPhoto()
  page.onHide()
  assert.equal(page.data.showMemoryModal, true)
  page.submitMemory()
  assert.equal(sent.length, 0)
  await wx.media.success({ tempFiles: [{ tempFilePath: 'stub' }] })
  await Promise.all([page.submitMemory(), page.submitMemory()])
  assert.equal(sent.length, 1)
  assert.equal(sent[0][1].photo, 'image-fixture')
  assert.equal(page.data.memoryReady, false)
  page.chooseMemoryPhoto()
  wx.media.fail({ errMsg: 'cancel' })
  assert.equal(page.data.pickingPhoto, false)
})

test('Wallet guards excess deductions, invalid settings and repeat taps', async () => {
  const page = walletPanel(), sent = []
  page.applyHome(success)
  service.call = async (key, payload) => { sent.push([key, payload]); return success }
  page.openScoreModal(event({ sign: -1 }))
  page.onField(event({ path: 'scoreForm.amount' }, '6'))
  assert.equal(page.data.scoreValid, false)
  page.submitScore()
  page.data.blindForm.dailyLimit = '0'
  page.saveBlindConfig()
  assert.equal(sent.length, 0)
  page.onField(event({ path: 'scoreForm.amount' }, '3'))
  await Promise.all([page.submitScore(), page.submitScore()])
  assert.equal(sent.length, 1)
  assert.equal(sent[0][1].delta, -3)
})

test('Leaving an in-flight wheel draw cannot double-charge or start a hidden animation', async () => {
  let count = 0, resolve
  const page = walletPanel()
  page.applyHome(success)
  page.data.showWheelModal = true
  page.selectComponent = () => ({ spinTo() { assert.fail('Hidden spin') }, abortSpin() {} })
  service.call = () => new Promise(done => { count++; resolve = done })
  const first = page.onWheelDraw()
  page.onHide()
  await page.onWheelDraw()
  assert.equal(count, 1)
  resolve({ ...success, picked: { title: 'Fixture' } })
  await first
  assert.equal(page.data.busy, false)
  assert.equal(page._pendingWheelHome, null)
})

test('Date draft survives theme updates; binding requires confirmation', async () => {
  const page = profile(), sent = []
  service.call = async (key, data) => { sent.push([key, data]); return success }
  page.applyHome(success)
  page.onField(event({ path: 'startDate' }, '2026-03-17'))
  await page.switchTheme(event({ theme: 'sky-mint' }))
  assert.equal(page.data.startDate, '2026-03-17')
  page.onField(event({ path: 'joinCode' }, 'abc456'))
  page.acceptInvitation()
  assert.equal(wx.prompt, undefined)
  page.onLoad({ inviteCode: 'abc456' })
  assert.equal(sent.length, 1)
  page.acceptInvitation()
  wx.prompt.success({ confirm: false })
  assert.equal(sent.length, 1)
  page.acceptInvitation()
  await wx.prompt.success({ confirm: true })
  assert.deepEqual(sent[1], ['bindByCode', { code: 'ABC456' }])
})

test('Swipe delete confirms once, unlocks on cancel and does not consume later taps in select mode', async () => {
  const page = notify(), sent = []
  service.call = async key => { sent.push(key); return success }
  page.applyHome({ ...success, home: { ...home, notifications: [{ id: 'n', title: 'Note', to: 'A', read: false }] } })
  page.onSwipeState({ openId: 'n', slid: true })
  page.onDeleteNotify(event({ id: 'n' }))
  assert.equal(wx.prompt.confirmText, '删除')
  wx.prompt.success({ confirm: false })
  assert.equal(page.data.list.length, 1)
  page.enterSelectMode('n')
  page._blockTapUntil = 0
  await page.onAcceptGame(event({ game: 'bomb', id: 'n' }))
  assert.equal(sent.length, 0)
})

test('profile has no nickname editor; its date and avatar actions do not write the name', async () => {
  const xml = require('node:fs').readFileSync(require.resolve('../miniprogram/pages/mine/index.wxml'), 'utf8')
  assert.doesNotMatch(xml, /data-path="meName"|{{meName}}/)
  assert.match(xml, /data-path="startDate"/)
  assert.match(xml, /bindtap="chooseAvatar"/)
  const page = profile(), sent = []
  service.call = async (key, data) => { sent.push([key, data]); return success }
  service.uploadImage = async () => 'fixture-avatar'
  page.applyHome(success)
  page.onField(event({ path: 'meName' }, 'Ignored'))
  assert.equal(page.data.meName, undefined)
  page.onField(event({ path: 'startDate' }, '2026-03-17'))
  await page.saveProfile()
  page.chooseAvatar()
  await wx.media.success({ tempFiles: [{tempFilePath:'fixture.jpg'}] })
  assert.deepEqual(sent, [['updateProfile', { startDate:'2026-03-17' }], ['updateProfile', { avatar:'fixture-avatar' }]])
})

test('only invite-card entry is rendered; invalid and self invites cannot call binding', () => {
  const xml = require('node:fs').readFileSync(require.resolve('../miniprogram/pages/mine/index.wxml'),'utf8')
  assert.doesNotMatch(xml, /joinCode|copyCode|onBindByCode/)
  assert.match(xml, /open-type="share"/); assert.match(xml, /bindtap="acceptInvitation"/)
  const page = profile(), sent = []
  service.call = async (...args) => { sent.push(args); return success }
  delete wx.prompt; page.applyHome(success)
  for (const inviteCode of ['bad!input', 'ABC123']) { page.onLoad({inviteCode}); page.acceptInvitation() }
  assert.equal(wx.prompt, undefined); assert.deepEqual(sent, [])
  for (const make of [profile, homePanel]) {
    const ctx = make(); ctx.applyHome(success)
    assert.equal(ctx.onShareAppMessage().path,'/pages/mine/index?inviteCode=ABC123')
    assert.doesNotMatch(ctx.onShareAppMessage().title,/ABC123/)
  }
})
