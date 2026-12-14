import { describe, it, expect, afterEach } from 'vitest'
import { audio } from '../src/audio/audioEngine.js'

describe('audio.isEnded watchdog', () => {
  const originalEl = audio.el

  afterEach(() => {
    audio.el = originalEl
  })

  it('returns false when no audio element exists', () => {
    audio.el = null
    expect(audio.isEnded()).toBe(false)
  })

  it('returns true when native el.ended is true', () => {
    audio.el = { ended: true, duration: 180, currentTime: 180 }
    expect(audio.isEnded()).toBe(true)
  })

  it('returns true when currentTime reaches within 80ms of duration even if ended event missed', () => {
    audio.el = { ended: false, duration: 180, currentTime: 179.93 }
    expect(audio.isEnded()).toBe(true)
  })

  it('returns false mid-song or when duration is unavailable', () => {
    audio.el = { ended: false, duration: 180, currentTime: 90 }
    expect(audio.isEnded()).toBe(false)

    audio.el = { ended: false, duration: Number.NaN, currentTime: 10 }
    expect(audio.isEnded()).toBe(false)

    audio.el = { ended: false, duration: 0, currentTime: 0 }
    expect(audio.isEnded()).toBe(false)
  })
})
