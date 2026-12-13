const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

function checkRegistry(base) {
  const dir = path.join(__dirname, base, 'actions')
  const registry = require(dir + '.js')
  const names = []
  for (const file of fs.readdirSync(dir).filter(file => file.endsWith('.js'))) {
    const handlers = require(path.join(dir, file))
    for (const [name, handler] of Object.entries(handlers)) {
      assert.equal(typeof handler, 'function', name)
      assert.equal(registry[name], handler, name)
      names.push(name)
    }
  }
  assert.deepEqual(Object.keys(registry).sort(), names.sort())
  return names
}

test('Cloud and local actions are registered exactly once with matching names', () => {
  const cloud = checkRegistry('../cloudfunctions/coupleService')
  const local = checkRegistry('../miniprogram/utils/mock')
  // Cloud binding needs its own multi-document transaction.
  assert.deepEqual(local, [...cloud, 'bindByCode'].sort())
})
