const { todayStr, nowTime, addDays } = require('../date')

const STORE_KEY = 'YOUME_CAT_HOME_V1', ROLE_KEY = 'YOUME_CAT_ROLE_V1'
let _doc = null, _role = ''
const GOODS_SEED = [
  ['gd_7', '奶茶券', '想喝什么口味、几分糖，立刻安排。', 15, -1, 'B', 'cake'],
  ['gd_2', '蛋糕券', '去一家喜欢的甜品店，慢慢吃块蛋糕。', 30, 5, 'B', 'cake'],
  ['gd_3', '一个长长的吻', '见面时，认真吻够一分钟。', 30, -1, 'A', 'hug'],
  ['gd_5', '满足一个小要求券', '向 TA 提一个甜甜的小要求，立刻兑现。', 50, 5, 'B', 'gift'],
  ['gd_8', '去吃一顿想吃的餐厅券', '选一家你最想去的餐厅，一起美美吃一顿。', 50, 5, 'B', 'cake'],
  ['gd_6', '满足一个任意要求券', '向 TA 提一个认真许下的任意要求，全力满足。', 100, 3, 'B', 'picnic']
]
const mkGoods = ([id, title, desc, price, stock, owner, icon]) => ({ id, title, desc, price, stock, limitPerUser: 0, owner, icon, usedRule: '每次使用 1 张，需要 TA 确认' })
function createSeed() {
  const today = todayStr(), t = nowTime()
  return {
    v: 2, inviteCode: 'CAT520', startDate: addDays(today, -287), manualAnniversaries: true,
    members: { A: { openid: 'local_A', name: '橘猫', avatar: '', coins: 360 }, B: { openid: 'local_B', name: '奶牛猫', avatar: '', coins: 520 } },
    anniversaries: [], memories: [{ id: 'mem_1', title: '一起撸猫晒太阳', content: '午后的阳光暖暖的，两只小猫打盹的样子真可爱。', date: today, author: 'A', photo: '' }],
    goods: GOODS_SEED.map(mkGoods),
    coupons: [{ id: 'cp_2', goodsId: 'gd_2', title: '蛋糕券', desc: '去一家喜欢的甜品店，慢慢吃块蛋糕。', icon: 'cake', owner: 'A', from: 'B', status: 'available', createdAt: t }],
    bills: [{ id: 'bl_2', role: 'B', delta: 50, reason: '收到 TA 的暖心加分', time: t }], notifications: [],
    blindBox: { price: 30, dailyLimit: 2, drawnToday: { A: { date: today, count: 0 }, B: { date: today, count: 0 } } },
    themeConfig: { theme: 'cream-pink', bannerImg: '', annivCardImg: '', walletBgImg: '', catCoupleImg: '', customIcons: {}, tabLabels: ['我们', '小金库', '动态', 'ChatLab', '游乐场'], tabIcons: ['heart', 'bag', 'bell', 'cat', 'star'] }
  }
}
function load() {
  if (_doc) return _doc
  let doc = wx.getStorageSync(STORE_KEY)
  if (!doc || !doc.members) { doc = createSeed(); wx.setStorageSync(STORE_KEY, doc) }
  else if (!doc.v) {
    if (!doc.manualAnniversaries) { doc.anniversaries = []; doc.manualAnniversaries = true }
    if (doc.blindBox && (doc.blindBox.price === 66 || doc.blindBox.price === 52)) doc.blindBox.price = 30
    doc.v = 2; wx.setStorageSync(STORE_KEY, doc)
  }
  return (_doc = doc)
}
const save = (doc) => { _doc = doc; wx.setStorage({ key: STORE_KEY, data: doc }) }
const getRole = () => _role || (_role = wx.getStorageSync(ROLE_KEY) || 'A')
const setRole = (r) => { _role = r === 'B' ? 'B' : 'A'; wx.setStorageSync(ROLE_KEY, _role) }
const resetSeed = () => { const d = createSeed(); _doc = d; wx.setStorageSync(STORE_KEY, d); setRole('A'); return { ok: true, home: d, myRole: 'A' } }

module.exports = { load, save, getRole, setRole, resetSeed }
