const { todayStr, addDays, nowTime } = require('./common')

const genCode = () => Math.random().toString(36).slice(2, 8).toUpperCase()
const DEFAULT_GOODS = [
  ['gd_7', '奶茶券', '想喝什么口味、几分糖，立刻安排。', 15, -1, 'B', 'cake', '每次使用 1 张，需要 TA 确认'],
  ['gd_2', '蛋糕券', '去一家喜欢的甜品店，慢慢吃块蛋糕。', 30, 5, 'B', 'cake', '每次使用 1 张，需要 TA 确认'],
  ['gd_3', '一个长长的吻', '见面时，认真吻够一分钟。', 30, -1, 'A', 'hug', '随时兑换，立刻兑现'],
  ['gd_5', '满足一个小要求券', '向 TA 提一个甜甜的小要求，立刻兑现。', 50, 5, 'B', 'gift', '每次使用 1 张，需要 TA 确认'],
  ['gd_8', '去吃一顿想吃的餐厅券', '选一家你最想去的餐厅，一起美美吃一顿。', 50, 5, 'B', 'cake', '每次使用 1 张，需要 TA 确认'],
  ['gd_6', '满足一个任意要求券', '向 TA 提一个认真许下的任意要求，全力满足。', 100, 3, 'B', 'picnic', '每次使用 1 张，需要 TA 确认']
]
const mkGoods = ([id, title, desc, price, stock, owner, icon, usedRule]) => ({ id, title, desc, price, stock, limitPerUser: 0, owner, icon, usedRule })
function defaultHome(openid, nick = '橘猫') {
  const today = todayStr(), t = nowTime()
  return {
    v: 2, inviteCode: genCode(), startDate: addDays(today, -287),
    members: { A: { openid, name: nick, avatar: '', coins: 360 }, B: { openid: '', name: '奶牛猫', avatar: '', coins: 520 } },
    anniversaries: [], memories: [{ id: 'mem_1', title: '一起撸猫晒太阳', content: '午后的阳光暖暖的，两只小猫打盹的样子真可爱。', date: today, author: 'A', photo: '' }],
    goods: DEFAULT_GOODS.map(mkGoods),
    coupons: [{ id: 'cp_2', goodsId: 'gd_2', title: '蛋糕券', desc: '去一家喜欢的甜品店，慢慢吃块蛋糕。', icon: 'cake', owner: 'A', from: 'B', status: 'available', createdAt: t }],
    bills: [{ id: 'bl_2', role: 'B', delta: 50, reason: '收到 TA 的暖心加分', time: t }], notifications: [],
    blindBox: { price: 30, dailyLimit: 2, drawnToday: { A: { date: today, count: 0 }, B: { date: today, count: 0 } } },
    themeConfig: { theme: 'cream-pink', bannerImg: '', annivCardImg: '', walletBgImg: '', catCoupleImg: '', customIcons: {}, tabLabels: ['我们', '小金库', '动态', 'ChatLab'], tabIcons: ['heart', 'bag', 'bell', 'cat'] }
  }
}

function migrateDefaults(doc, patch) {
  if (doc.v >= 2) return
  if (Array.isArray(doc.goods)) {
    let dirty = false
    doc.goods.forEach((g) => {
      if (g.customEdited) return
      if (g.id === 'gd_5' && g.price === 100) { g.price = 50; dirty = true }
      if (g.id === 'gd_6' && g.price === 150) { g.price = 100; dirty = true }
      if (g.id === 'gd_8' && g.price === 60) { g.price = 50; dirty = true }
    })
    if (!doc.goods.some((g) => g.id === 'gd_8' || g.title === '去吃一顿想吃的餐厅券')) { doc.goods.push(mkGoods(DEFAULT_GOODS[4])); dirty = true }
    if (dirty) patch.goods = doc.goods
  }
  if (doc.blindBox && (doc.blindBox.price === 66 || doc.blindBox.price === 52)) { doc.blindBox.price = 30; patch.blindBox = doc.blindBox }
  doc.v = 2; patch.v = 2
}

module.exports = { defaultHome, migrateDefaults }
