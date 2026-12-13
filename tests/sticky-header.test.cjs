const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')
const { layoutHeader, snapHeader } = require('../miniprogram/utils/sticky-header')

test('shared header geometry lands at the menu capsule centre', () => {
  global.wx = { getWindowInfo: () => ({windowWidth: 390, windowHeight: 800, statusBarHeight: 44}),
    getMenuButtonBoundingClientRect: () => ({top: 52, height: 32}) }
  const g = layoutHeader()
  assert.equal(g.range, 195); assert.equal(g.center, 195); assert.equal(g.titleY - g.travel, 68)
  assert.ok(g.coverTop > g.navHeight)
  assert.equal(g.heroHeight - g.range, g.coverTop)
  delete global.wx
})

test('partial scroll snaps using gesture speed or nearest endpoint', () => {
  const calls = [], panel = { data: {geometry: {range: 200}}, _reader: {scrollTo: p => calls.push(p)} }
  for (const [offset, speed] of [[0,0], [200,0], [40,.7], [160,-.7], [130,0], [40,0]]) snapHeader.call(panel, {offset,speed})
  assert.deepEqual(calls.map(a => a.top), [200, .01, 200, .01])
  assert.ok(calls.every(a => a.animated && a.duration >= 150 && a.duration <= 270))
})

test('shared WXS paints expanded and fully collapsed states, skips settled frames, and ignores a modal gesture', () => {
  const frames = [], state = {}, nodes = new Map()
  let now = 1000
  function load(name) {
    const module = {exports:{}}
    vm.runInNewContext(readFileSync(require.resolve('../miniprogram/utils/' + name), 'utf8'),
      {module, require: p => load(p.slice(2)), getDate: () => ({getTime: () => now})})
    return module.exports
  }
  const header = load('sticky-header.wxs')
  const owner = { getState: () => state, requestAnimationFrame: f => frames.push(f),
    callMethod() { assert.fail('no partial scroll or refresh expected') },
    selectComponent(key) {
      if (!nodes.has(key)) nodes.set(key, {style:{}, classes:new Set(),
        setStyle(s) { Object.assign(this.style, s) },
        addClass(s) { this.classes.add(s) }, removeClass(s) { this.classes.delete(s) } })
      return nodes.get(key)
    } }
  const drain = () => { let count = 0; while (frames.length) { assert.ok(++count < 40); now += 16; frames.shift()() } }
  const scroll = scrollTop => header.scroll({detail:{scrollTop}}, owner)
  scroll(0); assert.equal(frames.length, 0) // pre-layout native event
  header.resize({range:190, heroHeight:280, center:190, travel:135}, null, owner)
  header.start({touches:[{clientX:0,clientY:0}],currentTarget:{dataset:{disabled:true}}},owner)
  assert.equal(state.touch, undefined)
  scroll(190); drain()
  assert.equal(nodes.get('.glass').style.opacity, '1')
  assert.equal(nodes.get('.glass-glint').style.transform, 'translate3d(80%,0,0)')
  assert.ok(nodes.get('.headline').classes.has('compact'))
  assert.ok(nodes.get('.paper').classes.has('folded'))
  assert.match(nodes.get('.headline').style.transform, /scale[(]0[.]5[)]/)
  scroll(260); assert.equal(frames.length, 0)
  scroll(0); drain()
  assert.equal(nodes.get('.glass').style.opacity, '0')
  assert.equal(nodes.get('.glass-glint').style.transform, 'translate3d(-100%,0,0)')
  assert.equal(nodes.get('.caption').style.opacity, '1')
  assert.equal(nodes.get('.headline').classes.has('compact'), false)
  assert.equal(nodes.get('.paper').classes.has('folded'), false)
})

test('all five panels share the sticky header driver and layout', () => {
  for (const name of ['pages/home/panel','pages/chatlab/index','pages/wallet/index','pages/notify/index','subpackages/games/index']) {
    const file = readFileSync(require.resolve('../miniprogram/' + name + '.wxml'),'utf8')
    assert.match(readFileSync(require.resolve('../miniprogram/' + name + '.wxss'),'utf8'), /utils\/sticky-header\.wxss/)
    for (const chunk of ['utils/sticky-header.wxs','is="sticky-cover"','is="sticky-chrome"','{{header.scroll}}','{{header.done}}']) assert.ok(file.includes(chunk))
  }
})
