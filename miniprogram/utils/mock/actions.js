const profileActions = require('./actions/profile')
const memoriesActions = require('./actions/memories')
const walletActions = require('./actions/wallet')
const blindBoxActions = require('./actions/blindBox')
const couponsActions = require('./actions/coupons')
const notificationsActions = require('./actions/notifications')
const gamesActions = require('./actions/games')

module.exports = {
  ...profileActions,
  ...memoriesActions,
  ...walletActions,
  ...blindBoxActions,
  ...couponsActions,
  ...notificationsActions,
  ...gamesActions
}
