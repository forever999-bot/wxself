const {test} = require('node:test'), assert = require('node:assert/strict'), vm = require('node:vm'), fs = require('node:fs')
function setup(mode = 'tabs', measured = false) {
  const module = {exports: {}}, state = {}, nodes = new Map(), calls = []
  vm.runInNewContext(fs.readFileSync(require.resolve('../miniprogram/utils/gesture.wxs'), 'utf8'), { module, getDate: () => ({getTime: () => 1000}) })
  const g = module.exports
  const owner = {getState: () => state, callMethod: (name, data) => calls.push({name, index: data.index}), selectComponent(key) {
    if (!nodes.has(key)) nodes.set(key, {style: {}, classes: new Set(), setStyle(s) {Object.assign(this.style,s)}, addClass(c){this.classes.add(c)}, removeClass(c){this.classes.delete(c)}})
    return nodes.get(key)
  }}
  owner.selectAllComponents = key => Array.from({length:5}, (_,i) => owner.selectComponent(key+i))
  const count = mode === 'dock' ? 5 : 3, width = count * 100
  if (measured) g.sRect({mode,count,left:10,right:10+width,width,top:0,bottom:88},null,owner)
  const ev = (index,x,y=52) => ({touches:[{identifier:1,clientX:x,clientY:y}], changedTouches:[{identifier:1,clientX:x,clientY:y}], currentTarget:{dataset:{mode,index,count,width,left:10}}})
  return {state,g,owner,nodes,ev,calls, selects:()=>calls.filter(c=>c.name==='onSliderSelect').map(c=>c.index)}
}

test('drag before measurement tracks the glass and content; release snaps once',()=>{
  const {g,owner,nodes,ev,selects}=setup()
  g.sStart(ev(0,60),owner); assert.ok(nodes.get('.tabs').classes.has('pressed'))
  g.sMove(ev(0,119),owner)
  assert.ok(nodes.get('.section-track').classes.has('tracking'))
  assert.match(nodes.get('.lens').style.transform,/59[.]?\d*%/)
  assert.notEqual(nodes.get('.tab-reflection').style.transform,'translate3d(0%,0,0)')
  g.sEnd(ev(0,119),owner); g.sTap(ev(0,119),owner)
  assert.equal(nodes.get('.lens').style.transform,'translate3d(100%,0,0)')
  assert.equal(nodes.get('.tabs').classes.has('pressed'),false); assert.deepEqual(selects(),[1])
})

test('tap selection, vertical cancellation, and cancel after drag keep a valid selection',()=>{
  const {g,owner,nodes,ev,selects}=setup('tabs',true)
  g.sStart(ev(1,160),owner); g.sEnd(ev(1,160),owner)
  g.sStart(ev(1,160),owner); g.sMove(ev(1,163,95),owner); g.sEnd(ev(1,163,95),owner)
  g.sStart(ev(1,160),owner); g.sMove(ev(1,245),owner); g.sCancel(ev(1,245),owner)
  assert.deepEqual(selects(),[1]); assert.equal(nodes.get('.lens').style.transform,'translate3d(100%,0,0)')
  assert.equal(nodes.get('.section-track').classes.has('tracking'),false)
})

test('dock taps blend only the previous and target pages, then release them for dragging',()=>{
  const {g,owner,nodes,ev}=setup('dock',true)
  g.sStart(ev(4,460),owner); g.sEnd(ev(4,460),owner)
  g.sSync(4,0,owner)
  assert.ok(nodes.get('.pages').classes.has('direct'))
  assert.equal(nodes.get('.pages').style.transform,'translate3d(-400%,0,0)')
  assert.equal(nodes.get('.module0').style.transform,'translate3d(400%,0,0)')
  assert.ok(nodes.get('.module0').classes.has('departing'))
  g.sSync(1,4,owner)
  assert.equal(nodes.get('.module0').style.transform,'none')
  assert.equal(nodes.get('.module4').style.transform,'translate3d(-300%,0,0)')
  g.sStart(ev(1,160),owner); g.sMove(ev(1,190),owner)
  assert.equal(nodes.get('.module4').classes.has('departing'),false)
  assert.equal(nodes.get('.pages').classes.has('direct'),false)
  assert.ok(nodes.get('.pages').classes.has('tracking'))
})

test('shared gesture keeps dock flip and its liquid reflection working',()=>{
  const {g,owner,nodes,ev,selects}=setup('dock',true)
  g.sStart(ev(0,55),owner); g.sMove(ev(0,216),owner); g.sEnd(ev(0,216),owner)
  assert.deepEqual(selects(),[2]); assert.equal(nodes.get('.pages').style.transform,'translate3d(-200%,0,0)')
  assert.equal(nodes.get('.reflection').style.transform,'translate3d(-40%,0,0)')
})

test('ChatLab captures the touch move itself instead of delegating it to the outer scroll view',()=>{
  const markup=fs.readFileSync(require.resolve('../miniprogram/pages/chatlab/index.wxml'),'utf8')
  assert.match(markup,/catchtouchmove="{{g.sMove}}"/)
  assert.match(markup,/catchtouchcancel="{{g.sCancel}}"/)
  assert.match(markup,/bindtap="{{g.sTap}}"/)
})

test('game category drag still selects after scrolling the header out of view',()=>{
  const {g,owner,ev,selects}=setup('cat',true)
  g.sStart(ev(0,60,226),owner)
  g.sMove(ev(0,160,225),owner)
  g.sEnd(ev(0,160,225),owner)
  assert.deepEqual(selects(),[1])
})

test('glass highlights and stretch follow gesture direction and settle on release',()=>{
  for (const mode of ['dock','tabs','cat']) {
    const {g,owner,nodes,ev,selects}=setup(mode,true)
    const key={dock:'.lens',tabs:'.tab-glass',cat:'.cat-lens'}[mode]
    g.sStart({...ev(1,160),timeStamp:100},owner)
    g.sMove({...ev(1,210),timeStamp:116},owner)
    assert.equal(nodes.get(key).style.transform,'scale(1.24,0.88)')
    assert.equal(nodes.get(key).style.transformOrigin,'left center')
    const firstLight=nodes.get('.liquid-light').style.transform
    g.sMove({...ev(1,185),timeStamp:132},owner)
    assert.notEqual(nodes.get('.liquid-light').style.transform,firstLight)
    assert.equal(nodes.get(key).style.transformOrigin,'right center')
    g.sEnd({...ev(1,185),timeStamp:160},owner)
    assert.equal(nodes.get(key).style.transform,'none')
    assert.equal(nodes.get('.liquid-light').style.transform,mode==='dock'?'translate3d(-10%,0,0)':'translate3d(0%,0,0)')
    assert.equal(selects().length,1)
  }
})

test('boundary resistance moves the glass without exposing a missing content pane',()=>{
  for (const mode of ['dock','tabs']) {
    const {g,owner,nodes,ev}=setup(mode,true)
    const slider=mode==='dock'?'.slider':'.lens', track=mode==='dock'?'.pages':'.section-track'
    g.sStart({...ev(0,62),timeStamp:100},owner)
    g.sMove({...ev(0,17),timeStamp:116},owner)
    const x=Number(nodes.get(slider).style.transform.slice(12).split('%')[0])
    assert.ok(x < 0 && x > -18, String(x))
    assert.equal(nodes.get(track).style.transform,'translate3d(0%,0,0)')
    g.sCancel(ev(0,17),owner)
    assert.equal(nodes.get(slider).style.transform,'translate3d(0%,0,0)')
  }
})
