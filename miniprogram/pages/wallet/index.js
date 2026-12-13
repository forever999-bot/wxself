const scoreActions = require('./score')
const goodsActions = require('./goods')
const wheelActions = require('./wheel')
const couponsActions = require('./coupons')
const registerPanel = require('../../utils/panel')
const haptic = require('../../utils/haptic')
const { enter, leave, closeSheet, counter } = require('../../utils/motion')
const { pageMeta, diffSetData } = require('../../utils/page')
const { snapHeader } = require('../../utils/sticky-header')
const { defaultBlindBoxPrice } = require('../../config')
const { ASSETS, getIcon } = require('../../utils/assets')
const { todayStr } = require('../../utils/date')
const { loadData, retryLoad } = require('../panel-state')
const { buildIcons, filterGoods } = require('./helpers')

registerPanel({
  data: {
    home: null, myRole: 'A', themeClass: '', pageTitle: '小金库', myCoins: 0, taCoins: 0,
    availableCouponsCount: 0, myCoupons: [], pendingVerifyCoupons: [], bills: [],
    walletBgImg: '', catWalletImg: ASSETS.catWallet, filter: 'all', goodsList: [], wheelPool: [],
    blindBox: { price: 30, dailyLimit: 2, remain: 2 },
    showWheelModal: false, detailGoods: null, showBillsModal: false, showCouponsModal: false,
    showScoreModal: false, scoreForm: { sign: 1, amount: '20', reason: '' },
    showAddGoodsModal: false, editingGoodsId: '', goodsForm: { title: '', desc: '', price: '60', stock: '5', icon: 'cake' },
    showBlindConfigModal: false, blindForm: { price: String(defaultBlindBoxPrice), dailyLimit: '2' },
    iconOptions: buildIcons(), particles: [], busy: false
  },
  snapDetail(event) { if (!(this.data.detailGoods || this.data.showCouponsModal || this.data.showBillsModal || this.data.showScoreModal || this.data.showAddGoodsModal || this.data.showBlindConfigModal || this.data.showWheelModal || this.data.closing)) snapHeader.call(this, event) },
  onShow() { enter(this, 1); this.loadData() },
  onHide() {
    leave(this); this._homeReq = null
    if (this._pendingWheelHome) this.onWheelSettled()
    // A draw may still be in flight. Don't release its lock before the response.
    this.closeAllModals()
  },
  async onPullDownRefresh() { await this.loadData(true) },
  loadData, retryLoad,
  applyHome(res) {
    if (!res || !res.ok) return
    const { home, myRole } = res, other = myRole === 'A' ? 'B' : 'A', cfg = home.themeConfig || {}, ci = cfg.customIcons || {}, today = todayStr()
    const bb = home.blindBox || { price: 30, dailyLimit: 2, drawnToday: {} }, dr = (bb.drawnToday && bb.drawnToday[myRole]) || { date: today, count: 0 }
    const remain = Math.max(0, (bb.dailyLimit || 2) - (dr.date === today ? dr.count : 0))
    const myCoins = (home.members[myRole] && home.members[myRole].coins) || 0, taCoins = (home.members[other] && home.members[other].coins) || 0
    this._allGoods = (home.goods || []).map((g) => ({ ...g, iconUrl: getIcon(g.icon, ci, g.title), isMine: g.owner === myRole, ownerLabel: g.owner === myRole ? '我上架' : 'TA 上架', stockText: g.stock < 0 ? '不限库存' : `剩 ${g.stock} 份`, outOfStock: g.stock === 0, canAfford: myCoins >= g.price }))
    const ord = { pending: 0, available: 1, used: 2 }, allC = (home.coupons || []).map((c) => ({ ...c, iconUrl: getIcon(c.icon, ci, c.title) }))
    const myCoupons = allC.filter((c) => c.owner === myRole).sort((a, b) => (ord[a.status] ?? 9) - (ord[b.status] ?? 9))
    const avail = this._allGoods.filter((g) => !g.outOfStock)
    diffSetData(this, {
      ...pageMeta(home, 1, '小金库'), myRole, myCoins, taCoins,
      balances: [
        { key: 'me', label: '我的余额', value: myCoins, frames: counter(this.data.home ? this.data.myCoins : null, myCoins) },
        { key: 'ta', label: 'TA 的余额', value: taCoins, frames: counter(this.data.home ? this.data.taCoins : null, taCoins) }
      ],
      availableCouponsCount: myCoupons.filter((c) => c.status === 'available').length, myCoupons,
      pendingVerifyCoupons: allC.filter((c) => c.owner !== myRole && c.status === 'pending'),
      bills: (home.bills || []).map((b) => ({ ...b, who: b.role === myRole ? '我' : 'TA', deltaText: b.delta > 0 ? `+${b.delta}` : `${b.delta}` })),
      walletBgImg: cfg.walletBgImg || ASSETS.walletBg, goodsList: filterGoods(this._allGoods, this.data.filter),
      wheelPool: avail.length ? [...avail, { id: '__penalty_gift__', isPenalty: true, title: '惩罚·送TA券', desc: '随机赠送对方一张心意券', icon: 'gift', iconUrl: getIcon('gift', ci) }, { id: '__generous_coins__', isGenerous: true, title: '慷慨的人', effectText: '效果：已赠送给对方 30 个爱心币', desc: '送给对方 30 个爱心币', icon: '/images/plush/wallet.png', iconUrl: '/images/plush/wallet.png' }] : [],
      detailGoods: this.data.detailGoods ? this._allGoods.find((g) => g.id === this.data.detailGoods.id) || null : null,
      iconOptions: buildIcons(ci), blindBox: { price: bb.price || 30, dailyLimit: bb.dailyLimit || 2, remain }
    })
  },
  onField(e) {
    if (this._busy || this.data.closing) return
    const path = e.currentTarget.dataset.path, value = e.detail.value
    this.setData({ [path]: value })
    if (path === 'scoreForm.amount') this.updateScorePreview()
  },
  closeAllModals(e) { if (e && this._busy) return; if (e) haptic(); closeSheet(this, { detailGoods: null, showBillsModal: false, showCouponsModal: false, showScoreModal: false, showAddGoodsModal: false, editingGoodsId: '', showBlindConfigModal: false, showWheelModal: false }) },
  openSheet(patch) { if (this._busy || this.data.closing || this._promptOpen) return; haptic(); getApp().setTabBarHidden(true); this.setData(patch) },
  openBillsModal() { this.openSheet({ showBillsModal: true }) },
  openCouponsModal() { this.openSheet({ showCouponsModal: true }) },
  ...scoreActions,
  ...goodsActions,
  ...wheelActions,
  ...couponsActions
})
