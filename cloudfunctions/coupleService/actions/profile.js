module.exports = {
  updateProfile: (d, r, o, p, pt) => {
    if (p.name) { d.members[r].name = p.name; pt[`members.${r}.name`] = p.name }
    if (p.avatar !== undefined) { d.members[r].avatar = p.avatar; pt[`members.${r}.avatar`] = p.avatar }
    if (p.startDate) { d.startDate = p.startDate; pt.startDate = p.startDate }
  },
  updateThemeConfig: (d, r, o, p, pt) => { d.themeConfig = { ...d.themeConfig, ...p }; pt.themeConfig = d.themeConfig },
  unbindPartner: (d, r, o, p, pt) => { d.members.B.openid = ''; pt['members.B.openid'] = ''; pt.partnerHomeId = '' }
}
