import { CONFIG } from '../config.js'
import {
  selectTempo,
  analyzeDrumTrack,
  filterEventsForDifficulty,
} from './drumAnalyzer.js'

export { selectTempo }

export const analysisJob = {
  active: false,
  cancelled: false,
  onProgress: null,
  onStateChange: null,
}

export function reportProgress(fraction, label) {
  if (!analysisJob.active) return
  if (typeof analysisJob.onProgress === 'function') {
    analysisJob.onProgress(fraction, label)
  }
}

export function throwIfCancelled() {
  if (analysisJob.cancelled) {
    const error = new Error('Analysis cancelled.')
    error.cancelled = true
    throw error
  }
}

export function showAnalysis(label = 'ANALYSING…') {
  analysisJob.active = true
  analysisJob.cancelled = false
  if (typeof analysisJob.onStateChange === 'function') {
    analysisJob.onStateChange(true, label)
  }
}

export function hideAnalysis() {
  analysisJob.active = false
  analysisJob.cancelled = false
  if (typeof analysisJob.onStateChange === 'function') {
    analysisJob.onStateChange(false)
  }
}

export const beatDetector = {
  beatCache: new Map(),
  analysing: new Map(),
  decodeCache: new Map(),
  decoding: new Map(),
  precomputedCache: new Map(),
  analysisCache: new Map(),
  analysingLive: new Map(),
  chartCache: new Map(),
  chartBuilding: new Map(),

  forget(url) {
    this.beatCache.delete(url)
    this.analysing.delete(url)
    this.analysisCache.delete(url)
    this.analysingLive.delete(url)
    for (const mode of Object.keys(CONFIG.difficulties)) {
      const key = this.chartKey(url, mode)
      this.chartCache.delete(key)
      this.chartBuilding.delete(key)
    }
  },

  chartKey(url, mode) {
    return `${mode}:${url}`
  },

  /** Detected tempo for a URL, cached with the rest of the beat analysis. */
  async getTempo(url, options = {}) {
    const tempo = await this.detect(url, options)
    return {
      beatInterval: tempo.beatInterval,
      offset: tempo.offset,
    }
  },

  resolveMode(mode) {
    return CONFIG.difficulties[mode] ? mode : CONFIG.defaultDifficulty
  },

  async loadPrecomputed(chartUrl) {
    if (!chartUrl) return null
    if (this.precomputedCache.has(chartUrl)) {
      return this.precomputedCache.get(chartUrl)
    }

    try {
      const response = await fetch(chartUrl)
      if (!response.ok) {
        this.precomputedCache.set(chartUrl, null)
        return null
      }
      const data = await response.json()
      if (!data || !Array.isArray(data.events) || data.events.length === 0) {
        this.precomputedCache.set(chartUrl, null)
        return null
      }
      this.precomputedCache.set(chartUrl, data)
      return data
    } catch {
      this.precomputedCache.set(chartUrl, null)
      return null
    }
  },

  async decode(url) {
    if (this.decodeCache.has(url)) return this.decodeCache.get(url)
    if (this.decoding.has(url)) return this.decoding.get(url)

    const job = (async () => {
      try {
        reportProgress(0.05, 'DOWNLOADING…')
        const response = await fetch(url)
        if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`)
        const buffer = await response.arrayBuffer()
        throwIfCancelled()

        reportProgress(0.3, 'DECODING AUDIO…')
        const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext
        const offline = new Ctx(1, 44100, 44100)
        const audio = await offline.decodeAudioData(buffer)
        throwIfCancelled()
        this.decodeCache.set(url, audio)
        reportProgress(0.45, 'ANALYSING…')
        return audio
      } finally {
        this.decoding.delete(url)
      }
    })()

    this.decoding.set(url, job)
    return job
  },

  async analyzeLive(url) {
    if (this.analysisCache.has(url)) return this.analysisCache.get(url)
    if (this.analysingLive.has(url)) return this.analysingLive.get(url)

    const job = (async () => {
      try {
        const audio = await this.decode(url)
        const left = audio.getChannelData(0)
        const right = audio.numberOfChannels > 1 ? audio.getChannelData(1) : left
        const mono = new Float32Array(left.length)
        for (let i = 0; i < left.length; i++) {
          mono[i] = (left[i] + right[i]) * 0.5
        }

        const result = analyzeDrumTrack(mono, audio.sampleRate, {
          onProgress: (fraction, label) => {
            throwIfCancelled()
            reportProgress(0.45 + fraction * 0.5, label)
          },
        })
        throwIfCancelled()
        this.analysisCache.set(url, result)
        return result
      } finally {
        this.analysingLive.delete(url)
      }
    })()

    this.analysingLive.set(url, job)
    return job
  },

  async detect(url, options = {}) {
    if (this.beatCache.has(url)) return this.beatCache.get(url)
    if (this.analysing.has(url)) return this.analysing.get(url)

    const job = (async () => {
      try {
        const pre = options.chartUrl
          ? await this.loadPrecomputed(options.chartUrl)
          : null

        let result
        if (pre) {
          result = {
            bpm: pre.bpm,
            beatInterval: pre.beatInterval,
            offset: pre.offset,
            source: 'precomputed',
          }
        } else {
          const live = await this.analyzeLive(url)
          result = {
            bpm: live.bpm,
            beatInterval: live.beatInterval,
            offset: live.offset,
            onsets: live.events.length,
            source: 'live-hpss',
          }
        }

        this.beatCache.set(url, result)
        console.info(
          `[cyber-runner] Detected ${result.bpm.toFixed(1)} BPM ` +
            `(beat ${result.beatInterval.toFixed(4)}s, offset ${result.offset.toFixed(3)}s, ${result.source})`,
        )
        return result
      } catch (error) {
        if (error?.cancelled) throw error
        console.warn('[cyber-runner] Beat detection failed, using fallback.', error)
        const fallback = {
          bpm: CONFIG.bpm,
          beatInterval: 60 / CONFIG.bpm,
          offset: 0,
        }
        this.beatCache.set(url, fallback)
        return fallback
      } finally {
        this.analysing.delete(url)
      }
    })()

    this.analysing.set(url, job)
    return job
  },

  async buildChart(url, options = {}) {
    const mode = this.resolveMode(options.difficulty)
    const preset = CONFIG.difficulties[mode]
    const useHats = options.useHats ?? preset.useHats
    const baseMinGap = options.chartMinGap ?? preset.chartMinGap
    const minGapBeats = options.minGapBeats ?? preset.minGapBeats ?? 0
    const minStrength = options.minStrength ?? preset.minStrength ?? 0.25
    const key = this.chartKey(url, mode)

    if (this.chartCache.has(key)) return this.chartCache.get(key)
    if (this.chartBuilding.has(key)) return this.chartBuilding.get(key)

    const job = (async () => {
      try {
        const pre = options.chartUrl
          ? await this.loadPrecomputed(options.chartUrl)
          : null

        let events
        let tempo
        let duration
        let source

        if (pre) {
          events = pre.events
          tempo = { beatInterval: pre.beatInterval, offset: pre.offset }
          duration = pre.duration || 0
          source = 'precomputed'
        } else {
          const live = await this.analyzeLive(url)
          events = live.events
          tempo = { beatInterval: live.beatInterval, offset: live.offset }
          duration = live.duration
          source = 'live-hpss'
        }

        const filtered = filterEventsForDifficulty(events, tempo, {
          useHats,
          chartMinGap: baseMinGap,
          minGapBeats,
          minStrength,
        })

        const result = {
          times: filtered.times,
          notes: filtered.notes,
          count: filtered.count,
          firstNoteTime: filtered.firstNoteTime,
          duration,
          mode,
          source,
        }

        this.chartCache.set(key, result)
        reportProgress(1, 'READY')
        const perMin = duration > 0 ? (result.count / (duration / 60)).toFixed(0) : '0'
        console.info(
          `[cyber-runner] Drum chart (${mode}, ${source}): ${result.count} notes ` +
            `(${perMin}/min), first at ${result.firstNoteTime.toFixed(2)}s`,
        )
        return result
      } catch (error) {
        if (error.cancelled) {
          throw error
        }
        console.warn(
          '[cyber-runner] Drum chart failed; falling back to the beat grid.',
          error,
        )
        const fallback = {
          times: [],
          notes: [],
          count: 0,
          firstNoteTime: 0,
          duration: 0,
          fallback: true,
          mode,
        }
        this.chartCache.set(key, fallback)
        return fallback
      } finally {
        this.chartBuilding.delete(key)
      }
    })()

    this.chartBuilding.set(key, job)
    return job
  },
}
