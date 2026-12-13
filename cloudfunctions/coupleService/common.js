const padDate = (ms) => new Date(ms).toISOString().slice(0, 10)
const todayStr = () => padDate(Date.now() + 28800000)
const addDays = (b, d) => padDate(Date.parse(`${b}T00:00:00Z`) + d * 86400000)
const nowTime = () => new Date(Date.now() + 28800000).toISOString().replace('T', ' ').slice(0, 16)
const uid = (p) => `${p}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`

module.exports = { todayStr, addDays, nowTime, uid }
