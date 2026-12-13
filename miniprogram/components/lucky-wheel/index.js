const haptic = require('../../utils/haptic'), { BULBS, buildWheel, calcSpinDeg } = require('../../utils/wheel'), { makeParticles } = require('../../utils/page')
const SPIN_MS = 4600, TICK_MS = [120, 260, 420, 620, 860, 1140, 1480, 1880, 2340, 2860, 3420, 4000]
Component({
  options: { styleIsolation: 'apply-shared' },
  properties: { theme: { type: String, value: '' }, closing: { type: Boolean, value: false }, pool: { type: Array, value: [] }, price: { type: Number, value: 30 }, remain: { type: Number, value: 0 }, coins: { type: Number, value: 0 } },
  data: { bulbs: BULBS, slices: [], wheelBg: '', wheelDeg: 0, wheelTransition: 'none', spinning: false, waiting: false, winIndex: -1, resultItem: null, confetti: [] },
  observers: {
    'pool, theme'(pool, theme) {
      if (this._spinning) return
      const sig = `${theme}|${(pool || []).map((x) => `${x.id}:${x.title}:${x.iconUrl}`).join(',')}`
      if (this._sliceSig === sig) return
      this._sliceSig = sig
      this.setData(buildWheel(pool, theme === 'theme-sky'))
    }
  },
  lifetimes: {
    attached() { this._detached = false; this._deg = 0; this._spinning = false; this._timers = []; this.setData(buildWheel(this.properties.pool, this.properties.theme === 'theme-sky')) },
    detached() { this._detached = true; this.clearTimers() }
  },
  methods: {
    noop() {},
    clearTimers() { (this._timers || []).forEach(clearTimeout); this._timers = [] },
    onClose() {
      if (this._spinning || this.properties.closing) return
      if (this.data.resultItem) return this.onDismissResult()
      this.triggerEvent('close')
    },
    onConfigTap() { if (!this._spinning && !this.properties.closing && !this.data.resultItem) { haptic(); this.triggerEvent('config') } },
    onSpinTap() {
      if (this._detached || this._spinning || this.properties.closing || this.data.resultItem) return
      const { price, remain, coins } = this.properties
      haptic()
      if (!this.data.slices.length) return wx.showToast({ title: '商城还没有可抽的心意券', icon: 'none' })
      if (remain <= 0) return wx.showToast({ title: '今日转盘次数已用完', icon: 'none' })
      if (coins < price) return wx.showToast({ title: `爱心币不足，还差 ${price - coins} 币`, icon: 'none' })
      this._spinning = true
      this.setData({ spinning: true, waiting: true, winIndex: -1, resultItem: null, confetti: [] })
      this.triggerEvent('draw')
    },
    spinTo(picked) {
      if (this._detached || !this._spinning || !this.data.waiting) return
      const slices = this.data.slices || []
      let idx = picked && picked.id ? slices.findIndex((s) => s.id === picked.id) : -1
      if (idx < 0 && picked && !picked.id) idx = slices.findIndex((s) => s.title === picked.title)
      // The draw is authoritative. If the shop changed meanwhile, don't point at a different prize.
      if (idx < 0) {
        this.abortSpin()
        if (picked) this.setData({ resultItem: picked })
        this.triggerEvent('settled')
        return
      }
      const nextDeg = calcSpinDeg(this._deg, slices[idx].midDeg, slices.length, 0.44)
      this._deg = nextDeg
      this.clearTimers()
      TICK_MS.forEach((ms) => this._timers.push(setTimeout(() => haptic('light'), ms)))
      this.setData({ waiting: false, wheelTransition: `transform ${SPIN_MS}ms cubic-bezier(.12,.85,.16,1)`, wheelDeg: nextDeg })
      const landed = { ...slices[idx], ...picked, iconUrl: picked.iconUrl || slices[idx].iconUrl }
      this._timers.push(setTimeout(() => {
        this._spinning = false; haptic('medium')
        this.setData({ spinning: false, winIndex: idx, resultItem: landed, confetti: makeParticles(20, 50, 48, 160, 180, 40, 320, 180) })
        this.triggerEvent('settled')
      }, SPIN_MS + 120))
    },
    abortSpin() { this.clearTimers(); this._spinning = false; if (!this._detached) this.setData({ spinning: false, waiting: false }) },
    resetResult(again) {
      if (this._detached || this._spinning || !this.data.resultItem || this.properties.closing) return
      this._sliceSig = ''
      this.setData({ resultItem: null, winIndex: -1, confetti: [], ...buildWheel(this.properties.pool, this.properties.theme === 'theme-sky') },
        () => { if (again) this.onSpinTap() })
    },
    onDismissResult() { haptic(); this.resetResult(false) },
    onAgainTap() { this.resetResult(true) }
  }
})
