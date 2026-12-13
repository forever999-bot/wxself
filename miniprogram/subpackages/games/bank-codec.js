// Expands the static phrase table on first access; no platform-specific decoder.
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'
const token = /~([A-Za-z0-9_~-])/g

function decodeBank(payload, phrases) {
  return payload.replace(token, (_, key) => key === '~' ? '~' : phrases[alphabet.indexOf(key)])
}

module.exports = { decodeBank, alphabet }
