const resting = { dragging: false, offset: 0, shine: 20, stretch: 1 }
Component({
  options: { styleIsolation: 'apply-shared' },
  properties: { title: String, theme: String, closing: Boolean, locked: Boolean },
  observers: {
    'locked, closing'(locked, closing) {
      if (locked || closing) this.resetDrag()
    }
  },
  data: { ...resting },
  lifetimes: { detached() { this.drag = null; clearTimeout(this.resetTimer) } },
  methods: {
    block() {},
    dismiss() { if (!this.data.closing && !this.data.locked) this.triggerEvent('close') },
    startDrag(e) {
      if (this.data.closing || this.data.locked || e.touches.length !== 1) return this.resetDrag()
      clearTimeout(this.resetTimer)
      const { clientX: x, clientY: y } = e.touches[0]
      const drag = this.drag = { x, y, grip: !!e.currentTarget.dataset.grip, points: [{ y, time: e.timeStamp }], lastTs: 0 }
      const q = this.createSelectorQuery()
      q.select('.modal-sheet').boundingClientRect(); q.select('.sheet-scroll').boundingClientRect(); q.select('.sheet-content').boundingClientRect()
      q.exec(([s, v, c]) => {
        if (this.drag !== drag) return
        if (!s || !s.height || !v || !c) return this.resetDrag()
        drag.height = s.height; drag.scrolled = c.top < v.top - 1
        if (drag.pending) this.updateDrag(drag, drag.pending)
        if (drag.ended) this.finishDrag(drag)
      })
    },
    moveDrag(e) {
      const drag = this.drag
      if (!drag || drag.ended) return
      if (e.touches.length !== 1) return this.resetDrag()
      const { clientX: x, clientY: y } = e.touches[0], pt = { x, y, time: e.timeStamp }
      if (!drag.height) drag.pending = pt
      else this.updateDrag(drag, pt)
    },
    updateDrag(drag, pt) {
      const dy = pt.y - drag.y
      if (!drag.active) {
        const dx = Math.abs(pt.x - drag.x)
        if (Math.max(dx, Math.abs(dy)) < 5) return
        if (dx > Math.abs(dy) || (!drag.grip && (drag.scrolled || dy < 0))) { this.drag = null; return }
        drag.active = true
      }
      drag.points.push(pt)
      while (drag.points.length > 1 && pt.time - drag.points[0].time > 100) drag.points.shift()
      if (pt.time - drag.lastTs < 16) return
      drag.lastTs = pt.time
      const lift = dy < 0 ? -dy / (3 - dy / 48) : 0
      this.setData({ dragging: true, offset: Math.max(0, dy), stretch: 1 + lift / drag.height, shine: Math.max(5, Math.min(95, 20 + dy * 100 / drag.height)) })
    },
    endDrag(e) {
      const drag = this.drag, t = e.changedTouches[0]
      if (!drag) return
      if (!t) return this.resetDrag()
      drag.ended = { x: t.clientX, y: t.clientY, time: e.timeStamp }
      if (drag.height) this.finishDrag(drag)
    },
    finishDrag(drag) {
      if (this.drag !== drag) return
      if (!drag.active) this.updateDrag(drag, drag.ended)
      this.drag = null
      if (!drag.active) return
      const { y, time } = drag.ended, dy = y - drag.y, first = drag.points.find((p) => time - p.time <= 100)
      if (dy > drag.height / 3 || (dy >= 24 && first && time > first.time && (y - first.y) / (time - first.time) >= 0.8)) {
        this.dismiss()
        this.resetTimer = setTimeout(() => { if (!this.data.closing && !this.drag) this.resetDrag() }, 80)
      } else this.resetDrag()
    },
    resetDrag() { this.drag = null; if (this.data.dragging) this.setData(resting) }
  }
})
