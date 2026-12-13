const { getIcon } = require('../../utils/assets')

const positiveInt = value => /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0
const ICON_META = [['picnic', '约会'], ['tea', '饮品'], ['cake', '甜品'], ['hug', '拥抱'], ['sea', '看海'], ['gift', '礼物'], ['paw', '散步']]
const buildIcons = (c = {}) => ICON_META.map(([key, label]) => ({ key, label, url: getIcon(key, c) }))
const filterGoods = (list, f) => list.filter((g) => (f === 'ta' ? !g.isMine : f === 'me' ? g.isMine : true))

module.exports = { positiveInt, buildIcons, filterGoods }
