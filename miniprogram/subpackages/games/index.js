const { snapHeader } = require('../../utils/sticky-header')
const truthActions = require('./truth')
const duelsActions = require('./duels')
const diceActions = require('./dice')
const registerPanel = require('../../utils/panel')
const haptic = require('../../utils/haptic')
const service = require('../../utils/service')
const { enter, leave } = require('../../utils/motion')
const { pageMeta, diffSetData, loadHomeSWR } = require('../../utils/page')
const { BULBS } = require('../../utils/wheel')
const { GAMES, EMOJI_RIDDLES, DICE_SCENES } = require('./data')
const { CUSTOM_TRUTH_KEY, CUSTOM_DICE_KEY, STREAK_KEY } = require('./storageKeys')

const CATS = ['全部', '互动', '竞技', '脑洞', '决策']
const STOPPED_ROLLS = { diceRolling: false, todSpinning: false, todRollingMe: false }
registerPanel({
  data: {
    home: null, myRole: 'A', themeClass: '', pageTitle: '游乐场', meName: '我', taName: 'TA',
    statusBarHeight: getApp().globalData.statusBarHeight || 44, searchText: '', catFilter: '全部', cats: CATS, catIdx: 0, catPopIdx: -1, catRect: null,
    games: GAMES, filteredGames: GAMES, activeGame: null, stageReady: false, overlayPhase: '', heroStyle: '', bgOrigin: '', particles: [],
    todStage: 'dice', todMeVal: 0, todTaVal: 0, todTaRolled: false, todBothRolled: false, todMeFace: '🎲', todTaFace: '⏳', todRollingMe: false,
    todLoser: '', todLoserName: '', todIsMyTurn: false, todTie: false, truthMode: 'truth', showCustomTruth: false, customTruthInput: '', customTruths: [],
    todBulbs: BULBS, todSlices: [], todWheelBg: '', todWheelDeg: 0, todWheelTransition: 'none', todSpinning: false, todWinIdx: -1, todResult: '',
    bombStatus: 'idle', bombIsInviter: false, bombIsInvitee: false, bombIsMyTurn: false, bombILost: false, bombLoserName: '', bombTurnName: '',
    bombHitNum: 0, bombBusy: false, bombTileBadge: '', bombMaxInit: 100, bombMin: 1, bombMax: 100, bombInput: '', bombState: 'calm', bombHit: false,
    bombTries: 0, bombMsg: '选择范围后向对方发起邀请', bombHistory: [], bombRangeLeft: 0, bombRangeWidth: 100, bombShakeTick: 0,
    bombPenaltyType: '', bombPenaltyBusy: false, bombDareText: '', bombDareDone: false,
    emojiStatus: 'idle', emojiIsInviter: false, emojiIsInvitee: false, emojiIsMyTurn: false, emojiILost: false, emojiTurnName: '', emojiBusy: false,
    emojiTileBadge: '', emojiMeScore: 0, emojiTaScore: 0, emojiMsg: '', emojiIdx: 0, emojiItem: EMOJI_RIDDLES[0],
    emojiChars: EMOJI_RIDDLES[0].emojis.map((ch, i) => ({ k: `0_${i}`, ch })), emojiShowHint: false, emojiRevealed: false, emojiStreak: 0, emojiBest: 0,
    emojiAnimKey: 0, emojiMissed: false, emojiPenaltyType: '', emojiPenaltyBusy: false, emojiDareText: '', emojiDareDone: false,
    diceScenes: DICE_SCENES, diceSceneIdx: 0, diceRolling: false, diceResult: '', dicePreview: '点击摇一摇', diceCustomInput: '', diceCustomOpts: []
  },
  snapDetail(event) { if (!this.data.activeGame) snapHeader.call(this, event) },
  onReady() {
    this._customTruths = wx.getStorageSync(CUSTOM_TRUTH_KEY) || []; this._customDice = wx.getStorageSync(CUSTOM_DICE_KEY) || []; this._todDeg = 0
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
    this._winW = win.windowWidth || 375; this._winH = win.windowHeight || 812
    this.setData({ statusBarHeight: getApp().globalData.statusBarHeight || 44, customTruths: this._customTruths, diceCustomOpts: this._customDice, emojiBest: Number(wx.getStorageSync(STREAK_KEY) || 0) })
    this.triggerEvent('ready')
  },
  onShow() { enter(this, 4); this.measureCatDock(); this.loadData() },
  afterHeaderResize() { this.measureCatDock() },
  onHide() {
    leave(this); this._homeReq = null; this._openingGame = null; this.clearTimers()
    if (this.data.activeGame) { this.setData({ activeGame: null, stageReady: false, overlayPhase: '', heroStyle: '', bgOrigin: '', ...STOPPED_ROLLS }); getApp().setTabBarHidden(false) }
  },
  onUnload() { this.clearTimers() },
  async onPullDownRefresh() { await this.loadData(true) },
  loadData(force = false) { return loadHomeSWR(this, this.applyHome, { force }) },
  clearTimers() { [this._openTimer, this._closeTimer, this._todWheelTimer, this._catPopTimer].forEach(clearTimeout); [this._diceTimer, this._todRollTimerMe, this._pollTimer, this._todTickTimer].forEach(clearInterval) },
  noop() {},
  onField(e) { this.setData({ [e.currentTarget.dataset.path]: e.detail.value }) },
  onSearchInput(e) { const searchText = e.detail.value || ''; this.setData({ searchText, filteredGames: this.computeGames(searchText, this.data.catFilter) }) },
  showAllGames() {
    haptic()
    this.setData({ searchText: '', catFilter: CATS[0], catIdx: 0, filteredGames: GAMES, catPopIdx: -1 })
  },
  clearSearch() { haptic(); this.setData({ searchText: '', filteredGames: this.computeGames('', this.data.catFilter) }) },
  measureCatDock() {
    this.createSelectorQuery().select('.cat-dock-inner').boundingClientRect((r) => {
      if (r && r.width) this.setData({ catRect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, count: CATS.length, mode: 'cat' } })
    }).exec()
  },
  onSliderTick() { haptic() },
  onSliderSelect({ index, fromTap }) {
    if (fromTap) haptic()
    const catFilter = CATS[index]
    if (!catFilter) return
    const changed = index !== this.data.catIdx
    this.setData({ catIdx: index, catFilter, catPopIdx: changed ? index : this.data.catPopIdx, filteredGames: this.computeGames(this.data.searchText, catFilter) })
    if (changed) { clearTimeout(this._catPopTimer); this._catPopTimer = setTimeout(() => this.setData({ catPopIdx: -1 }), 380) }
  },
  computeGames(kw, cat) {
    const q = (kw || '').trim().toLowerCase()
    return GAMES.filter((g) => (cat === '全部' || g.cat === cat) && (!q || g.title.toLowerCase().includes(q) || g.sub.toLowerCase().includes(q) || g.cat.toLowerCase().includes(q)))
  },
  applyHome(res) {
    if (!res || !res.ok) return
    const { home, myRole } = res, other = myRole === 'A' ? 'B' : 'A'
    const meName = (home.members && home.members[myRole] && home.members[myRole].name) || '我', taName = (home.members && home.members[other] && home.members[other].name) || 'TA'
    this._gameVer = Math.max((home.todGame && home.todGame.updatedAt) || 0, (home.bombGame && home.bombGame.updatedAt) || 0, (home.emojiGame && home.emojiGame.updatedAt) || 0)
    const meta = pageMeta(home, 4, '游乐场'), isSky = meta.themeClass === 'theme-sky'
    diffSetData(this, { ...meta, myRole, meName, taName, ...this.buildTodPatch(home.todGame, myRole, meName, taName, isSky), ...this.buildBombPatch(home.bombGame, myRole, meName, taName), ...this.buildEmojiPatch(home.emojiGame, myRole, meName, taName) })
  },
  applyGamesPatch(games, myRole) {
    const { meName, taName, themeClass } = this.data
    diffSetData(this, { ...this.buildTodPatch(games.todGame, myRole, meName, taName, themeClass === 'theme-sky'), ...this.buildBombPatch(games.bombGame, myRole, meName, taName), ...this.buildEmojiPatch(games.emojiGame, myRole, meName, taName) })
  },
  openGame(e) { this.openGameById(e.currentTarget.dataset.id) },
  openGameById(id) {
    const game = GAMES.find((g) => g.id === id)
    if (!game || this.data.activeGame || this._openingGame) return
    this._openingGame = id
    haptic('medium')
    this.createSelectorQuery().select('#game-card-' + id).boundingClientRect().select('.games-page').boundingClientRect().exec((res) => {
      if (this._openingGame !== id || this.data.activeGame) return
      this._openingGame = null
      const r = (res && res[0]) || { left: 24, top: 220, width: 160, height: 110 }, p = res && res[1], w = this._winW || 375, h = this._winH || 812
      const dx = +(r.left + r.width / 2 - w / 2).toFixed(1), dy = +(r.top + r.height / 2 - h / 2).toFixed(1), s = +Math.max(0.36, Math.min(0.55, r.width / w)).toFixed(3)
      const ox = p ? `${r.left + r.width / 2 - p.left}px` : '50%', oy = p ? `${r.top + r.height / 2 - p.top}px` : '40%'
      this._closeStyle = `transform:translate3d(${dx}px,${dy}px,0) scale(${s});opacity:0;`
      getApp().setTabBarHidden(true)
      this.setData({ activeGame: game, stageReady: true, overlayPhase: 'from', heroStyle: `transform:translate3d(${dx}px,${dy}px,0) scale(${s});opacity:.2;`, bgOrigin: `transform-origin:${ox} ${oy};` })
      this.initGameState(id)
      clearTimeout(this._openTimer)
      this._openTimer = setTimeout(() => this.setData({ overlayPhase: 'open', heroStyle: 'transform:translate3d(0,0,0) scale(1);opacity:1;' }), 16)
    })
  },
  closeGame(cb) {
    if (!this.data.activeGame || this.data.overlayPhase === 'closing') return
    haptic(); this.clearTimers()
    this.setData({ overlayPhase: 'closing', heroStyle: this._closeStyle || 'transform:translate3d(0,0,0) scale(.42);opacity:0;', ...STOPPED_ROLLS })
    this._closeTimer = setTimeout(() => { this.setData({ activeGame: null, stageReady: false, overlayPhase: '', heroStyle: '', bgOrigin: '' }); getApp().setTabBarHidden(false); typeof cb === 'function' && cb() }, 240)
  },
  goWallet() { haptic('medium'); this.closeGame(() => this.triggerEvent('navigate', { index: 1 })) },
  resetCurrentGame() {
    const id = this.data.activeGame && this.data.activeGame.id
    if (!id) return
    haptic()
    if (id === 'bomb' || id === 'emoji') return this.runGameOp(id, { op: 'reset', ...(id === 'bomb' ? { maxInit: this.data.bombMaxInit || 100 } : {}) })
    if (id === 'truth') return this.resetTodRound()
    this.initGameState(id)
  },
  initGameState(id) {
    clearInterval(this._pollTimer)
    if (id === 'dice') { clearInterval(this._diceTimer); return this.setData({ diceRolling: false, diceResult: '', dicePreview: '点击摇一摇' }) }
    const g = getApp().globalData
    if (g && g.home) this.applyGamesPatch(g.home, g.myRole || this.data.myRole || 'A')
    this.pollGame(id)
    this._pollTimer = setInterval(() => {
      const d = this.data
      if (!d.activeGame || d.activeGame.id !== id) return clearInterval(this._pollTimer)
      if (id === 'truth' ? d.todRollingMe || d.todSpinning : d[id + 'Busy']) return
      this.pollGame(id)
    }, 2500)
  },
  async pollGame() {
    if (!this.data.home) return this.loadData(true)
    const res = await service.call('getHome', { mode: 'game', since: this._gameVer || 0 })
    if (!res || !res.ok || res.unchanged) return
    if (res.games) { this._gameVer = res.gameVer || this._gameVer; this.applyGamesPatch(res.games, res.myRole || this.data.myRole || 'A') }
    else if (res.home) this.applyHome(res)
  },
  ...truthActions,
  ...duelsActions,
  ...diceActions
})
