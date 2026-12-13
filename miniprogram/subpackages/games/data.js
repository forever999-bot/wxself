const { decodeBank } = require('./bank-codec')
const GAMES = [{"id":"truth","title":"真心话大冒险","sub":"掷骰比大小 · 转盘抽任务","icon":"💌","cat":"互动","tone":"tone-rose"},{"id":"bomb","title":"数字炸弹","sub":"心跳倒数 · 踩雷兑现","icon":"💣","cat":"竞技","tone":"tone-peach"},{"id":"emoji","title":"表情包猜谜","sub":"看图猜词 · 默契连击","icon":"🧩","cat":"脑洞","tone":"tone-butter"},{"id":"dice","title":"决断骰子","sub":"专治纠结 · 一秒定胜负","icon":"🎲","cat":"决策","tone":"tone-pearl"}]
const bankCache = Object.create(null)
const getBank = (mode) => {
  const key = mode === 'dare' ? 'dare' : 'truth'
  if (!bankCache[key]) {
    const packed = require('./bank-payload')
    bankCache[key] = decodeBank(packed[key], packed.phrases).split('\n')
  }
  return bankCache[key]
}
const TRUTH_BANK = { get truth() { return getBank('truth') }, get dare() { return getBank('dare') } }
const EMOJI_RIDDLES = [
  {"emojis":["❤️","🔒","🔑"],"cat":"情侣","hint":"形容把心交给你","answer":"心锁钥匙 / 锁住真心"},
  {"emojis":["画","🐍","➕","🦶"],"cat":"成语","hint":"多此一举","answer":"画蛇添足"},
  {"emojis":["🐔","🪽","🕊️","🥚"],"cat":"成语","hint":"啥也没捞着","answer":"鸡飞蛋打"},
  {"emojis":["🐴","⬆️","🏆","🎉"],"cat":"成语","hint":"祝福语，四个字","answer":"马到成功"},
  {"emojis":["🌊","底","🪡","🔍"],"cat":"成语","hint":"非常难找","answer":"海底捞针"},
  {"emojis":["🦊","🎭","🐯","👑"],"cat":"成语","hint":"借别人势头吓人","answer":"狐假虎威"},
  {"emojis":["🌙","⬇️","👴","🧵"],"cat":"情侣","hint":"牵红线的神仙","answer":"月下老人"},
  {"emojis":["🧋","➕","🍰","🟰","😋"],"cat":"美食","hint":"约会快乐水组合","answer":"下午茶套餐"},
  {"emojis":["🔥","🍲","🌶️","🥩"],"cat":"美食","hint":"冬天聚餐必选","answer":"麻辣火锅"},
  {"emojis":["🦁","👑","🌍"],"cat":"电影","hint":"迪士尼经典动画","answer":"狮子王"},
  {"emojis":["🚢","🧊","💑","💔"],"cat":"电影","hint":"经典爱情灾难片","answer":"泰坦尼克号"},
  {"emojis":["🐼","🥋","🥟"],"cat":"电影","hint":"会武功的国宝","answer":"功夫熊猫"},
  {"emojis":["🌟","🌌","🚆","👧"],"cat":"电影","hint":"新海诚奇幻动画","answer":"你的名字"},
  {"emojis":["👁️","👄","🚫","👂"],"cat":"成语","hint":"捂着耳朵偷东西","answer":"掩耳盗铃"},
  {"emojis":["🐸","⬇️","🕳️","🌤️"],"cat":"成语","hint":"见识短浅","answer":"井底之蛙"},
  {"emojis":["🐝","🦋","🌸","💃"],"cat":"成语","hint":"形容花开得特别美","answer":"招蜂引蝶 / 蝶舞蜂飞"},
  {"emojis":["⏰","💰","💎"],"cat":"俗语","hint":"珍惜光阴的一句话","answer":"一寸光阴一寸金"},
  {"emojis":["🐱","🐭","🤝","😴"],"cat":"成语","hint":"天敌变同伙","answer":"猫鼠同眠"},
  {"emojis":["🍉","👀","👥"],"cat":"网络词","hint":"围观八卦的人","answer":"吃瓜群众"},
  {"emojis":["🐟","🖐️","💧","💼"],"cat":"网络词","hint":"上班偷懒的代称","answer":"上班摸鱼"},
  {"emojis":["🐶","🍚","💑"],"cat":"情侣","hint":"秀恩爱时旁人吃的","answer":"撒狗粮"},
  {"emojis":["🍓","🎂","🕯️","🎉"],"cat":"情侣","hint":"每年一次的重要日子","answer":"生日蛋糕"}
]
const DICE_SCENES = [
  {"id":"eat","label":"今天吃什么","options":["麻辣火锅","日料寿司","烤肉自助","轻食沙拉","家常炒菜","夜宵烧烤"]},
  {"id":"chore","label":"谁去干活","options":["我来承包","TA 来承包","石头剪刀布","一起分工","明天再做","点外卖解决"]},
  {"id":"date","label":"周末去哪玩","options":["看场电影","海边散步","打卡咖啡馆","宅家打游戏","逛夜市小吃","去公园野餐"]},
  {"id":"sorry","label":"哄人方式","options":["立刻抱抱","请喝奶茶","手写小纸条","按摩十分钟","夸对方十句","去小金库发币"]}
]
module.exports = { GAMES, TRUTH_BANK, getBank, EMOJI_RIDDLES, DICE_SCENES }
