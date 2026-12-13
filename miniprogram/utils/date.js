const pad = (n) => (n < 10 ? `0${n}` : `${n}`)
let _dayKey = -1, _today = '', _todayUtc = 0
function syncDay() {
  const k = Math.floor((Date.now() + 28800000) / 86400000)
  if (k === _dayKey) return
  const d = new Date()
  _dayKey = k; _today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  _todayUtc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
}
const todayStr = () => (syncDay(), _today)
const nowTime = () => { const d = new Date(); return `${todayStr()} ${pad(d.getHours())}:${pad(d.getMinutes())}` }
const partsMs = ([y, m, d]) => Date.UTC(y, (m || 1) - 1, d || 1)
const toUtcMs = (str) => (str ? partsMs(str.split('-').map(Number)) : (syncDay(), _todayUtc))
const addDays = (str, off) => { const d = new Date(toUtcMs(str) + off * 86400000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` }
const daysBetween = (start, end = todayStr()) => Math.round((toUtcMs(end) - toUtcMs(start)) / 86400000)
function computeAnnivMeta(dateStr, today = toUtcMs()) {
  const parts = dateStr && dateStr.split('-').map(Number)
  const diff = Math.round(((parts ? partsMs(parts) : today) - today) / 86400000)
  const isToday = diff === 0, isFuture = diff > 0, absDays = diff < 0 ? Math.abs(diff) + 1 : diff
  return { diff, isToday, isFuture, absDays, unit: isToday ? '今天' : isFuture ? '天后' : '天', label: isToday ? '就是今天' : isFuture ? `${absDays} 天后` : `已经 ${absDays} 天`, shortDate: parts ? `${parts[1]}月${parts[2]}日` : '' }
}
module.exports = { todayStr, nowTime, addDays, daysBetween, toUtcMs, computeAnnivMeta }
