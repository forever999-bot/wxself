module.exports = {
  markRead: (d, r, o, p, pt) => { const n = d.notifications.find((x) => x.id === p.id && x.to === r); if (n) { n.read = true; pt.notifications = d.notifications } },
  markAllRead: (d, r, o, p, pt) => { d.notifications.forEach((n) => { if (n.to === r) n.read = true }); pt.notifications = d.notifications },
  deleteNotify: (d, r, o, p, pt) => {
    const set = new Set((Array.isArray(p.ids) ? p.ids : [p.id]).filter(Boolean))
    if (set.size) { d.notifications = (d.notifications || []).filter((x) => !set.has(x.id)); pt.notifications = d.notifications }
  }
}
