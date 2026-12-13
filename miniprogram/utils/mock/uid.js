const uid = (p) => `${p}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`

module.exports = { uid }
