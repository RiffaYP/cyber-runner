import { CONFIG } from '../config.js'

export const audio = {
  el: null,
  url: null,
  onEnded: null,

  ensure(url) {
    if (!url) url = this.url
    if (!url) throw new Error('audio.ensure() called without a song URL')

    if (!this.el || this.url !== url) {
      if (this.el) {
        this.el.pause()
        this.el.removeAttribute('src')
        this.el.load()
      }
      this.el = new Audio(url)
      this.el.preload = 'auto'
      this.el.loop = false
      this.el.volume = typeof CONFIG.musicVolume === 'number' ? CONFIG.musicVolume : 0.8
      this.el.addEventListener('ended', () => {
        if (typeof this.onEnded === 'function') {
          this.onEnded()
        }
      })
      this.url = url
    }
    this.el.volume = typeof CONFIG.musicVolume === 'number' ? CONFIG.musicVolume : 0.8
    return this.el
  },

  setVolume(vol) {
    CONFIG.musicVolume = Math.max(0, Math.min(1, vol))
    if (this.el) {
      this.el.volume = CONFIG.musicVolume
    }
  },

  async play(url) {
    const el = this.ensure(url)
    await el.play()
  },

  async restart(url) {
    const el = this.ensure(url)
    el.pause()
    el.currentTime = 0
    await el.play()
  },

  async prime(url) {
    const el = this.ensure(url)
    const prevMuted = el.muted
    el.muted = true
    el.currentTime = 0
    try {
      await el.play()
    } catch {
      el.muted = prevMuted
      console.warn('[cyber-runner] Audio could not be unlocked.')
      return false
    }
    el.pause()
    el.currentTime = 0
    el.muted = prevMuted
    return true
  },

  seekZero(url) {
    const el = this.ensure(url)
    el.pause()
    el.currentTime = 0
  },

  startFromBeginning(url) {
    const el = this.ensure(url)
    el.currentTime = 0
    return el.play().catch(() => {
      console.warn('[cyber-runner] Audio could not start.')
    })
  },

  pause() {
    if (this.el) this.el.pause()
  },

  async resume() {
    if (!this.el) return false
    try {
      await this.el.play()
      return true
    } catch {
      console.warn('[cyber-runner] Could not resume audio.')
      return false
    }
  },

  isEnded() {
    if (!this.el) return false
    if (this.el.ended) return true
    const dur = this.el.duration
    return Number.isFinite(dur) && dur > 0 && this.el.currentTime >= dur - 0.08
  },

  getTime() {
    if (!this.el || this.el.paused) return null
    return this.el.currentTime - CONFIG.audioOffset
  },
}
