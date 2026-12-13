module.exports = {
  markRead: (d, r, o, p) => { const n = d.notifications.find((x) => x.id === p.id && x.to === r); if (n) n.read = true },
  markAllRead: (d, r) => d.notifications.forEach((n) => { if (n.to === r) n.read = true }),
  deleteNotify: (d, r, o, p) => { const set = new Set((Array.isArray(p.ids) ? p.ids : [p.id]).filter(Boolean)); if (set.size) d.notifications = (d.notifications || []).filter((x) => !set.has(x.id)) }
}
