const haptic = require('../../utils/haptic')
const { spawnParticles } = require('../../utils/page')
const { DICE_SCENES } = require('./data')
const { CUSTOM_DICE_KEY } = require('./storageKeys')

module.exports = {
  selectDiceScene(e) { if (!this.data.diceRolling) { haptic(); this.setData({ diceSceneIdx: Number(e.currentTarget.dataset.idx), diceResult: '', dicePreview: '点击摇一摇' }) } },
  addDiceOption() {
    const val = (this.data.diceCustomInput || '').trim()
    if (!val) return
    haptic(); this._customDice = [val, ...(this._customDice || []).filter((x) => x !== val)].slice(0, 10)
    wx.setStorageSync(CUSTOM_DICE_KEY, this._customDice); this.setData({ diceCustomOpts: this._customDice, diceCustomInput: '' })
  },
  removeDiceOption(e) { haptic(); const i = Number(e.currentTarget.dataset.idx); this._customDice = (this._customDice || []).filter((_, j) => j !== i); wx.setStorageSync(CUSTOM_DICE_KEY, this._customDice); this.setData({ diceCustomOpts: this._customDice }) },
  rollDice(e) {
    if (this.data.diceRolling) return
    const pool = [...DICE_SCENES[this.data.diceSceneIdx].options, ...(this._customDice || [])]
    if (!pool.length) return
    haptic('medium'); this.setData({ diceRolling: true, diceResult: '' })
    let ticks = 0; clearInterval(this._diceTimer)
    this._diceTimer = setInterval(() => {
      ticks += 1; this.setData({ dicePreview: pool[(Math.random() * pool.length) | 0] }); if (ticks % 3 === 0) haptic()
      if (ticks >= 14) { clearInterval(this._diceTimer); const c = pool[(Math.random() * pool.length) | 0]; haptic('heavy'); spawnParticles(this, e); this.setData({ diceRolling: false, diceResult: c, dicePreview: c }) }
    }, 75)
  }
}
