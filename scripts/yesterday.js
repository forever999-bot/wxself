const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')
const { homedir } = require('os')

const signals = [
  ['想念', /想你|想念你|想见你|想宝宝|想抱你/],
  ['爱意', /喜欢你|爱你|爱宝宝|喜欢宝宝|想亲你/],
  ['开心', /开心|高兴|太棒了|好耶|好快乐|好幸福|🥰/],
  ['笑意', /哈哈+|嘿嘿+|嘻嘻+|笑死我|🤣|😂/],
  ['难受', /不开心|难受|好痛|难过|委屈|想哭|伤心|不舒服|好失落/],
  ['疲惫', /好累|太累|累死|好困|困死|疲惫|累坏/],
  ['烦躁', /好烦|烦死|生气|气死我|好郁闷/],
  ['担心', /担心|紧张|焦虑|害怕|好慌/]
]

function classify(text) {
  const hits = new Set()
  if (/不哭不哭|别哭|你不哭|没事的宝宝|别难过|别伤心|别怕|抱抱你/.test(text)) hits.add('安慰')
  for (const part of text.split(/[，,。！!、；;\n]|(?<=[?？])/)) {
    if (/[?？]|[吗嘛]$|^(?:你|他|她|别|不要|希望|是不是|怎么|如果|为什么)|说过|你说|你还|你会|你也/.test(part.trim())) continue
    const phrase = part.replace(/不开心/g, '难过').replace(/(?:没[有]?|不再|不|别|并非)(?:是|很|太|那么|怎么|会|要)?(?:想你|喜欢你|爱你|开心|高兴|难受|难过|生气|担心|害怕|紧张|想哭|伤心|委屈)/g, '')
    for (const [label, pattern] of signals) if (pattern.test(phrase)) hits.add(label)
  }
  return [...hits]
}

function voiceSignals(date, session, expected) {
  const dir = path.join(homedir(), '.chatlab', 'sync', 'asr')
  const cache = path.join(dir, 'daily-' + encodeURIComponent(session) + '.json')
  if (!expected || !fs.existsSync(dir)) return []
  try {
    if (fs.existsSync(cache)) {
      const saved = JSON.parse(fs.readFileSync(cache, 'utf8'))
      if (saved.date === date && saved.expected === expected) return saved.rows
    }
    const args = [path.join(__dirname,'voice_day.py'), date, session]
    const output = execFileSync('python', args, { encoding:'utf8', windowsHide:true, timeout:240000, stdio:['ignore','pipe','ignore'] })
    const rows = JSON.parse(output).map(({key,ts,text}) => ({ key, ts, recognized:!!text, labels:classify(text) }))
    if (rows.length >= expected) fs.writeFileSync(cache, JSON.stringify({date,expected,rows}))
    return rows
  } catch {
    return []
  }
}

function analyze(person, audio) {
  const counts = new Map()
  for (const labels of [...person.texts.map(classify), ...audio.map(a => a.labels)]) {
    for (const label of labels) counts.set(label, (counts.get(label) || 0) + 1)
  }
  const voiceCount = Math.max(person.voices.length,audio.length)
  const recognized = audio.filter(a => a.recognized).length
  const comfort = counts.get('安慰') || 0
  counts.delete('安慰')
  const top = [...counts].sort((a,b) => b[1]-a[1]).slice(0,2)
  const details = top.map(([label,n]) => label === '笑意' ? `${n} 条消息带有笑意` : `${n} 条消息表达了${label}`)
  if (comfort) details.push(`${comfort} 条消息在安慰对方`)
  return {
    key:person.key, count:person.count, textCount:person.texts.length, voiceCount, recognized,
    mood: top.map(([label]) => label).join('、') || '暂难判断',
    detail: details.join('，') || (person.texts.length || recognized ? '没有明显的情绪线索' : '暂无可分析的内容')
  }
}

module.exports = function yesterday(runClb, cfg, today) {
  const date = new Date(Date.parse(today + 'T00:00:00Z') - 86400000).toISOString().slice(0,10)
  const groups = [cfg.meMemberIds || [3,5], cfg.taMemberIds || [2]].map(ids => new Set(ids.map(Number)))
  const people = ['me','ta'].map(key => ({ key, count: 0, texts: [], voices: [] }))
  const hours = Array(24).fill(0)
  let cursor
  do {
    const args = ['messages','list','--session',cfg.sessionId,'--since',date+'T00:00:00+08:00','--until',date+'T23:59:59+08:00','--limit','500','--format','json']
    if (cursor) args.push('--cursor',cursor)
    const {data,meta} = runClb(args, true)
    for (const msg of data.items) {
      const person = people[groups.findIndex(ids => ids.has(Number(msg.senderId)))]
      if (!person) continue
      if (msg.type === 'voice') person.voices.push(Date.parse(msg.time)/1000)
      person.count++
      hours[(new Date(msg.time).getUTCHours() + 8) % 24]++
      if (msg.type === 'text' && msg.content) person.texts.push(msg.content)
    }
    if (!meta.hasMore) break
    if (!meta.nextCursor || meta.nextCursor === cursor) throw new Error('ChatLab 昨日消息分页异常')
    cursor = meta.nextCursor
  } while (cursor)
  const audio = voiceSignals(date, cfg.sessionId, people.reduce((n,p) => n+p.voices.length,0))
  const results = people.map(person => {
    const clips = audio.filter(a => a.key === person.key)
    const remaining = [...person.voices]
    for (const {ts} of clips) {
      const i = remaining.indexOf(Number(ts))
      if (i >= 0) remaining.splice(i,1)
      else {
        person.count++
        hours[(new Date(ts*1000).getUTCHours()+8)%24]++
        person.voices.push(Number(ts))
      }
    }
    return analyze(person,clips)
  })
  const peak = hours.indexOf(Math.max(...hours))
  const total = people[0].count + people[1].count
  const shared = results.every(p => p.mood.includes('想念')) ? '你们都说了想念对方。' : ''
  return {
    date, total,
    summary: total ? `昨天共发了 ${total} 条消息，${peak} 点到 ${peak+1} 点聊得最多。${shared}` : '昨天没有查到聊天记录。',
    people: results
  }
}
