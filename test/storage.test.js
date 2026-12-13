import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { CONFIG, MODIFIERS } from '../src/config.js'
import { saveSettings, loadSettings } from '../src/storage.js'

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
})
