const { execFileSync } = require('child_process')
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const https = require('https')

const CHATLAB_AAD = Buffer.from('youme_chatlab:v1', 'utf8')

function encryptSnapshot(snapshot, keyHex) {
  const key = Buffer.from(String(keyHex || '').trim(), 'hex')
  if (key.length !== 32) throw new Error('invalid cryptoKey: expected 64-char hex')
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(CHATLAB_AAD)
  const data = Buffer.concat([cipher.update(JSON.stringify(snapshot), 'utf8'), cipher.final()])
  return {
    enc: 'aes-256-gcm',
    v: 1,
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: data.toString('base64'),
    updatedAt: snapshot.syncedAt || ''
  }
}

const CFG_PATH = path.join(__dirname, 'chatlab-sync.config.json')
const OUT_JS = path.join(__dirname, 'chatlabData.js')
const cfg = JSON.parse(fs.readFileSync(CFG_PATH, 'utf8'))

const CLB_MJS = path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'chatlab-cli', 'bin', 'chatlab.mjs')

function runClb(args, withMeta = false) {
  const cleanArgs = args.map((a) => String(a).replace(/\s+/g, ' ').trim())
  const out = fs.existsSync(CLB_MJS)
    ? execFileSync(process.execPath, [CLB_MJS, ...cleanArgs], {
        encoding: 'utf8',
        maxBuffer: 10 * 1024 * 1024,
        windowsHide: true
      })
    : execFileSync('clb', cleanArgs, {
        encoding: 'utf8',
        maxBuffer: 10 * 1024 * 1024,
        windowsHide: true
      })
  const lines = out.split(/\r?\n/).filter((l) => l.trim().startsWith('{'))
  const jsonStr = lines[lines.length - 1]
  if (!jsonStr) throw new Error(`clb output missing JSON: ${out.slice(0, 200)}`)
  const parsed = JSON.parse(jsonStr)
  if (!parsed.ok) throw new Error(`clb error: ${JSON.stringify(parsed)}`)
  return withMeta ? parsed : parsed.data
}

function sql(query) {
  return runClb(['sql', query, '--session', cfg.sessionId, '--format', 'json']).rows || []
}

