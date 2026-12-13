const haptic = require('../../utils/haptic')
const service = require('../../utils/service')
const { spawnParticles } = require('../../utils/page')
const { buildWheel, calcSpinDeg } = require('../../utils/wheel')
const { getBank } = require('./data')
const { CUSTOM_TRUTH_KEY } = require('./storageKeys')

const DIE_FACES = ['🎲', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅']
const buildTodWheel = (items, isSky) => { const { slices, wheelBg } = buildWheel(items, isSky, { maxLen: 6, stripPunct: true }); return { todSlices: slices, todWheelBg: wheelBg } }
module.exports = {
  buildTodPatch(raw, myRole, meName, taName, isSky) {
    if (this.data.todRollingMe || this.data.todSpinning) return {}
    const g = raw || { roundId: 1, rolls: { A: 0, B: 0 }, stage: 'dice', loser: '', tie: false, mode: 'truth', result: '' }, other = myRole === 'A' ? 'B' : 'A'
    const meVal = Number((g.rolls && g.rolls[myRole]) || 0), rawTa = Number((g.rolls && g.rolls[other]) || 0), taRolled = rawTa > 0, both = meVal > 0 && taRolled, taVal = both ? rawTa : 0
    const loser = both ? (g.loser || '') : '', mode = g.mode || this.data.truthMode || 'truth', stage = both && !g.tie ? (g.stage || 'choose') : 'dice'
    const patch = { todStage: stage, todMeVal: meVal, todTaVal: taVal, todTaRolled: taRolled, todBothRolled: both, todMeFace: meVal ? DIE_FACES[meVal] : '🎲', todTaFace: both ? DIE_FACES[taVal] : (taRolled ? '🔒' : '⏳'), todLoser: loser, todLoserName: loser ? (loser === myRole ? meName : taName) : '', todIsMyTurn: !!loser && loser === myRole, todTie: !!(both && g.tie), truthMode: mode, todResult: g.result || '' }
    if (stage === 'wheel') {
      const remote = Array.isArray(g.wheelItems) && g.wheelItems.length ? g.wheelItems : null, sig = remote ? remote.join('|') : `${mode}|${g.roundId}`
      if (!this.data.todSlices.length || this._wheelKey !== sig) { this._wheelKey = sig; Object.assign(patch, buildTodWheel(remote || this.pickWheelPool(mode), isSky), { todWinIdx: -1 }) }
    }
    return patch
  },
  refreshTodStatus() { haptic(); this.pollGame() },
  async resetTodRound() {
    clearInterval(this._todRollTimerMe); clearTimeout(this._todWheelTimer); clearInterval(this._todTickTimer); haptic()
    this.setData({ todStage: 'dice', todMeVal: 0, todTaVal: 0, todTaRolled: false, todBothRolled: false, todMeFace: '🎲', todTaFace: '⏳', todRollingMe: false, todLoser: '', todLoserName: '', todIsMyTurn: false, todTie: false, showCustomTruth: false, todSpinning: false, todWinIdx: -1, todResult: '' })
    const res = await service.call('todGame', { op: 'reset' }); if (res && res.ok) this.applyHome(res)
  },
  onRollMe() {
    if (this.data.todRollingMe || (this.data.todMeVal > 0 && !this.data.todTie)) return
    haptic('medium'); this.setData({ todRollingMe: true, todTie: false })
    let ticks = 0; clearInterval(this._todRollTimerMe)
    this._todRollTimerMe = setInterval(() => {
      ticks += 1; this.setData({ todMeFace: DIE_FACES[((Math.random() * 6) | 0) + 1] }); if (ticks % 3 === 0) haptic()
      if (ticks >= 10) {
        clearInterval(this._todRollTimerMe)
        const v = ((Math.random() * 6) | 0) + 1
        this.setData({ todRollingMe: false, todMeVal: v, todMeFace: DIE_FACES[v] }, async () => {
          const res = await service.call('todGame', { op: 'roll', val: v })
          if (res && res.ok) this.applyHome(res); else wx.showToast({ title: (res && res.msg) || '同步失败，请稍后重试', icon: 'none' })
        })
      }
    }, 65)
  },
  pickWheelPool(mode, count = 6) {
    const pool = (this._customTruths || []).filter((c) => c.mode === mode).map((c) => c.text).concat(getBank(mode))
    const size = Math.min(count, pool.length)
    for (let i = 0; i < size; i++) { const j = i + ((Math.random() * (pool.length - i)) | 0); [pool[i], pool[j]] = [pool[j], pool[i]] }
    return pool.slice(0, size)
  },
  async chooseTodMode(e) {
    if (!this.data.todIsMyTurn) return
    haptic('medium')
    const mode = e.currentTarget.dataset.mode, pool = this.pickWheelPool(mode)
    this._wheelKey = pool.join('|')
    this.setData({ truthMode: mode, todStage: 'wheel', ...buildTodWheel(pool, this.data.themeClass === 'theme-sky'), todResult: '', todWinIdx: -1 })
    const res = await service.call('todGame', { op: 'choose', mode, wheelItems: pool }); if (res && res.ok) this.applyHome(res)
  },
  async backToTodChoose() {
    if (this.data.todSpinning || !this.data.todIsMyTurn) return
    haptic(); this.setData({ todStage: 'choose', todResult: '', todWinIdx: -1 })
    const res = await service.call('todGame', { op: 'backChoose' }); if (res && res.ok) this.applyHome(res)
  },
  async refreshTodWheel() {
    if (this.data.todSpinning || !this.data.todIsMyTurn) return
    haptic()
    const pool = this.pickWheelPool(this.data.truthMode); this._wheelKey = pool.join('|')
    this.setData({ ...buildTodWheel(pool, this.data.themeClass === 'theme-sky'), todWinIdx: -1, todResult: '' })
    const res = await service.call('todGame', { op: 'refreshWheel', wheelItems: pool }); if (res && res.ok) this.applyHome(res)
  },
  spinTodWheel(e) {
    const slices = this.data.todSlices
    if (this.data.todSpinning || !slices.length || !this.data.todIsMyTurn) return
    haptic('medium')
    const winIdx = (Math.random() * slices.length) | 0, nextDeg = calcSpinDeg(this._todDeg, slices[winIdx].midDeg, slices.length, 0.48)
    this._todDeg = nextDeg
    this.setData({ todSpinning: true, todWinIdx: -1, todResult: '', todWheelTransition: 'transform 4.2s cubic-bezier(.14,.88,.18,1)', todWheelDeg: nextDeg })
    let tc = 0; clearInterval(this._todTickTimer)
    this._todTickTimer = setInterval(() => { if (++tc < 18) haptic(); else clearInterval(this._todTickTimer) }, 180)
    clearTimeout(this._todWheelTimer)
    this._todWheelTimer = setTimeout(async () => {
      clearInterval(this._todTickTimer); haptic('heavy'); spawnParticles(this, e)
      const text = slices[winIdx].text
      this.setData({ todSpinning: false, todWinIdx: winIdx, todResult: text })
      const res = await service.call('todGame', { op: 'finish', result: text }); if (res && res.ok) this.applyHome(res)
    }, 4250)
  },
  toggleCustomTruth() { haptic(); this.setData({ showCustomTruth: !this.data.showCustomTruth, customTruthInput: '' }) },
  setCustomTruthMode(e) { haptic(); this.setData({ truthMode: e.currentTarget.dataset.mode }) },
  saveCustomTruth() {
    const text = (this.data.customTruthInput || '').trim()
    if (!text) return wx.showToast({ title: '先写一句题目吧', icon: 'none' })
    haptic(); this._customTruths = [{ id: Date.now(), mode: this.data.truthMode, text }, ...(this._customTruths || [])].slice(0, 30)
    wx.setStorageSync(CUSTOM_TRUTH_KEY, this._customTruths)
    this.setData({ customTruths: this._customTruths, customTruthInput: '', showCustomTruth: false })
    if (this.data.todStage === 'wheel') this.refreshTodWheel()
    wx.showToast({ title: '已加入题库', icon: 'success' })
  }
}
