const catIcons = require('./catIcons')
const isUrl = (k) => k && (k.startsWith('cloud://') || k.startsWith('http') || k.startsWith('/') || k.startsWith('data:'))
const ASSETS = {
  banner: '/images/plush/home-cover.jpg',
  bannerPresets: ['/images/plush/home-cover.jpg', '/images/plush/room.jpg', '/images/cat/cat_photo_07.jpg', '/images/cat/cat_photo_05.jpg', '/images/cat/cat_photo_08.jpg', '/images/cat/cat_bg_01.jpg', '/images/cat/cat_bg_04.jpg'],
  avatarA: '/images/plush/orange.jpg', avatarB: '/images/plush/white.jpg',
  catCouple: '/images/plush/notify.png', journal: '/images/plush/journal.png', catWallet: '/images/plush/wallet.png',
  wishCat: '/images/cat/cat_photo_05.jpg', walletBg: '', annivSea: '/images/cat/cat_photo_01.jpg', annivSunset: '/images/cat/cat_photo_03.jpg', memoryDefault: '/images/cat/cat_photo_10.jpg',
  catIcons,
  icons: { tea: '/images/line/tea.svg', moon: '/images/line/moon.svg', paw: '/images/line/paw.svg', cake: '/images/line/cake.svg', picnic: '/images/line/picnic.svg', hug: '/images/line/hug.svg', sea: '/images/line/sea.svg', gift: '/images/line/gift.svg', blackCat: '/images/plush/cat1.png' }
}
const getIcon = (key, custom = {}, title = '') => (custom && custom[key]) || (isUrl(key) ? key : (key === 'cake' && /奶茶|咖啡|饮品/.test(title) ? (custom.tea || ASSETS.icons.tea) : (ASSETS.icons[key] || ASSETS.icons.paw)))
const getCover = (key) => (!key ? ASSETS.annivSea : isUrl(key) ? key : (ASSETS[key] || ASSETS.annivSea))
module.exports = { ASSETS, getIcon, getCover }