function calcStreak(dateSet, todayStr) {
  let streak = 0
  const toUtc = (s) => {
    const [y, m, d] = s.split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  const fmt = (ms) => new Date(ms).toISOString().slice(0, 10)
  let cur = toUtc(todayStr)
  if (!dateSet.has(todayStr)) cur -= 86400000
  while (dateSet.has(fmt(cur))) {
    streak += 1
    cur -= 86400000
  }
  return streak
}

function httpsJson(url, method = 'GET', bodyObj = null) {
  return new Promise((resolve, reject) => {
    const payload = bodyObj ? Buffer.from(JSON.stringify(bodyObj), 'utf8') : null
    const req = https.request(url, {
      method,
      headers: payload ? { 'Content-Type': 'application/json', 'Content-Length': payload.length } : {}
    }, (res) => {
      let raw = ''
      res.on('data', (c) => { raw += c })
      res.on('end', () => {
        try { resolve(JSON.parse(raw)) } catch (e) { reject(new Error(raw)) }
      })
    })
    req.on('error', reject)
    if (payload) req.write(payload)
    req.end()
  })
}

async function pushToWechatCloud(snapshot) {
  const c = cfg.cloud || {}
  if (!c.enabled || !c.appId || !c.appSecret || !c.envId) {
    return { pushed: false, reason: 'cloud config incomplete' }
  }
  const tk = await httpsJson(`https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${encodeURIComponent(c.appId)}&secret=${encodeURIComponent(c.appSecret)}`)
  if (!tk.access_token) throw new Error(`getAccessToken failed: ${JSON.stringify(tk)}`)
  const token = tk.access_token
  const col = c.collection || 'youme_chatlab'
  const docId = c.docId || 'couple_snapshot_main'

  await httpsJson(`https://api.weixin.qq.com/tcb/databasecollectionadd?access_token=${token}`, 'POST', {
    env: c.envId,
    collection_name: col
  }).catch(() => {})

  const envelope = encryptSnapshot(snapshot, cfg.cryptoKey)
  const dataJson = JSON.stringify(envelope)
  const upd = await httpsJson(`https://api.weixin.qq.com/tcb/databaseupdate?access_token=${token}`, 'POST', {
    env: c.envId,
    query: `db.collection("${col}").doc("${docId}").set({data:${dataJson}})`
  })
  return { pushed: upd.errcode === 0, encrypted: true, resp: upd }
}

async function main() {
  const meIds = (cfg.meMemberIds || [3, 5]).join(',')
  const taIds = (cfg.taMemberIds || [2]).join(',')
  const validIds = `${meIds},${taIds}`
  const syncedAt = new Date(Date.now() + 8 * 3600000).toISOString().replace('T', ' ').slice(0, 16)
  const today = syncedAt.slice(0, 10)

  // 1. 总览统计
  const sumRow = sql(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN sender_id IN (${meIds}) THEN 1 ELSE 0 END) AS me_cnt,
      SUM(CASE WHEN sender_id IN (${taIds}) THEN 1 ELSE 0 END) AS ta_cnt,
      COUNT(DISTINCT date(ts, 'unixepoch', '+8 hours')) AS active_days,
      MIN(date(ts, 'unixepoch', '+8 hours')) AS first_date,
      MAX(date(ts, 'unixepoch', '+8 hours')) AS last_date
    FROM message
    WHERE sender_id IN (${validIds})
  `)[0] || {}

  const total = Number(sumRow.total || 0)
  const meCount = Number(sumRow.me_cnt || 0)
  const taCount = Number(sumRow.ta_cnt || 0)
  const meRatio = total ? Math.round((meCount / total) * 100) : 50
  const taRatio = 100 - meRatio

  // 无实际含义的虚词/代词组合/泛用词过滤表
  const STOP_WORDS = new Set([
    '我会', '不会', '不能', '不要', '不想', '没有', '不是', '可以', '应该', '可能',
    '直接', '到时候', '有时候', '时候', '时间', '现在', '今天', '明天', '昨天', '刚才',
    '已经', '一直', '一点', '一下', '一起', '一般', '一样', '一些', '有点', '有些',
    '觉得', '知道', '感觉', '以为', '意思', '啥意思', '怎么', '什么', '为什么', '哪里',
    '因为', '所以', '如果', '但是', '不过', '然后', '还是', '就是', '只是', '其实',
    '这样', '那样', '这么', '那么', '这里', '那里', '自己', '别人', '大家', '人家',
    '东西', '事情', '地方', '问题', '情况', '样子', '方面', '结果', '原因',
    '消息', '手机', '电话', '讲话', '说话', '语气', '情绪', '态度', '状态', '真的',
    '确实', '肯定', '好像', '应该', '大概', '反正', '顺便', '本来', '原来', '突然',
    '你们', '我们', '他们', '她们', '它们', '这个', '那个', '这些', '那些', '哪个'
  ])
  const isMeaningfulWord = (w) => {
    if (!w || typeof w !== 'string') return false
    const s = w.trim()
    if (s.length < 2) return false
    if (!/[\u4e00-\u9fa5A-Za-z]/.test(s)) return false
    if (STOP_WORDS.has(s)) return false
    if (/^(我|你|他|她|它|这|那|每|某)(会|是|有|要|能|想|说|看|去|来|在|就|也|都|还|没|不)$/.test(s)) return false
    return true
  }

  // 3. 高频热词 Top 12（90 天，过滤无实义词）
  const kwData = runClb(['stats', 'keywords', '--session', cfg.sessionId, '--last', '90d', '--top', '60', '--format', 'json'])
  const keywords = (kwData.items || [])
    .filter((k) => isMeaningfulWord(k.word))
    .slice(0, 12)
    .map((k) => ({ word: k.word, count: k.count }))

  // 3.5 语言偏好（我 vs TA 消息类型占比 + 专属口头禅 Top 3）
  const typeRows = sql(`
    SELECT
      CASE WHEN sender_id IN (${meIds}) THEN 'me' ELSE 'ta' END AS who,
      type,
      COUNT(*) AS cnt
    FROM message
    WHERE sender_id IN (${validIds})
    GROUP BY who, type
  `)
  const typeStats = {
    me: { total: 0, text: 0, voice: 0, sticker: 0, image: 0 },
    ta: { total: 0, text: 0, voice: 0, sticker: 0, image: 0 }
  }
  for (const r of typeRows) {
    const bucket = typeStats[r.who]
    if (!bucket) continue
    const c = Number(r.cnt || 0)
    const tp = Number(r.type)
    bucket.total += c
    if (tp === 0) bucket.text += c
    else if (tp === 2) bucket.voice += c
    else if (tp === 5) bucket.sticker += c
    else if (tp === 1) bucket.image += c
  }
  const pctOf = (part, all) => (all ? Math.round((part / all) * 100) : 0)
  const NON_CATCHPHRASE = new Set([
    '朋友', '寝室', '厕所', '生气', '伤心', '打游戏', '打电话', '着急'
  ])
  const getMemberWords = (memberName) => {
    try {
      const res = runClb(['stats', 'keywords', '--session', cfg.sessionId, '--member', memberName, '--last', '90d', '--top', '50', '--format', 'json'])
      return (res.items || [])
        .filter((k) => isMeaningfulWord(k.word))
        .map((k) => ({ word: k.word, count: k.count }))
    } catch (e) {
      return []
    }
  }
  const pickCatchphrases = (words) => {
    const picked = words.filter((w) => !NON_CATCHPHRASE.has(w.word)).slice(0, 3)
    if (picked.length < 3) {
      for (const w of words) {
        if (picked.length >= 3) break
        if (!picked.some((p) => p.word === w.word)) picked.push(w)
      }
    }
    return picked
  }
  const buildPref = (key, label, memberName) => {
    const s = typeStats[key]
    const textPct = pctOf(s.text, s.total)
    const voicePct = pctOf(s.voice, s.total)
    const stickerPct = pctOf(s.sticker, s.total)
    const imagePct = pctOf(s.image, s.total)
    let styleTag = '均衡表达派'
    if (voicePct >= 18) styleTag = '语音暖聊派'
    else if (stickerPct >= 15) styleTag = '表情包达人'
    else if (textPct >= 75) styleTag = '认真打字派'
    const allWords = getMemberWords(memberName)
    return {
      key,
      label,
      styleTag,
      channels: [
        { name: '文字', pct: textPct, count: s.text },
        { name: '语音', pct: voicePct, count: s.voice },
        { name: '表情', pct: stickerPct, count: s.sticker },
        { name: '图片', pct: imagePct, count: s.image }
      ],
      catchphrases: pickCatchphrases(allWords),
      topWords: allWords.slice(0, 6)
    }
  }
  const languagePreference = [
    buildPref('me', '我', cfg.meMemberName || 'xiaoshoudianxian'),
    buildPref('ta', cfg.partnerName || 'TA', cfg.taMemberName || cfg.partnerName || '宝宝')
  ]

  // 3.6 双方人物分析画像（开聊主动度 + 作息分布 + 多维特征）
  const starterRows = sql(`
    WITH ordered AS (
      SELECT sender_id, ts, LAG(ts) OVER (ORDER BY ts) AS prev_ts
      FROM message
      WHERE sender_id IN (${validIds})
    )
    SELECT CASE WHEN sender_id IN (${meIds}) THEN 'me' ELSE 'ta' END AS who, COUNT(*) AS starts
    FROM ordered
    WHERE prev_ts IS NULL OR (ts - prev_ts) >= 7200
    GROUP BY who
  `)
  const starterMap = { me: 0, ta: 0 }
  for (const r of starterRows) starterMap[r.who] = Number(r.starts || 0)
  const totalStarts = Math.max(1, starterMap.me + starterMap.ta)

  const periodRows = sql(`
    SELECT
      CASE WHEN sender_id IN (${meIds}) THEN 'me' ELSE 'ta' END AS who,
      SUM(CASE WHEN CAST(strftime('%H', ts, 'unixepoch', '+8 hours') AS INTEGER) BETWEEN 6 AND 11 THEN 1 ELSE 0 END) AS morning,
      SUM(CASE WHEN CAST(strftime('%H', ts, 'unixepoch', '+8 hours') AS INTEGER) BETWEEN 12 AND 17 THEN 1 ELSE 0 END) AS afternoon,
      SUM(CASE WHEN CAST(strftime('%H', ts, 'unixepoch', '+8 hours') AS INTEGER) BETWEEN 18 AND 23 THEN 1 ELSE 0 END) AS evening,
      SUM(CASE WHEN CAST(strftime('%H', ts, 'unixepoch', '+8 hours') AS INTEGER) BETWEEN 0 AND 5 THEN 1 ELSE 0 END) AS night
    FROM message
    WHERE sender_id IN (${validIds})
    GROUP BY who
  `)
  const periodMap = {
    me: { morning: 0, afternoon: 0, evening: 0, night: 0 },
    ta: { morning: 0, afternoon: 0, evening: 0, night: 0 }
  }
  for (const r of periodRows) {
    periodMap[r.who] = {
      morning: Number(r.morning || 0),
      afternoon: Number(r.afternoon || 0),
      evening: Number(r.evening || 0),
      night: Number(r.night || 0)
    }
  }

  const activeDaysSafe = Math.max(1, Number(sumRow.active_days || 1))
  const buildPersonProfile = (key, pref) => {
    const cnt = key === 'me' ? meCount : taCount
    const ratio = key === 'me' ? meRatio : taRatio
    const starts = starterMap[key] || 0
    const startPct = Math.round((starts / totalStarts) * 100)
    const p = periodMap[key]
    const dailyAvg = Math.round(cnt / activeDaysSafe)
    const periodList = [
      { name: '早间活跃', val: p.morning },
      { name: '午后活跃', val: p.afternoon },
      { name: '晚间活跃', val: p.evening },
      { name: '深夜陪伴', val: p.night }
    ].sort((a, b) => b.val - a.val)
    const topPeriod = periodList[0].name
    const nightPct = pctOf(p.night, cnt)
    const richPct = 100 - (pref.channels[0] ? pref.channels[0].pct : 50)
    const topPhrase = (pref.catchphrases[0] && pref.catchphrases[0].word) || '宝宝'

    const archetype = startPct >= 55
      ? (richPct >= 40 ? '主动粘人小甜猫' : '热情开聊小太阳')
      : (pref.channels[0].pct >= 75 ? '细腻稳重文字控' : '温柔回应陪伴猫')

    const tags = [
      pref.styleTag,
      startPct >= 55 ? `主动开聊 ${startPct}%` : `高回应陪伴`,
      topPeriod
    ]

    const summary = `${pref.label}日均发送 ${dailyAvg} 条消息，最常在${topPeriod.replace('活跃', '')}互动；${
      startPct >= 55 ? `主动发起新对话占比 ${startPct}%，非常积极找对方聊天` : `以高密度文字回应为主（文字占比 ${pref.channels[0].pct}%）`
    }，最爱说「${topPhrase}」。`

    return {
      key,
      name: pref.label,
      archetype,
      tags,
      dailyAvg,
      startPct,
      starts,
      nightCount: p.night,
      topPeriod,
      metrics: [
        { name: '表达欲', score: Math.min(100, Math.max(30, ratio * 2 - 10)) },
        { name: '主动度', score: Math.min(100, Math.max(25, startPct + 25)) },
        { name: '深夜陪伴', score: Math.min(100, Math.max(25, nightPct * 8 + 20)) },
        { name: '趣味表达', score: Math.min(100, Math.max(20, richPct * 2)) }
      ],
      summary
    }
  }
  const personProfiles = [
    buildPersonProfile('me', languagePreference[0]),
    buildPersonProfile('ta', languagePreference[1])
  ]

  // 4. 里程碑纪念日（首次聊天 + 1万 / 5万 / 10万条）
  const milestones = []
  if (sumRow.first_date) {
    milestones.push({ id: 'cl_ms_first', title: '第一次和宝宝聊天', date: sumRow.first_date, cover: 'annivSea', tag: 'ChatLab' })
  }
  const targets = [10000, 50000, 100000].filter((n) => n <= total)
  for (const n of targets) {
    const r = sql(`
      SELECT date(ts, 'unixepoch', '+8 hours') AS d
      FROM message
      WHERE sender_id IN (${validIds})
      ORDER BY ts ASC
      LIMIT 1 OFFSET ${n - 1}
    `)[0]
    if (r && r.d) {
      milestones.push({
        id: `cl_ms_${n}`,
        title: `聊天突破 ${n / 10000} 万条`,
        date: r.d,
        cover: n >= 50000 ? 'annivSunset' : 'annivSea',
        tag: 'ChatLab'
      })
    }
  }

  const yesterdayMemory = require('./yesterday')(runClb, cfg, today)

  const counts = sql(`
    SELECT date(ts, 'unixepoch', '+8 hours') AS d, COUNT(*) AS count
    FROM message WHERE sender_id IN (${validIds})
    AND ts >= strftime('%s', '${today}', '-7 days', '-8 hours') * 1
    AND ts < strftime('%s', '${today}', '-8 hours') * 1
    GROUP BY d ORDER BY d
  `)
  const daily = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.parse(today) - (7 - i) * 86400000).toISOString().slice(0, 10)
    const row = counts.find(r => r.d === date)
    return { date, count: row ? Number(row.count) : 0 }
  })
  const snapshot = {
    daily,
    syncedAt,
    sessionName: cfg.partnerName || '宝宝',
    summary: {
      totalMessages: total,
      meCount,
      taCount,
      meRatio,
      taRatio,
      activeDays: Number(sumRow.active_days || 0),
      firstDate: sumRow.first_date || '',
      lastDate: sumRow.last_date || ''
    },
    personProfiles,
    languagePreference,
    keywords,
    milestones,
    yesterdayMemory
  }

  fs.writeFileSync(OUT_JS, `module.exports = ${JSON.stringify(snapshot, null, 2)}\n`, 'utf8')
  const cloudRes = await pushToWechatCloud(snapshot)
  console.log(JSON.stringify({ ok: true, out: OUT_JS, totalMessages: total, milestones: milestones.length, cloud: cloudRes }))
}

main().catch((err) => {
  console.error('[sync-chatlab] ERROR:', err.message)
  process.exit(1)
})
