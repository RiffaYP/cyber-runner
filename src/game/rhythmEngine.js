import { CONFIG, activeNoteSpeed } from '../config.js'

export const rhythm = {
  startTime: 0,
  beatIndex: 0,
  isRunning: false,
  beatInterval: 60 / CONFIG.bpm,
  offset: 0,
  times: [],
  notes: [],
  cursor: 0,
  finished: false,
  useBeatGrid: false,

  configure({ beatInterval, offset }) {
    this.beatInterval = beatInterval
    this.offset = offset
  },

  setChart(chart) {
    this.times = chart && chart.times ? chart.times : []
    this.notes = chart && Array.isArray(chart.notes) ? chart.notes : []
    this.useBeatGrid = Boolean(chart?.fallback) || this.times.length === 0
  },

  reset() {
    this.startTime = performance.now() / 1000
    this.beatIndex = 0
    this.cursor = 0
    this.finished = false
    this.isRunning = true
  },

  update(audioTime, onNote) {
    if (!this.isRunning || audioTime === null) return 0

    let emitted = 0
    const travel = Math.abs(CONFIG.spawnZ - CONFIG.hitLineZ) / activeNoteSpeed()

    if (this.useBeatGrid) {
      const interval = this.beatInterval > 0 ? this.beatInterval : 60 / CONFIG.bpm
      const base = this.offset > 0 ? this.offset : interval

      while (emitted <= 8) {
        const hitTime = base + this.cursor * interval
        const spawnAt = hitTime - travel

        if (audioTime < spawnAt) break

        if (audioTime > hitTime + CONFIG.judge.ok) {
          this.cursor += 1
          continue
        }

        this.cursor += 1
        this.beatIndex += 1
        onNote(this.beatIndex, hitTime)
        emitted += 1
        if (emitted > 8) break
      }
      return emitted
    }

    if (this.cursor >= this.times.length) {
      this.finished = true
      return 0
    }

    while (this.cursor < this.times.length) {
      const idx = this.cursor
      const hitTime = this.times[idx]
      const spawnAt = hitTime - travel

      if (audioTime < spawnAt) break

      if (audioTime > hitTime + CONFIG.judge.ok) {
        this.cursor += 1
        continue
      }

      this.cursor += 1
      this.beatIndex += 1
      onNote(this.beatIndex, hitTime, this.notes[idx] ?? null)
      emitted += 1
      if (emitted > 8) break
    }
    return emitted
  },

  stop() {
    this.isRunning = false
  },
}
