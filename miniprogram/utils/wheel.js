const PAL = {
  pink: ['rgba(255,224,235,.64)', 'rgba(255,244,224,.68)', 'rgba(255,210,226,.6)', 'rgba(255,236,208,.64)', 'rgba(252,222,236,.64)', 'rgba(255,247,232,.7)'],
  sky: ['rgba(220,242,253,.64)', 'rgba(222,248,240,.68)', 'rgba(204,234,251,.6)', 'rgba(208,243,233,.64)', 'rgba(230,246,254,.66)', 'rgba(216,245,236,.66)']
}
const BULBS = Array.from({ length: 16 }, (_, i) => i * 22.5)
function buildWheel(list, isSky, opts = {}) {
  const n = Array.isArray(list) ? list.length : 0
  if (!n) return { slices: [], wheelBg: '' }
  const step = 360 / n, pal = isSky ? PAL.sky : PAL.pink, maxLen = opts.maxLen || (n > 8 ? 4 : n > 6 ? 5 : 6), stops = []
  const slices = list.map((raw, i) => {
    const item = typeof raw === 'string' ? { id: `s_${i}`, text: raw, title: raw } : raw
    const startDeg = +(i * step).toFixed(3), endDeg = +((i + 1) * step).toFixed(3)
    let color = item.isPenalty ? (isSky ? 'rgba(226,210,248,.68)' : 'rgba(224,205,246,.68)') : item.isGenerous ? (isSky ? 'rgba(255,234,182,.68)' : 'rgba(255,228,168,.68)') : pal[i % pal.length]
    if (!item.isPenalty && !item.isGenerous && i === n - 1 && n > 1 && color === pal[0]) color = pal[1]
    stops.push(`${color} ${startDeg}deg ${endDeg}deg`)
    const clean = String(item.title || '').replace(opts.stripPunct ? /[，。！？、“”：；]/g : /^$/, '').trim()
    return { ...item, startDeg, midDeg: +((i + 0.5) * step).toFixed(3), shortTitle: clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean }
  })
  return { slices, wheelBg: `conic-gradient(${stops.join(', ')})` }
}
function calcSpinDeg(curDeg, midDeg, n, jitterFactor = 0.44) {
  const step = 360 / n, jitter = (Math.random() - 0.5) * step * jitterFactor
  const target = (360 - midDeg + jitter + 360) % 360, cur = ((curDeg % 360) + 360) % 360
  return +(curDeg + 2160 + ((target - cur + 360) % 360)).toFixed(2)
}
module.exports = { BULBS, buildWheel, calcSpinDeg }
