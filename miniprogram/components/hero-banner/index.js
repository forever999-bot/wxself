const haptic = require('../../utils/haptic'), { ASSETS } = require('../../utils/assets'), { daysBetween } = require('../../utils/date')
Component({
  properties: { scene: { type: String, value: 'home' }, title: { type: String, value: '我们' }, subtitle: { type: String, value: '' }, home: { type: Object, value: null }, myRole: { type: String, value: 'A' }, showMineEntry: { type: Boolean, value: true }, showBack: { type: Boolean, value: false } },
  data: { statusBarHeight: 44, bannerSrc: ASSETS.banner, defaultBanner: ASSETS.banner, togetherDays: 1, meName: '橘猫', taName: '白猫', meAvatar: ASSETS.avatarA, taAvatar: ASSETS.avatarB },
  lifetimes: { attached() { const g = getApp() && getApp().globalData; if (g && g.statusBarHeight && g.statusBarHeight !== 44) this.setData({ statusBarHeight: g.statusBarHeight }) } },
  observers: {
    'home, myRole'(home, myRole) {
      if (!home) return
      const me = home.members[myRole] || {}, ta = home.members[myRole === 'A' ? 'B' : 'A'] || {}
      const days = Math.max(1, daysBetween(home.startDate) + 1), bannerSrc = (home.themeConfig && home.themeConfig.bannerImg) || ASSETS.banner
      const meName = me.name || '我', taName = ta.name || 'TA'
      const meAvatar = me.avatar || (myRole === 'A' ? ASSETS.avatarA : ASSETS.avatarB), taAvatar = ta.avatar || (myRole === 'A' ? ASSETS.avatarB : ASSETS.avatarA)
      const sig = `${bannerSrc}|${days}|${meName}|${taName}|${meAvatar}|${taAvatar}`
      if (this._heroSig === sig) return
      this._heroSig = sig
      this.setData({ bannerSrc, togetherDays: days, meName, taName, meAvatar, taAvatar })
    }
  },
  methods: {
    onOpenMine() { const now = Date.now(); if (this._navAt && now - this._navAt < 500) return; this._navAt = now; haptic(); wx.navigateTo({ url: '/pages/mine/index' }) },
    onGoBack() { haptic(); if (getCurrentPages().length > 1) wx.navigateBack(); else wx.reLaunch({ url: '/pages/home/index' }) }
  }
})
