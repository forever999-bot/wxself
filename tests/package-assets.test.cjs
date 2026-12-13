const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const { spawnSync } = require('node:child_process')
const { getBank, TRUTH_BANK } = require('../miniprogram/subpackages/games/data')

test('game banks are reproducible and round-trip without losing questions or order', () => {
  const root = path.resolve(__dirname, '..')
  const check = spawnSync(process.execPath, [path.join(root, 'scripts/pack-game-banks.cjs'), '--check'], { encoding: 'utf8' })
  assert.equal(check.status, 0, check.stderr)
  for (const key of ['truth', 'dare']) {
    const source = fs.readFileSync(path.join(root, 'scripts/game-banks', key + '.txt'), 'utf8').trimEnd().split(/\r?\n/)
    assert.deepEqual(getBank(key), source)
    assert.strictEqual(TRUTH_BANK[key], getBank(key))
  }
})
