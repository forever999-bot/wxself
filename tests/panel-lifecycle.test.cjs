// Run locally: node --test tests/panel-lifecycle.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')

// Load real components and their cache/rendering helpers with no network or user data.
const service = { call: () => { throw new Error('Unexpected service call') } }
const serviceId = require.resolve('../miniprogram/utils/service')
require.cache[serviceId] = { id: serviceId, loaded: true, exports: service }
const state = { home: {}, myRole: 'A', stateVer: 1, statusBarHeight: 44 }
const app = { globalData: state, setTabBarHidden() {} }
global.getApp = () => app
global.wx = {
  getStorageSync() {},
  getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, statusBarHeight: 44 }),
  getMenuButtonBoundingClientRect: () => ({ top: 48, height: 32 })
}

function loadPanel(file) {
  let definition
  global.Component = component => { definition = component }
  require(file)
  return () => ({
    ...definition.methods,
    data: structuredClone(definition.data),
    setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb() },
    triggerEvent() {},
    createSelectorQuery() {
      return { select() { return this }, node() { return this }, boundingClientRect() { return this }, exec(cb) { if (cb) cb([]) } }
    },
    ready: definition.lifetimes.ready
  })
}
const chatPanel = loadPanel('../miniprogram/pages/chatlab/index')
const gamePanel = loadPanel('../miniprogram/subpackages/games/index')

for (const denied of [false, true]) {
  test('ChatLab revisits a fresh ' + (denied ? 'denied' : 'empty') + ' cache without hanging', async () => {
    Object.assign(state, { chatlab: null, chatlabDenied: denied, lastSyncAt: Date.now() })
    const page = chatPanel()
    for (let i = 0; i < 3; i++) {
      page.onShow()
      await new Promise(resolve => setImmediate(resolve))
      assert.equal(page.data.loading, false)
      assert.equal(page.data.failed, false)
      assert.equal(page.data.denied, denied)
      page.onHide()
    }
  })
}

test('An old failed retry cannot replace a newer ChatLab cache hit', async () => {
  Object.assign(state, { chatlab: null, chatlabDenied: false, lastSyncAt: Date.now() })
  let finish
  service.call = () => new Promise(resolve => { finish = resolve })
  const page = chatPanel()
  await page.loadData()
  const retry = page.loadData(true)
  page.onHide()
  page.onShow()
  finish({ ok: false })
  await retry
  assert.equal(page.data.failed, false)
  assert.equal(page.data.loading, false)
  service.call = async () => ({ ok: false })
  await page.loadData(true)
  assert.equal(page.data.failed, true)
  assert.equal(page.data.loading, false)
})

function openTruth(t, todGame) {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
  state.home = { todGame }
  state.lastSyncAt = Date.now()
  const ops = []
  service.call = async (action, payload) => {
    if (action === 'getHome') return { ok: true, unchanged: true }
    assert.equal(action, 'todGame')
    ops.push(payload.op)
    return { ok: true, home: state.home, myRole: 'A' }
  }
  const page = gamePanel()
  page.ready()
  const open = () => {
    page.onShow()
    page.openGame({ currentTarget: { dataset: { id: 'truth' } } })
    t.mock.timers.tick(20)
    assert.equal(page.data.activeGame.id, 'truth')
  }
  open()
  return { page, open, ops }
}

test('Truth dice can be rolled after hiding mid-roll without submitting the cancelled roll', t => {
  const { page, open, ops } = openTruth(t, { stage: 'dice', rolls: { A: 0, B: 0 } })
  page.onRollMe()
  t.mock.timers.tick(130)
  assert.equal(page.data.todRollingMe, true)
  page.onHide()
  t.mock.timers.tick(800)
  assert.deepEqual(ops, [])
  open()
  assert.equal(page.data.todRollingMe, false)
  page.onRollMe()
  t.mock.timers.tick(700)
  assert.deepEqual(ops, ['roll'])
  page.onHide()
})

test('Truth wheel can be spun after hiding mid-spin without submitting a cancelled result', t => {
  const { page, open, ops } = openTruth(t, { stage: 'wheel', loser: 'A', rolls: { A: 1, B: 5 }, wheelItems: ['a', 'b'] })
  page.spinTodWheel()
  t.mock.timers.tick(400)
  assert.equal(page.data.todSpinning, true)
  page.onHide()
  t.mock.timers.tick(4500)
  assert.deepEqual(ops, [])
  open()
  assert.equal(page.data.todSpinning, false)
  page.spinTodWheel()
  t.mock.timers.tick(4300)
  assert.deepEqual(ops, ['finish'])
  page.onHide()
})

test('ChatLab sends the overview once and still renders both derived sections', () => {
  const chatlab = {
    sessionName: 'Fixture', syncedAt: '2026-12-13', summary: { totalMessages: 3, activeDays: 1 },
    personProfiles: [{ name: 'A', key: 'me', metrics: [{ name: 'metric', score: 8 }] }],
    languagePreference: [{ label: 'B', key: 'ta', channels: [{ name: 'text', pct: 100 }] }],
    milestones: []
  }
  const page = chatPanel()
  page.applyHome({ ok: true, myRole: 'A', home: {}, chatlab })
  assert.deepEqual(page.data.chatlab, { syncedAt: chatlab.syncedAt, sessionName: chatlab.sessionName, summary: chatlab.summary })
  assert.equal(page.data.profiles.length, 1)
  assert.equal(page.data.preferences.length, 1)
  assert.equal(page.data.metrics[0].values[0].amount, 8)
  assert.equal(page.data.channels[0].values[0].amount, 100)
})
