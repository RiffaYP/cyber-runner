import { describe, it, expect, beforeEach } from 'vitest'
import { CONFIG, MODIFIERS } from '../src/config.js'
import { rhythm } from '../src/game/rhythmEngine.js'

describe('rhythmEngine', () => {
  const travel = Math.abs(CONFIG.spawnZ - CONFIG.hitLineZ) / CONFIG.noteSpeed

  beforeEach(() => {
    MODIFIERS.speed = 1
    rhythm.configure({ beatInterval: 0.5, offset: 0 })
    rhythm.setChart({ times: [] })
    rhythm.reset()
  })

  it('emits notes from chart.times and marks finished after the last note', () => {
    rhythm.setChart({ times: [4, 5] })
    rhythm.reset()

    const notes = []
    rhythm.update(4 - travel + 0.01, (idx, t) => notes.push({ idx, t }))
    expect(notes).toEqual([{ idx: 1, t: 4 }])
    expect(rhythm.finished).toBe(false)

    rhythm.update(5 - travel + 0.01, (idx, t) => notes.push({ idx, t }))
    expect(notes).toEqual([
      { idx: 1, t: 4 },
      { idx: 2, t: 5 },
    ])

    rhythm.update(6, () => {})
    expect(rhythm.finished).toBe(true)
  })

  it('passes note metadata to onNote when chart.notes is provided', () => {
    rhythm.setChart({
      times: [4, 4.5],
      notes: [
        { time: 4, type: 'crash', strength: 0.92 },
        { time: 4.5, type: 'snare', strength: 0.8 },
      ],
    })
    rhythm.reset()

    const emitted = []
    rhythm.update(4.5 - travel + 0.01, (idx, t, meta) =>
      emitted.push({ idx, t, meta }),
    )
    expect(emitted).toEqual([
      { idx: 1, t: 4, meta: { time: 4, type: 'crash', strength: 0.92 } },
      { idx: 2, t: 4.5, meta: { time: 4.5, type: 'snare', strength: 0.8 } },
    ])
  })

  it('generates strictly positive beat-grid notes when drum chart falls back', () => {
    rhythm.configure({ beatInterval: 0.5, offset: 0 })
    rhythm.setChart({ times: [], fallback: true })
    rhythm.reset()

    const notes = []
    // With offset 0, base becomes beatInterval (0.5s > 0).
    // At audioTime = 0, travel is ~3.167s, so hitTimes 0.5..3.0s should spawn.
    rhythm.update(0, (idx, t) => notes.push({ idx, t }))
    expect(notes.length).toBeGreaterThan(0)
    expect(notes[0].t).toBeCloseTo(0.5, 5)
    for (let i = 1; i < notes.length; i++) {
      expect(notes[i].t - notes[i - 1].t).toBeCloseTo(0.5, 5)
      expect(notes[i].t).toBeGreaterThan(0)
    }
  })

  it('respects positive beat offset and skips already-passed beats in fallback mode', () => {
    rhythm.configure({ beatInterval: 0.5, offset: 0.2 })
    rhythm.setChart({ times: [], fallback: true })
    rhythm.reset()

    const notes = []
    // Beat 0 = 0.2s, Beat 1 = 0.7s (both already passed CONFIG.judge.ok at audioTime = 1.0s)
    // Beat 2 = 1.2s is within window / upcoming
    rhythm.update(1.0, (idx, t) => notes.push({ idx, t }))
    expect(notes[0].t).toBeCloseTo(1.2, 5)
  })
})
