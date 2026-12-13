const { normalizeInviteCode, invitationCard } = require('../../utils/invites')
const { enter, leave, closeSheet } = require('../../utils/motion'), haptic = require('../../utils/haptic'), { DEFAULT_TABS, buildTabs } = require('../../utils/tabs')
const { loadData, retryLoad, confirmOnce, submit } = require('../panel-state')
const service = require('../../utils/service'), { ASSETS, getIcon } = require('../../utils/assets'), { pageMeta, diffSetData } = require('../../utils/page')
const ICON_KEYS = [['gift', '礼物'], ['moon', '晚安'], ['paw', '散步'], ['tea', '饮品'], ['cake', '甜品'], ['picnic', '约会'], ['hug', '拥抱'], ['sea', '看海']].map(([key, name]) => ({ key, name }))
const PRESETS = ['heart', 'star', 'bag', 'bell', 'cat', 'paw', 'spark', 'gift', 'home', 'note']
Page({
  haptic,
  data: { home: null, myRole: 'A', themeClass: '', pageTitle: '小窝', isLocal: false, picking: false, isBound: false, partnerName: 'TA', inviteCode: '', incomingInviteCode: '', invalidInvitation: false, startDate: '', theme: 'cream-pink', hasBannerImg: false, hasCatCoupleImg: false, tabLabels: [], tabIcons: [], tabPreview: [], iconKeys: ICON_KEYS, showTabModal: false, showIconModal: false, busy: false },
  onLoad(o) {
    if (!o || !o.inviteCode) return
    const incomingInviteCode = normalizeInviteCode(o.inviteCode)
    this.setData({ incomingInviteCode, invalidInvitation: !incomingInviteCode })
  },
  onShow() { enter(this); this.loadData() },
  onHide() { leave(this); this._homeReq = null; if (!this.data.picking) this.closeModals() },
  loadData, retryLoad,
  onShareAppMessage() { return invitationCard(this._home) },
  applyHome(res) {
    if (!res || !res.ok) return
    const { home, myRole } = res, cfg = home.themeConfig || {}, me = home.members[myRole] || {}, ta = home.members[myRole === 'A' ? 'B' : 'A'] || {}
    if (this._home && (myRole !== this.data.myRole || home.inviteCode !== this._home.inviteCode)) this._profileDirty = false
    this._home = home
    diffSetData(this, {
      ...pageMeta(home, null, '小窝'), myRole, isLocal: service.isLocalMode(),
      isBound: !!(home.members && home.members.A && home.members.A.openid && home.members.B && home.members.B.openid),
      partnerName: ta.name || 'TA', inviteCode: normalizeInviteCode(home.inviteCode), ...(this._profileDirty ? {} : { startDate: home.startDate || '2026-02-25' }), theme: cfg.theme || 'cream-pink',
      preview: { banner: cfg.bannerImg || ASSETS.banner, anniv: cfg.annivCardImg || '/images/plush/mine.png', wallet: cfg.walletBgImg || ASSETS.catWallet, sticker: cfg.catCoupleImg || ASSETS.journal, avatar: me.avatar || (myRole === 'A' ? ASSETS.avatarA : ASSETS.avatarB) },
      iconKeys: ICON_KEYS.map((i) => ({ ...i, src: getIcon(i.key, cfg.customIcons) })),
      hasAnniv: !!cfg.annivCardImg, hasWallet: !!cfg.walletBgImg, hasCustomIcons: !!Object.keys(cfg.customIcons || {}).length, hasBannerImg: !!cfg.bannerImg, hasCatCoupleImg: !!cfg.catCoupleImg,
      tabLabels: DEFAULT_TABS.map((t, i) => (cfg.tabLabels || [])[i] || t.label),
      tabIcons: DEFAULT_TABS.map((t, i) => (cfg.tabIcons || [])[i] || t.iconKey),
      tabPreview: buildTabs(cfg.tabLabels, cfg.tabIcons)
    })
  },
  onField(e) {
    if (this._busy || this.data.picking) return
    const path = e.currentTarget.dataset.path
    if (path !== 'startDate') return
    this._profileDirty = true
    this.setData({ [path]: e.detail.value })
  },
  acceptInvitation() {
    if (this._busy || this.data.picking || this.data.isBound || !this.data.home) return
    const code = this.data.incomingInviteCode
    if (!code || !this.data.inviteCode || code === this.data.inviteCode) return
    haptic()
    confirmOnce(this, {
      title: '确认加入对方的小家？', content: '加入后会切换到对方的小家，原小家的记录不会合并。', confirmText: '确认加入',
      success: ({ confirm }) => {
        if (!confirm || this.data.isBound || this.data.incomingInviteCode !== code) return
        return submit(this, 'bind', () => service.call('bindByCode', { code }), {
          failMsg: '无法接受邀请，请让对方重新分享', toast: '已加入小猫小家 ♡',
          onSuccess: () => { this._profileDirty = false; this.setData({ incomingInviteCode: '', invalidInvitation: false }) }
        })
      }
    })
  },
  saveProfile() {
    if (this._busy || this.data.picking) return
    haptic()
    return submit(this, 'profile', () => service.call('updateProfile', { startDate: this.data.startDate }), {
      failMsg: '保存失败', toast: '日期已保存', onSuccess: () => { this._profileDirty = false }
    })
  },
  pickAndUpload(onUrl, { failMsg, toast, errMsg }) {
    if (this._busy || this.data.picking || this.data.closing) return
    haptic()
    this.setData({ picking: true })
    wx.chooseMedia({
      count: 1, mediaType: ['image'],
      success: async ({ tempFiles }) => {
        try {
          await submit(this, 'upload', async () => {
            let url
            try { url = await service.uploadImage(tempFiles[0].tempFilePath) } catch (_) { return { ok: false, msg: errMsg } }
            return onUrl(url)
          }, { failMsg, toast })
        } finally { this.setData({ picking: false }) }
      },
      fail: ({ errMsg }) => {
        this.setData({ picking: false })
        if (!/cancel/i.test(errMsg || '')) wx.showToast({ title: '无法选图，请检查相册权限', icon: 'none' })
      }
    })
  },
  chooseAvatar() { this.pickAndUpload((avatar) => service.call('updateProfile', { avatar }), { failMsg: '更新失败', toast: '头像已更新', errMsg: '头像上传失败' }) },
  switchTheme(e) {
    haptic(); const theme = e.currentTarget.dataset.theme
    if (!this.data.picking && theme !== this.data.theme) return submit(this, 'theme', () => service.call('updateThemeConfig', { theme }), { failMsg: '切换失败', toast: '主题已切换' })
  },
  uploadThemeImage(e) { const f = e.currentTarget.dataset.field; this.pickAndUpload((url) => service.call('updateThemeConfig', { [f]: url }), { failMsg: '更换失败', toast: '已更换装扮图', errMsg: '图片上传失败' }) },
  resetThemeImage(e) { if (this.data.picking) return; haptic(); return submit(this, 'reset', () => service.call('updateThemeConfig', { [e.currentTarget.dataset.field]: '' }), { failMsg: '重置失败', toast: '已恢复默认', toastIcon: 'none' }) },
  cycleCatBanner() {
    haptic()
    const cur = (this._home && this._home.themeConfig && this._home.themeConfig.bannerImg) || ASSETS.banner, ps = ASSETS.bannerPresets || [ASSETS.banner]
    if (this.data.picking) return
    return submit(this, 'banner', () => service.call('updateThemeConfig', { bannerImg: ps[(ps.indexOf(cur) + 1) % ps.length] }), { failMsg: '切换失败', toast: '已切换小猫横幅' })
  },
  openIconModal() { if (this._busy || this.data.picking || this.data.closing) return; haptic(); this.setData({ showIconModal: true }) },
  openTabModal() {
    if (this._busy || this.data.picking || this.data.closing) return
    haptic()
    const cfg = (this._home && this._home.themeConfig) || {}
    const tabPreview = buildTabs(cfg.tabLabels, cfg.tabIcons)
    this.setData({ showTabModal: true, tabPreview, tabLabels: tabPreview.map(t => t.label), tabIcons: (cfg.tabIcons || []).length === DEFAULT_TABS.length ? cfg.tabIcons.slice() : DEFAULT_TABS.map((t, i) => (cfg.tabIcons || [])[i] || t.iconKey) })
  },
  closeModals(e) { if (e && (this._busy || this.data.picking)) return; if (e) haptic(); closeSheet(this, { showIconModal: false, showTabModal: false }) },
  uploadCustomIcon(e) {
    const k = e.currentTarget.dataset.key
    this.pickAndUpload((url) => service.call('updateThemeConfig', { customIcons: { ...((this._home && this._home.themeConfig && this._home.themeConfig.customIcons) || {}), [k]: url } }), { failMsg: '替换失败', toast: '图标已替换', errMsg: '图标上传失败' })
  },
  resetAllIcons() {
    if (!this.data.hasCustomIcons || this._busy || this.data.picking) return
    haptic()
    confirmOnce(this, {
      title: '恢复全部商品图标？', content: '已上传的自定义图标会被默认小猫图标替换。', confirmText: '恢复默认',
      success: ({ confirm }) => confirm && submit(this, 'resetIcons', () => service.call('updateThemeConfig', { customIcons: {} }), { failMsg: '重置失败', toast: '已恢复默认小猫图标', toastIcon: 'none' })
    })
  },
  onTabLabelInput(e) { if (this._busy) return; const tabLabels = [...this.data.tabLabels]; tabLabels[Number(e.currentTarget.dataset.index)] = e.detail.value; this.setData({ tabLabels }) },
  cycleTabIcon(e) {
    if (this._busy) return
    haptic()
    const i = Number(e.currentTarget.dataset.index), tabIcons = [...this.data.tabIcons]
    tabIcons[i] = PRESETS[(PRESETS.indexOf(tabIcons[i]) + 1) % PRESETS.length]
    this.setData({ tabIcons, tabPreview: buildTabs(this.data.tabLabels, tabIcons) })
  },
  saveTabConfig() { haptic(); return submit(this, 'tabs', () => service.call('updateThemeConfig', { tabLabels: this.data.tabLabels.map((s, i) => (s || '').trim() || DEFAULT_TABS[i].label), tabIcons: this.data.tabIcons }), { failMsg: '保存失败', toast: '底边栏已更新', onSuccess: () => this.closeModals() }) },
  switchDebugRole() { if (this._busy || !this.data.isLocal) return; this._profileDirty = false; haptic(); const next = this.data.myRole === 'A' ? 'B' : 'A'; service.setDebugRole(next); wx.showToast({ title: `已切换为 ${next === 'A' ? '我(橘猫)' : 'TA(白猫)'}`, icon: 'none' }); this.loadData(true) },
  resetDemo() { if (this._busy || !this.data.isLocal) return; haptic(); confirmOnce(this, { title: '重置示例数据', content: '确定清空本地调试数据并恢复默认示例吗？', confirmColor: '#C93855', success: ({ confirm }) => { if (confirm) { this._profileDirty = false; service.resetDemoData(); wx.showToast({ title: '示例数据已重置', icon: 'success' }); this.loadData(true) } } }) }
})
