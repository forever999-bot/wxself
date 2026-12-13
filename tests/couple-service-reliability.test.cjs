// Offline only: load the real handler with synthetic users and an in-memory
// document store. No app configuration, local secret files, or SDK credentials.
const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const serviceDir = path.join(__dirname, '../cloudfunctions/coupleService')

// Each simulated function instance has its own module cache and no secret files.
function loadService(cloud) {
  const cache = new Map()
  const context = vm.createContext({ Buffer, process: { env: {} } })
  function load(name, dir = serviceDir) {
    if (name === 'crypto') return crypto
    if (name === 'wx-server-sdk') return cloud
    if (!name.startsWith('./') && !name.startsWith('../')) throw Error('unsupported dependency')
    const filename = path.resolve(dir, name + '.js')
    if (!filename.startsWith(serviceDir + path.sep) || name.endsWith('.json')) throw Error('blocked dependency')
    if (cache.has(filename)) return cache.get(filename).exports
    const mod = { exports: {} }
    cache.set(filename, mod)
    const source = fs.readFileSync(filename, 'utf8')
    const run = vm.runInContext(`(function(module, exports, require) {\n${source}\n})`, context, { filename })
    run(mod, mod.exports, id => load(id, path.dirname(filename)))
    return mod.exports
  }
  return load('./index')
}

const clone = structuredClone
const read = (obj, key) => key.split('.').reduce((v, k) => v && v[k], obj)
function put(obj, key, val) {
  const keys = key.split('.'), last = keys.pop()
  const parent = keys.reduce((v, k) => v[k] || (v[k] = {}), obj)
  parent[last] = clone(val)
}
function project(doc, fields) {
  if (!fields) return clone(doc)
  const out = {}
  for (const key of Object.keys(fields)) {
    const v = read(doc, key)
    if (v !== undefined) put(out, key, v)
  }
  return out
}
function fixture() {
  const rows = new Map()
  const state = { conflicts: 0, rows }
  const db = {
    command: { or: clauses => clauses },
    collection(name) {
      assert.equal(name, 'youme_homes')
      return {
        where(condition) {
          const clauses = Array.isArray(condition) ? condition : [condition]
          let fields, n
          return {
            field(f) { fields = f; return this },
            limit(k) { n = k; return this },
            async get() {
              const hits = [...rows.values()].filter(doc =>
                clauses.some(c => Object.entries(c).every(([k, v]) => read(doc, k) === v)))
              return { data: hits.slice(0, n).map(doc => project(doc, fields)) }
            }
          }
        }
      }
    },
    // Commit only if the documents read are still the same revisions. Re-run
    // the callback on a concurrent commit, as the SDK does on write conflict.
    async runTransaction(fn) {
      if (state.beforeTx) { const hook = state.beforeTx; state.beforeTx = null; hook() }
      for (let i = 0; i <= 3; i++) {
        const snapshot = new Map(rows), reads = new Set(), writes = new Map()
        const tx = { collection(name) {
          assert.equal(name, 'youme_homes')
          return { doc(id) {
            return {
              async get() {
                assert.equal(writes.size, 0, 'read after write')
                reads.add(id)
                return { data: clone(snapshot.get(id) || null) }
              },
              async set({ data }) {
                assert.ok(reads.has(id) && !snapshot.has(id))
                writes.set(id, { _id: id, ...clone(data) })
              },
              async update({ data }) {
                assert.ok(reads.has(id) && snapshot.has(id))
                const changed = clone(snapshot.get(id))
                for (const [k, v] of Object.entries(data)) put(changed, k, v)
                writes.set(id, changed)
              }
            }
          } }
        } }
        const result = await fn(tx)
        if ([...reads].some(id => snapshot.get(id) !== rows.get(id))) {
          state.conflicts++
          continue
        }
        for (const [id, data] of writes) rows.set(id, data)
        return result
      }
      throw Error('conflict retry limit')
    }
  }
  state.client = openid => {
    const cloud = {
      init() {}, getWXContext: () => ({ OPENID: openid }),
      database(options) { assert.equal(options.throwOnNotFound, false); return db }
    }
    const exports = loadService(cloud)
    return (action = 'getHome', payload = {}) => exports.main({ action, payload })
  }
  return state
}
const bind = (client, invite) => client('bindByCode', { code: invite.home.inviteCode })
const memory = (client, title) => client('addMemory', { title, content: 'sample' })

test('first launch deduplicates concurrent requests and does not accept missing identities', async () => {
  const f = fixture()
  assert.equal((await f.client('')()).ok, false)
  const pair = await Promise.all([f.client('guest')(), f.client('guest')()])
  assert.equal(f.rows.size, 1)
  assert.equal(pair[0].home._id, pair[1].home._id)
})

