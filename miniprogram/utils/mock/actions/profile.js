module.exports = {
  bindByCode: (d, r, o, p) => { const code = String(p.code || '').trim().toUpperCase(); if (!code) return { ok: false, msg: '请输入邀请码' }; d.inviteCode = code; d.members.B.openid = 'local_B' },
  updateProfile: (d, r, o, p) => { if (p.name) d.members[r].name = p.name; if (p.avatar !== undefined) d.members[r].avatar = p.avatar; if (p.startDate) d.startDate = p.startDate },
  updateThemeConfig: (d, r, o, p) => { d.themeConfig = { ...d.themeConfig, ...p } },
  unbindPartner: (d) => { d.members.B.openid = '' }
}
