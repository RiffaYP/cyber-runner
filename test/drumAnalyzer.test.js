import { describe, it, expect } from 'vitest'
import { analyzeDrumTrack, filterEventsForDifficulty } from '../src/chart/drumAnalyzer.js'

function synthesizeTestTrack(sampleRate = 44100, duration = 8) {
  const len = Math.floor(sampleRate * duration)
  const samples = new Float32Array(len)

  // 0.0 - 2.0s: pure sustained harmonic chords (piano/synth intro, no drums)
  const chordFreqs = [220, 277.18, 329.63, 440]
  for (let i = 0; i < Math.floor(2.0 * sampleRate); i++) {
    const t = i / sampleRate
    let v = 0
    for (const f of chordFreqs) v += Math.sin(2 * Math.PI * f * t)
    // Gentle fade-in over first 0.2s
    const env = Math.min(1, t / 0.2)
    samples[i] += v * 0.15 * env
  }

  // Deterministic PRNG for snare/crash noise
  let seed = 1337
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed / 2147483647) * 2 - 1
  }

  const addKick = (startSec) => {
    const start = Math.floor(startSec * sampleRate)
    const durSamples = Math.floor(0.14 * sampleRate)
    for (let j = 0; j < durSamples && start + j < len; j++) {
      const dt = j / sampleRate
      const freq = 130 * Math.exp(-dt * 22) + 52
      const env = Math.exp(-dt * 24)
      samples[start + j] += Math.sin(2 * Math.PI * freq * dt) * 0.85 * env
    }
  }

  const addSnare = (startSec) => {
    const start = Math.floor(startSec * sampleRate)
    const durSamples = Math.floor(0.12 * sampleRate)
    for (let j = 0; j < durSamples && start + j < len; j++) {
      const dt = j / sampleRate
      const body = Math.sin(2 * Math.PI * 220 * dt) * Math.exp(-dt * 30)
      const snap = rand() * Math.exp(-dt * 28)
      samples[start + j] += (body * 0.45 + snap * 0.55) * 0.75
    }
  }

  const addCrash = (startSec) => {
    const start = Math.floor(startSec * sampleRate)
    const durSamples = Math.floor(0.65 * sampleRate)
    let prev = 0
    for (let j = 0; j < durSamples && start + j < len; j++) {
      const dt = j / sampleRate
      const n = rand()
      // Simple high-pass character
      const hp = n - prev * 0.85
      prev = n
      const env = Math.exp(-dt * 3.8)
      samples[start + j] += hp * 0.55 * env
    }
  }

  // 2.5s: Opening crash + kick downbeat, followed by alternating kick/snare every 0.5s
  const expectedBeats = []
  addCrash(2.5)
  addKick(2.5)
  expectedBeats.push({ time: 2.5, isCrash: true })

  for (let t = 3.0; t <= 7.5; t += 0.5) {
    const idx = Math.round((t - 2.5) / 0.5)
    if (idx % 2 === 1) addSnare(t)
    else addKick(t)
    expectedBeats.push({ time: t, isCrash: false })
  }

  return { samples, expectedBeats }
}

describe('analyzeDrumTrack (HPSS + multi-band spectral flux)', () => {
  it('suppresses sustained harmonic intros and detects percussive hits + crash on time', () => {
    const sr = 44100
    const { samples, expectedBeats } = synthesizeTestTrack(sr, 8)
    const result = analyzeDrumTrack(samples, sr)

    const introHits = result.events.filter((e) => e.t < 2.2)
    expect(introHits.length).toBeLessThanOrEqual(1)

    const crashAt25 = result.events.find(
      (e) => e.type === 'crash' && Math.abs(e.t - 2.5) < 0.04,
    )
    expect(crashAt25).toBeDefined()

    for (const beat of expectedBeats) {
      const nearest = result.events.find((e) => Math.abs(e.t - beat.time) < 0.03)
      expect(nearest).toBeDefined()
    }
  })

  it('handles silent audio safely', () => {
    const silent = new Float32Array(44100)
    const result = analyzeDrumTrack(silent, 44100)
    expect(result.events).toEqual([])
    expect(result.bpm).toBe(120)
  })
})

describe('filterEventsForDifficulty', () => {
  const sampleEvents = [
    { t: 1.0, type: 'kick', s: 0.8 },
    { t: 1.2, type: 'hat', s: 0.5 },
    { t: 1.4, type: 'snare', s: 0.7 },
    { t: 1.5, type: 'crash', s: 0.6 },
    { t: 2.02, type: 'kick', s: 0.45 }, // weak early transient
    { t: 2.22, type: 'snare', s: 0.95 }, // strong real beat right after
  ]

  it('uses strength-first NMS so strong beats & crashes are not blocked by weak early transients', () => {
    const out = filterEventsForDifficulty(
      sampleEvents,
      { beatInterval: 0.5 },
      { useHats: false, chartMinGap: 0.28, minGapBeats: 0.65, minStrength: 0.42 },
    )
    expect(out.notes.map((n) => n.type)).toEqual(['kick', 'crash', 'snare'])
    expect(out.times).toEqual([1.0, 1.5, 2.22])
  })

  it('keeps hats and denser hits on hard while prioritizing stronger beats', () => {
    const out = filterEventsForDifficulty(
      sampleEvents,
      { beatInterval: 0.5 },
      { useHats: true, chartMinGap: 0.14, minGapBeats: 0.22, minStrength: 0.32 },
    )
    expect(out.notes.map((n) => n.type)).toEqual(['kick', 'hat', 'crash', 'kick', 'snare'])
    expect(out.times).toEqual([1.0, 1.2, 1.5, 2.02, 2.22])
  })
})
