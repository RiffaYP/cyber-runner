import { describe, it, expect } from 'vitest'
import { createLaneMapper } from '../src/game/laneMapper.js'

describe('createLaneMapper (Option B-2 Structured Arcade)', () => {
  it('maps kick strictly to left lanes (0, 1) and alternates smoothly', () => {
    const mapper = createLaneMapper()
    const lanes = [
      mapper.pick({ type: 'kick' })[0].lane,
      mapper.pick({ type: 'kick' })[0].lane,
      mapper.pick({ type: 'kick' })[0].lane,
      mapper.pick({ type: 'kick' })[0].lane,
    ]
    expect(lanes).toEqual([0, 1, 0, 1])
  })

  it('maps snare strictly to right lanes (2, 3) and alternates smoothly', () => {
    const mapper = createLaneMapper()
    const lanes = [
      mapper.pick({ type: 'snare' })[0].lane,
      mapper.pick({ type: 'snare' })[0].lane,
      mapper.pick({ type: 'snare' })[0].lane,
      mapper.pick({ type: 'snare' })[0].lane,
    ]
    expect(lanes).toEqual([2, 3, 2, 3])
  })

  it('flows hat notes across lanes 1..3 without consecutive duplicates', () => {
    const mapper = createLaneMapper()
    const sequence = []
    for (let i = 0; i < 6; i++) {
      sequence.push(mapper.pick({ type: 'hat' })[0].lane)
    }
    for (let i = 0; i < sequence.length; i++) {
      expect(sequence[i]).toBeGreaterThanOrEqual(1)
      expect(sequence[i]).toBeLessThanOrEqual(3)
      if (i > 0) expect(sequence[i]).not.toBe(sequence[i - 1])
    }
  })

  it('spawns single accent note for crash when allowChords is false and Kick+Crash chord when true', () => {
    const mapper = createLaneMapper()

    const easyCrash = mapper.pick({ type: 'crash' }, { allowChords: false })
    expect(easyCrash).toEqual([{ lane: 3, type: 'crash', isAccent: true }])

    // Consecutive crash alternates to opposite outer lane (0) so it doesn't repeat lane 3
    const nextEasyCrash = mapper.pick({ type: 'crash' }, { allowChords: false })
    expect(nextEasyCrash).toEqual([{ lane: 0, type: 'crash', isAccent: true }])

    mapper.reset()
    const hardCrash = mapper.pick({ type: 'crash' }, { allowChords: true })
    expect(hardCrash).toEqual([
      { lane: 0, type: 'kick', isAccent: false },
      { lane: 3, type: 'crash', isAccent: true },
    ])
  })

  it('is deterministic after reset() and handles null noteMeta fallback safely', () => {
    const mapper = createLaneMapper()
    const runA = [
      mapper.pick({ type: 'kick' }),
      mapper.pick({ type: 'snare' }),
      mapper.pick(null),
      mapper.pick(null),
    ]

    mapper.reset()
    const runB = [
      mapper.pick({ type: 'kick' }),
      mapper.pick({ type: 'snare' }),
      mapper.pick(null),
      mapper.pick(null),
    ]

    expect(runA).toEqual(runB)
    for (const spawnList of runA) {
      for (const item of spawnList) {
        expect(item.lane).toBeGreaterThanOrEqual(0)
        expect(item.lane).toBeLessThanOrEqual(3)
      }
    }
  })
})
