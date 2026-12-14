import { describe, it, expect } from 'vitest'
import {
  gradeRank,
  getMultiplier,
  calculateAccuracy,
  calculateGrade,
  getRunBadge,
  calculateAvgTimingMs,
  formatTimingBias,
  formatTime,
} from '../src/game/runStats.js'

describe('runStats utilities', () => {
  it('computes combo multiplier capped at 2.0x', () => {
    expect(getMultiplier(0)).toBe(1)
    expect(getMultiplier(10)).toBe(1.5)
    expect(getMultiplier(20)).toBe(2)
    expect(getMultiplier(45)).toBe(2)
  })

  it('calculates weighted accuracy with 1 decimal precision', () => {
    expect(calculateAccuracy({}, 100)).toBe(100)
    expect(calculateAccuracy({ perfect: 10 })).toBe(100)
    expect(calculateAccuracy({ perfect: 2, good: 2, ok: 0, bad: 0, miss: 0 })).toBe(87.5)
    expect(calculateAccuracy({ perfect: 1, good: 1, ok: 1, bad: 1, miss: 1 })).toBe(45)
  })

  it('assigns grades S+ through D accurately', () => {
    expect(calculateGrade(100, { perfect: 20 }, true)).toBe('S+')
    expect(calculateGrade(100, { perfect: 20 }, false)).toBe('S')
    expect(calculateGrade(95, { perfect: 18, good: 2 }, true)).toBe('S')
    expect(calculateGrade(88, { perfect: 14, good: 6 }, true)).toBe('A')
    expect(calculateGrade(78, { perfect: 10, ok: 10 }, true)).toBe('B')
    expect(calculateGrade(65, { perfect: 10, miss: 5 }, true)).toBe('C')
    expect(calculateGrade(40, { ok: 4, miss: 6 }, true)).toBe('D')
    expect(calculateGrade(0, {}, true)).toBe('D')
  })

  it('computes ALL PERFECT and FULL COMBO badges only on completed zero-miss/bad runs', () => {
    expect(getRunBadge({ perfect: 10 }, true)).toBe('ALL PERFECT')
    expect(getRunBadge({ perfect: 8, good: 2 }, true)).toBe('FULL COMBO')
    expect(getRunBadge({ perfect: 8, good: 1, ok: 1 }, true)).toBe('FULL COMBO')
    expect(getRunBadge({ perfect: 8, miss: 1 }, true)).toBeNull()
    expect(getRunBadge({ perfect: 8, bad: 1 }, true)).toBeNull()
    expect(getRunBadge({ perfect: 10 }, false)).toBeNull()
  })

  it('calculates average timing and formats EARLY/LATE/ON BEAT bias', () => {
    expect(calculateAvgTimingMs(0, 0)).toBeNull()
    expect(calculateAvgTimingMs(0.24, 10)).toBe(24)
    expect(calculateAvgTimingMs(-0.18, 10)).toBe(-18)

    expect(formatTimingBias(null)).toBe('—')
    expect(formatTimingBias(4)).toBe('ON BEAT')
    expect(formatTimingBias(-5)).toBe('ON BEAT')
    expect(formatTimingBias(19)).toBe('EARLY 19 ms')
    expect(formatTimingBias(-22)).toBe('LATE 22 ms')
  })

  it('formats playback seconds as MM:SS and ranks grades monotonically', () => {
    expect(formatTime(-5)).toBe('00:00')
    expect(formatTime(Number.NaN)).toBe('00:00')
    expect(formatTime(84)).toBe('01:24')
    expect(formatTime(238.9)).toBe('03:58')

    expect(gradeRank('S+')).toBeGreaterThan(gradeRank('S'))
    expect(gradeRank('S')).toBeGreaterThan(gradeRank('A'))
    expect(gradeRank('unknown')).toBe(-1)
  })
})
