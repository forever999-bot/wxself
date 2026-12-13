const { ASSETS } = require('./assets'), CI = ASSETS.catIcons
const ICON_MAP = {
  heart: ['/images/plush/heart0.png', '/images/plush/heart1.png'], star: ['/images/plush/star0.png', '/images/plush/star1.png'],
  bag: ['/images/plush/bag0.png', '/images/plush/bag1.png'], bell: ['/images/plush/bell0.png', '/images/plush/bell1.png'],
  cat: ['/images/plush/cat0.png', '/images/plush/cat1.png'], paw: [CI.icon_paw_line, CI.paw_prints_color],
  spark: [CI.icon_fish_line, CI.yarn_color], gift: [CI.icon_cat_line, CI.cat_body_color],
  home: [CI.icon_cat_line, CI.cat_black_color], note: [CI.icon_heart_line, CI.cat_heart_eyes_color]
}
const DEFAULT_TABS = [
  { pagePath: '/pages/home/index', label: '我们', iconKey: 'heart' },
  { pagePath: '/pages/wallet/index', label: '小金库', iconKey: 'bag' },
  { pagePath: '/pages/notify/index', label: '动态', iconKey: 'bell' },
  { pagePath: '/pages/chatlab/index', label: 'ChatLab', iconKey: 'cat' },
  { pagePath: '/subpackages/games/index', label: '游乐场', iconKey: 'star' }
]
const buildTabs = (labels = [], icons = []) => DEFAULT_TABS.map((t, i) => {
  const key = icons[i] || t.iconKey, custom = key && /^(http|cloud:\/\/|\/|data:)/.test(key), pair = ICON_MAP[key] || ICON_MAP[t.iconKey]
  return { pagePath: t.pagePath, showUnread: t.pagePath === '/pages/notify/index', label: labels[i] || t.label, imgSrc: custom ? key : pair[0], activeImgSrc: custom ? key : pair[1] }
})
function normalizeTabs(cfg) {
  if (Array.isArray(cfg.tabLabels) && cfg.tabLabels.length === 5 && cfg.tabLabels[1] !== '小金库' && cfg.tabLabels[2] === '小金库') {
    cfg.tabLabels = [cfg.tabLabels[0], ...cfg.tabLabels.slice(2)]
    if (Array.isArray(cfg.tabIcons) && cfg.tabIcons.length === 5) cfg.tabIcons = [cfg.tabIcons[0], ...cfg.tabIcons.slice(2)]
  }
  if (Array.isArray(cfg.tabLabels) && cfg.tabLabels.length === 4) cfg.tabLabels = [...cfg.tabLabels, '游乐场']
  if (Array.isArray(cfg.tabIcons) && cfg.tabIcons.length === 4) cfg.tabIcons = [...cfg.tabIcons, 'star']
  if (cfg.tabLabels && cfg.tabLabels[2] === '悄悄话') cfg.tabLabels[2] = '动态'
  if (cfg.tabLabels && cfg.tabLabels[3] === '小窝') cfg.tabLabels[3] = 'ChatLab'
}
module.exports = { DEFAULT_TABS, buildTabs, normalizeTabs }
