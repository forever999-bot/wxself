module.exports = (type = 'light') => {
  if (typeof wx.vibrateShort !== 'function') return
  try { wx.vibrateShort({ type, fail: () => { try { wx.vibrateShort({ fail() {} }) } catch (e) {} } }) } catch (e) {}
}
