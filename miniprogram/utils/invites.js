const normalizeInviteCode = value => {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : ''
  return /^[A-Z0-9]{1,16}$/.test(code) ? code : ''
}

function invitationCard(home) {
  const code = normalizeInviteCode(home && home.inviteCode), members = (home && home.members) || {}
  if (!code || (members.A && members.A.openid && members.B && members.B.openid)) return { title: 'Youme', path: '/pages/home/index' }
  return { title: '邀请你入住 Youme ♡', path: '/pages/mine/index?inviteCode=' + encodeURIComponent(code) }
}

module.exports = { normalizeInviteCode, invitationCard }
