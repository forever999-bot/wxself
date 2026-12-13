const { test } = require('node:test')
const assert = require('node:assert/strict')

let definition
global.Page = value => { definition = value }
require('../miniprogram/pages/home/index')
delete global.Page

function fixture({ deferChanges = false } = {}) {
  const mounted = [], events = [], tasks = []
  const panels = Array.from({ length: 5 }, (_, i) => ({
    onShow() { events.push('show:' + i) },
    onHide() { events.push('hide:' + i) },
    openGameById(id) { events.push('game:' + id) }
  }))
  const dock = {
    syncFromApp() {},
    selectTab(index) {
      const run = () => page.changePanel({ detail: { index } })
      if (deferChanges) tasks.push(run); else run()
    }
  }
  const page = {
    ...definition,
    data: structuredClone(definition.data),
    selectComponent(selector) {
      if (selector === '#dock') return dock
      const i = Number(selector.slice(-1))
      return this.data.mounted[i] ? panels[i] : null
    },
    setData(patch, cb) {
      for (const [key, value] of Object.entries(patch)) {
        if (key === 'mounted') {
          for (let i = 0; i < value.length; i++) if (value[i] && !this.data.mounted[i]) mounted.push(i)
          this.data.mounted = value
        } else {
          const i = Number(key.match(/\d+/)[0])
          this.data.mounted[i] = value
          mounted.push(i)
        }
      }
      if (cb) tasks.push(cb)
    }
  }
  return { page, mounted, events, flush() { while (tasks.length) tasks.shift()() } }
}

test('startup only prewarms the adjacent panel; first drag warms the remaining dock panels once', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { page, mounted, events } = fixture()
  page.onReady()
  t.mock.timers.tick(2000)
  assert.deepEqual(page.data.mounted, [true, true, false, false, false])
  assert.deepEqual(events, ['show:0'])
  page.warmForDrag()
  page.warmForDrag()
  assert.deepEqual(page.data.mounted, [true, true, true, true, true])
  assert.deepEqual(mounted, [1, 2, 3, 4])
  assert.deepEqual(events, ['show:0'])
})

test('an unopened destination mounts on selection and does not activate after it is left', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { page, events, flush } = fixture()
  page.onReady()
  page.navigate({ detail: { index: 3 } })
  page.navigate({ detail: { index: 2 } })
  flush()
  assert.deepEqual(events, ['show:0', 'hide:0', 'show:2'])
  page.onHide()
  t.mock.timers.tick(2000)
  assert.deepEqual(page.data.mounted, [true, false, true, true, false])
})

test('games waits for ready, activates once and opens invitations even with deferred dock events', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { page, events, flush } = fixture({ deferChanges: true })
  page.onReady()
  page.navigate({ detail: { index: 4, gameId: 'truth' } })
  flush()
  assert.deepEqual(events, ['show:0', 'hide:0'])
  page.onGamesReady()
  page.onGamesReady()
  assert.deepEqual(events, ['show:0', 'hide:0', 'show:4', 'game:truth'])
  page.navigate({ detail: { index: 3 } })
  flush()
  page.navigate({ detail: { index: 4, gameId: 'emoji' } })
  flush()
  assert.deepEqual(events.slice(4), ['hide:4', 'show:3', 'hide:3', 'show:4', 'game:emoji'])
})
