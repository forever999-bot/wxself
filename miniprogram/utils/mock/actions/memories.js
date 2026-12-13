const { uid } = require('../uid')

module.exports = {
  addAnniversary: (d, r, o, p) => d.anniversaries.push({ id: uid('an'), title: p.title, date: p.date, icon: p.icon || 'calendar', cover: p.cover || 'annivSea', pinned: !!p.pinned }),
  deleteAnniversary: (d, r, o, p) => { d.anniversaries = d.anniversaries.filter((x) => x.id !== p.id) },
  updateAnniversary: (d, r, o, p) => { const a = (d.anniversaries || []).find((x) => x.id === p.id); if (!a) return { ok: false, msg: '纪念日不存在' }; if (p.title) a.title = p.title; if (p.date) a.date = p.date; if (p.cover) a.cover = p.cover },
  addMemory: (d, r, o, p, pn, td) => { d.memories.unshift({ id: uid('mem'), title: p.title, content: p.content, date: td, author: r, photo: p.photo || '' }); pn('memory', '新增一条本周回忆', p.title) },
  deleteMemory: (d, r, o, p) => { const n = (d.memories || []).length; d.memories = (d.memories || []).filter((x) => x.id !== p.id); if (d.memories.length === n) return { ok: false, msg: '回忆不存在' } }
}