test('binding retires the solo invite, keeps solo data and routes warm/cold clients consistently', async () => {
  const f = fixture(), guest = f.client('guest'), warm = f.client('guest'), host = f.client('host')
  const old = await guest(), shared = await host()
  await warm()
  await memory(guest, 'private original')
  assert.equal((await bind(guest, shared)).myRole, 'B')
  for (const client of [guest, warm, f.client('guest')]) {
    const result = await client()
    assert.equal(result.myRole, 'B')
    assert.equal(result.home._id, shared.home._id)
    assert.equal(result.home.partnerHomeId, undefined)
    assert.equal(result.home.memories.some(m => m.title === 'private original'), false)
    assert.equal((await client('getHome', { mode: 'game' })).myRole, 'B')
  }
  assert.equal((await bind(guest, shared)).ok, true)
  assert.equal((await bind(f.client('third'), old)).ok, false)
  await host('unbindPartner')
  const restored = await warm()
  assert.equal(restored.home._id, old.home._id)
  assert.equal(restored.home.memories[0].title, 'private original')
  assert.equal((await warm('getHome', { mode: 'game' })).myRole, 'A')
  assert.equal((await bind(guest, shared)).ok, true)
  assert.equal((await guest('unbindPartner')).home._id, old.home._id)
})

test('legacy pre-bind solo + shared home prefers the pair, rejects the stale invite', async () => {
  const f = fixture(), b = f.client('b')
  const solo = await b(), host = await f.client('a')()
  f.rows.get(host.home._id).members.B.openid = 'b'
  for (const client of [b, f.client('b')]) {
    assert.equal((await client()).home._id, host.home._id)
    assert.equal((await client('getHome', { mode: 'game' })).myRole, 'B')
  }
  assert.equal((await bind(f.client('third'), solo)).ok, false)
  assert.equal(f.rows.get(solo.home._id).members.B.openid, '')
})

test('one invitation can be accepted by only one guest', async () => {
  const f = fixture(), invite = await f.client('a')(), b = f.client('b'), c = f.client('c')
  await Promise.all([b(), c()])
  const results = await Promise.all([bind(b, invite), bind(c, invite)])
  assert.equal(results.filter(r => r.ok).length, 1)
  assert.equal([...f.rows.values()].filter(d => d.joinedHomeId).length, 1)
})

test('one guest cannot join two homes in parallel', async () => {
  const f = fixture(), first = await f.client('a')(), second = await f.client('z')()
  const b = f.client('b')
  await b()
  const results = await Promise.all([bind(b, first), bind(f.client('b'), second)])
  assert.equal(results.filter(r => r.ok).length, 1)
  assert.equal([...f.rows.values()].filter(d => d.members.B.openid === 'b').length, 1)
})

test('two concurrent memory submissions retain both memories and notifications', async () => {
  const f = fixture(), a = f.client('a'), b = f.client('b')
  await bind(b, await a())
  const before = (await a()).home, conflicts = f.conflicts
  const replies = await Promise.all([memory(a, 'first'), memory(b, 'second')])
  assert.ok(replies.every(r => r.ok))
  assert.ok(f.conflicts > conflicts, 'expected overlapping transactions')
  const after = (await b()).home
  assert.equal(after.memories.length, before.memories.length + 2)
  assert.equal(after.notifications.length, before.notifications.length + 2)
  for (const [title, author, to] of [['first', 'A', 'B'], ['second', 'B', 'A']]) {
    assert.ok(after.memories.some(m => m.title === title && m.author === author))
    assert.ok(after.notifications.some(n => n.content === title && n.to === to))
  }
})

test('deleting a memory and marking read do not undo a concurrent new memory or notification', async () => {
  const f = fixture(), a = f.client('a'), b = f.client('b')
  await bind(b, await a())
  const old = (await memory(a, 'old')).home.memories[0]
  const replies = await Promise.all([memory(a, 'new'), b('deleteMemory', { id: old.id }), b('markAllRead')])
  assert.ok(replies.every(r => r.ok))
  const { home } = await a()
  assert.ok(home.memories.some(m => m.title === 'new'))
  assert.ok(!home.memories.some(m => m.id === old.id))
  assert.ok(home.notifications.some(n => n.content === 'new'))
  assert.ok(home.notifications.some(n => n.content === 'old' && n.read))
})

test('membership changes between query and write abort the stale write', async () => {
  const f = fixture(), b = f.client('b'), shared = await f.client('a')()
  await bind(b, shared)
  f.beforeTx = () => { f.rows.get(shared.home._id).members.B.openid = 'someone-else' }
  assert.equal((await memory(b, 'stale')).ok, false)
  assert.ok(!f.rows.get(shared.home._id).memories.some(m => m.title === 'stale'))
  const a = f.client('a')
  f.beforeTx = () => { f.rows.get(shared.home._id).members.B.openid = 'replacement' }
  assert.equal((await a('unbindPartner')).ok, false)
  assert.equal(f.rows.get(shared.home._id).members.B.openid, 'replacement')
})
