// Local tests only. Load the real WeChat component handlers with in-memory hosts.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const service = require.resolve('../miniprogram/utils/service')
require.cache[service] = { id: service, loaded: true, exports: {} }
global.wx = { showToast() {} }

function component(file) {
  let def
  global.Component = value => { def = value }
  require(file)
  return (props = {}) => {
    const data = { ...structuredClone(def.data), ...props }
    const obj = {
      ...def.methods, data, properties: data, events: [],
      setData(patch, cb) { Object.assign(data, patch); if (cb) cb() },
      triggerEvent(name) { this.events.push(name) },
      detach() { def.lifetimes.detached.call(this) },
      observe(key, ...values) { def.observers[key].apply(this, values) }
    }
    if (def.lifetimes.attached) def.lifetimes.attached.call(obj)
    return obj
  }
}
const sheet = component('../miniprogram/components/bottom-sheet/index')
const wheel = component('../miniprogram/components/lucky-wheel/index')
const dock = component('../miniprogram/custom-tab-bar/index')
global.getApp = () => ({ globalData: {} })

function drag(s, scrollOffset = 0) {
  const touch = y => ({ clientX: 80, clientY: y })
  let measure
  s.createSelectorQuery = () => ({
    select() { return this }, boundingClientRect() {}, exec(cb) { measure = cb }
  })
  s.startDrag({ currentTarget: { dataset: {} }, touches: [touch(10)], timeStamp: 100 })
  s.moveDrag({ touches: [touch(130)], timeStamp: 120 })
  return {
    measure() { measure([{ height: 300 }, { top: 60, height: 260 }, { top: 60 - scrollOffset, height: 600 }]) },
    end() { s.endDrag({ changedTouches: [touch(140)], timeStamp: 160 }) }
  }
}

test('a newly locked sheet cannot be dragged away, even if layout arrives late', () => {
  const s = sheet()
  const d = drag(s)
  s.data.locked = true
  s.observe('locked, closing', true, false)
  d.measure(); d.end(); s.dismiss()
  assert.deepEqual(s.events, [])
  assert.equal(s.data.offset, 0)
  s.data.locked = false
  s.dismiss()
  assert.deepEqual(s.events, ['close'])
})

test('sheet respects scroll position, resets on lock, and still dismisses from the top', () => {
  const s = sheet()
  let d = drag(s, 50)
  d.measure(); d.end()
  assert.deepEqual(s.events, [])
  d = drag(s)
  d.measure()
  assert.ok(s.data.offset > 0)
  s.observe('locked, closing', true, false)
  assert.equal(s.data.offset, 0)
  d = drag(s)
  d.end(); d.measure()
  assert.deepEqual(s.events, ['close'])
  s.detach()
})

const pool = [{ id: 'tea', title: '奶茶' }, { id: 'cake', title: '蛋糕' }]
const makeWheel = () => wheel({ pool, price: 30, remain: 2, coins: 60 })

test('wheel has separate requesting, spinning and result states; double taps charge only once', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const w = makeWheel()
  w.onSpinTap(); w.onSpinTap(); w.onConfigTap(); w.onClose()
  assert.deepEqual(w.events, ['draw'])
  assert.equal(w.data.waiting, true)
  w.spinTo(pool[1])
  assert.equal(w.data.waiting, false)
  assert.equal(w.data.spinning, true)
  w.onClose(); w.onSpinTap()
  t.mock.timers.tick(5000)
  assert.equal(w.data.resultItem.id, 'cake')
  assert.equal(w.data.winIndex, 1)
  assert.deepEqual(w.events, ['draw', 'settled'])
  w.onAgainTap(); w.onAgainTap()
  assert.deepEqual(w.events, ['draw', 'settled', 'draw'])
  w.abortSpin()
  assert.equal(w.data.waiting, false)
  assert.equal(w.data.spinning, false)
  w.onClose()
  assert.equal(w.events.at(-1), 'close')
})

test('wheel shows the actual result rather than pointing at a stale first slice', () => {
  const w = makeWheel()
  w.onSpinTap(); w.spinTo({ id: 'new', title: '奶茶' })
  assert.equal(w.data.winIndex, -1)
  assert.equal(w.data.resultItem.id, 'new')
  w.onClose()
  assert.equal(w.data.resultItem, null)
  assert.deepEqual(w.events, ['draw', 'settled'])
})

test('wheel ignores disabled taps and late responses after detach', () => {
  const w = makeWheel()
  w.data.coins = 0; w.onSpinTap()
  w.data.coins = 60; w.data.remain = 0; w.onSpinTap()
  w.data.remain = 1; w.data.closing = true; w.onSpinTap(); w.onClose()
  assert.deepEqual(w.events, [])
  w.data.closing = false
  w.onSpinTap(); w.detach(); w.spinTo(pool[0])
  assert.deepEqual(w.events, ['draw'])
  assert.equal(w._timers.length, 0)
})

test('dock releases its transient tap animation on detach', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const d = dock()
  d.selectTab(2); d.selectTab(2)
  assert.deepEqual(d.events, ['change'])
  d.detach()
  d.setData = () => assert.fail('detached dock should not render')
  t.mock.timers.tick(500)
})

const wxs = { module: { exports: {} }, getDate: () => new Date() }
vm.runInNewContext(fs.readFileSync(require.resolve('../miniprogram/utils/gesture.wxs'), 'utf8'), wxs)
const g = wxs.module.exports
for (const action of ['cancel', 'reset', 'multi', 'delete']) {
  test('swipe track returns to rest on ' + action, () => {
    const state = {}, classes = new Set(), track = {}, del = {}, events = []
    const inst = { addClass: key => classes.add(key), removeClass: key => classes.delete(key) }
    const owner = {
      getState: () => state, callMethod: key => events.push(key),
      selectAllComponents: selector => [{ setStyle: patch => Object.assign(selector === '.swipe-track' ? track : del, patch) }]
    }
    const e = { currentTarget: { dataset: { idx: 0, id: 'a', w: 300, del: 68 } }, instance: inst, touches: [{ clientX: 280, clientY: 4 }] }
    g.wStart(e, owner)
    g.wMove({ touches: [{ clientX: action === 'delete' ? 5 : 238, clientY: 4 }] }, owner)
    assert.ok(Number(del.opacity) > 0)
    if (action === 'delete') g.wEnd(e, owner)
    if (action === 'reset') g.wReset(1, 0, owner)
    if (action === 'multi') g.wStart({ ...e, touches: [...e.touches, ...e.touches] }, owner)
    if (action === 'cancel') g.wCancel(e, owner)
    assert.equal(track.transform, 'translate3d(0,0,0)')
    assert.equal(del.opacity, '0')
    assert.equal(classes.size, 0)
    assert.equal(events.includes('onSwipeDelete'), action === 'delete')
  })
}
