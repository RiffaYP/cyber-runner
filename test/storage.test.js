import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { CONFIG, MODIFIERS } from '../src/config.js'
import { saveSettings, loadSettings, highScores } from '../src/storage.js'

describe('Settings persistence', () => {
  let originalWindow
  let store

  beforeEach(() => {
    originalWindow = globalThis.window
    store = new Map()
    globalThis.window = {
      localStorage: {
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, val) => store.set(key, String(val)),
      },
    }
  })

  afterEach(() => {
    globalThis.window = originalWindow
    CONFIG.audioOffset = 0
    MODIFIERS.speed = 1
    MODIFIERS.noFail = false
    MODIFIERS.mirror = false
  })

  it('persists difficulty selection and loads it back', () => {
    saveSettings({ difficulty: 'hard' })
    const loaded = loadSettings()
    expect(loaded.difficulty).toBe('hard')
  })

  it('preserves previously saved difficulty on subsequent saveSettings calls without extra', () => {
    saveSettings({ difficulty: 'hard' })
    MODIFIERS.speed = 1.5
    saveSettings()

    const loaded = loadSettings()
    expect(loaded.difficulty).toBe('hard')
    expect(MODIFIERS.speed).toBe(1.5)
  })

  it('stores and upgrades grade and accuracy in highScores while keeping legacy fields compatible', () => {
    highScores.data = {
      sofaraway: {
        easy: { score: 12000, combo: 40 },
      },
    }
    const song = { id: 'sofaraway', url: '/songs/so-far-away.mp3' }

    const first = highScores.submit(song, 'easy', {
      score: 15000,
      maxCombo: 35,
      accuracy: 92.4,
      grade: 'A',
    })
    expect(first.isScore).toBe(true)
    expect(first.isCombo).toBe(false)
    expect(first.best).toEqual({
      score: 15000,
      combo: 40,
      accuracy: 92.4,
      grade: 'A',
    })

    const second = highScores.submit(song, 'easy', {
      score: 14000,
      maxCombo: 55,
      accuracy: 96.1,
      grade: 'S',
    })
    expect(second.best).toEqual({
      score: 15000,
      combo: 55,
      accuracy: 96.1,
      grade: 'S',
    })
  })
})
