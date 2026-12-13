/**
 * Pure-JS drum onset & tempo analyzer using STFT + median-filter HPSS
 * (Harmonic-Percussive Source Separation) + multi-band spectral flux.
 *
 * Runs identically in browser (live uploaded MP3s) and Node (offline chart
 * generator). Zero DOM / Web Audio dependencies.
 */

/**
 * Choose the tempo whose grid the detected onsets cluster on most tightly.
 *
 * @param {number[]} onsets  onset times in seconds
 * @param {{lag:number, score:number}[]} candidates  autocorr peaks (lag in frames of 10ms)
 * @returns {{beatInterval:number, offset:number, strength:number}}
 */
export function selectTempo(onsets, candidates) {
  if (!onsets.length || !candidates.length) {
    return { beatInterval: 0.5, offset: 0, strength: 0 }
  }

  const fitGrid = (beatInterval) => {
    const tolerance = 0.05
    let bestOffset = 0
    let bestHits = -1
    for (let offset = 0; offset < beatInterval; offset += 0.005) {
      let hits = 0
      for (const time of onsets) {
        const phase = (((time - offset) % beatInterval) + beatInterval) % beatInterval
        if (Math.min(phase, beatInterval - phase) < tolerance) hits++
      }
      if (hits > bestHits) {
        bestHits = hits
        bestOffset = offset
      }
    }
    return { offset: bestOffset }
  }

  const meanGridDistance = (beatInterval, offset) => {
    let sum = 0
    for (const time of onsets) {
      const phase = (((time - offset) % beatInterval) + beatInterval) % beatInterval
      sum += Math.min(phase, beatInterval - phase)
    }
    return sum / onsets.length
  }

  let best = null
  const maxScore = candidates.reduce((m, c) => Math.max(m, c.score), 0) || 1
  for (const candidate of candidates) {
    const beatInterval = candidate.lag * 0.01
    const { offset } = fitGrid(beatInterval)
    const meanDist = meanGridDistance(beatInterval, offset)
    const fitQuality = Math.max(0, 1 - meanDist / (beatInterval * 0.5))
    const strength = fitQuality + 0.05 * (candidate.score / maxScore)
    if (!best || strength > best.strength) {
      best = { beatInterval, offset, strength }
    }
  }
  return best
}

function createFftTables(n) {
  const bits = Math.round(Math.log2(n))
  const rev = new Uint16Array(n)
  for (let i = 0; i < n; i++) {
    let x = i
    let r = 0
    for (let b = 0; b < bits; b++) {
      r = (r << 1) | (x & 1)
      x >>= 1
    }
    rev[i] = r
  }

  const cosTable = new Float32Array(n / 2)
  const sinTable = new Float32Array(n / 2)
  for (let i = 0; i < n / 2; i++) {
    const angle = (-2 * Math.PI * i) / n
    cosTable[i] = Math.cos(angle)
    sinTable[i] = Math.sin(angle)
  }

  return { rev, cosTable, sinTable }
}

function fftInPlace(re, im, n, tables) {
  const { rev, cosTable, sinTable } = tables
  for (let i = 0; i < n; i++) {
    const j = rev[i]
    if (i < j) {
      const tr = re[i]
      re[i] = re[j]
      re[j] = tr
      const ti = im[i]
      im[i] = im[j]
      im[j] = ti
    }
  }

  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1
    const step = n / size
    for (let i = 0; i < n; i += size) {
      for (let k = 0; k < half; k++) {
        const idx = k * step
        const wr = cosTable[idx]
        const wi = sinTable[idx]
        const e = i + k
        const o = e + half
        const tr = wr * re[o] - wi * im[o]
        const ti = wr * im[o] + wi * re[o]
        re[o] = re[e] - tr
        im[o] = im[e] - ti
        re[e] += tr
        im[e] += ti
      }
    }
  }
}

function median9(buf) {
  for (let i = 1; i < 9; i++) {
    const key = buf[i]
    let j = i - 1
    while (j >= 0 && buf[j] > key) {
      buf[j + 1] = buf[j]
      j--
    }
    buf[j + 1] = key
  }
  return buf[4]
}

function percentile(arr, p) {
  if (!arr.length) return 0
  const sorted = Float32Array.from(arr).sort()
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)))
  return sorted[idx] || 0
}

function positivePercentile(arr, p, eps = 1e-6) {
  const pos = []
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] > eps) pos.push(arr[i])
  }
  if (!pos.length) return 0
  pos.sort((a, b) => a - b)
  const idx = Math.min(pos.length - 1, Math.max(0, Math.floor(pos.length * p)))
  return pos[idx] || 0
}

function bandFluxMean(currBase, prevBase, percMag, b0, b1) {
  let sum = 0
  let count = 0
  for (let f = b0; f <= b1; f++) {
    const c = Math.log(1 + 6 * percMag[currBase + f])
    const p = Math.log(1 + 6 * percMag[prevBase + f])
    const d = c - p
    if (d > 0) sum += d
    count++
  }
  return count > 0 ? sum / count : 0
}

function estimateTempoFromFlux(totalFlux, hopSec) {
  const n = totalFlux.length
  if (n < 32) {
    return { bpm: 120, beatInterval: 0.5, offset: 0 }
  }

  const onset = new Float32Array(n)
  const prefix = new Float64Array(n + 1)
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + totalFlux[i]

  const halfWin = 40
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - halfWin)
    const hi = Math.min(n - 1, i + halfWin)
    const mean = (prefix[hi + 1] - prefix[lo]) / (hi - lo + 1)
    const v = totalFlux[i] - mean
    onset[i] = v > 0 ? v : 0
  }

  const minLag = Math.max(2, Math.round(60 / 200 / hopSec))
  const maxLag = Math.min(n - 2, Math.round(60 / 60 / hopSec))
  const autocorr = new Float64Array(maxLag + 2)

  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0
    for (let i = 0; i + lag < n; i++) sum += onset[i] * onset[i + lag]
    autocorr[lag] = sum / (n - lag)
  }

  const parabolicLag = (lag) => {
    const y0 = autocorr[lag - 1]
    const y1 = autocorr[lag]
    const y2 = autocorr[lag + 1]
    const denom = y0 - 2 * y1 + y2
    const delta = denom === 0 ? 0 : (0.5 * (y0 - y2)) / denom
    return lag + Math.max(-0.5, Math.min(0.5, delta))
  }

  let peak = 0
  for (let i = 1; i < n; i++) {
    if (onset[i] > peak) peak = onset[i]
  }
  const onsets = []
  const thresh = peak * 0.25
  for (let i = 1; i < n; i++) {
    if (onset[i] >= thresh) onsets.push(i * hopSec)
  }

  const lagScale = hopSec / 0.01
  const candidates = []
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    const isPeak = autocorr[lag] > autocorr[lag - 1] && autocorr[lag] >= autocorr[lag + 1]
    if (!isPeak || autocorr[lag] <= 0) continue
    candidates.push({ lag: parabolicLag(lag) * lagScale, score: autocorr[lag] })
  }
  if (candidates.length === 0) candidates.push({ lag: minLag * lagScale, score: 0 })

  const best = selectTempo(onsets, candidates)
  return {
    bpm: 60 / best.beatInterval,
    beatInterval: best.beatInterval,
    offset: best.offset,
  }
}

/**
 * Analyze mono PCM audio and extract percussive drum events + tempo.
 *
 * @param {Float32Array} monoSamples
 * @param {number} sampleRate
 * @param {{onProgress?: (fraction:number, label?:string)=>void}} [options]
 * @returns {{bpm:number, beatInterval:number, offset:number, duration:number, events:Array<{t:number, type:'kick'|'snare'|'crash'|'hat', s:number}>}}
 */
export function analyzeDrumTrack(monoSamples, sampleRate, options = {}) {
  const { onProgress } = options
  const duration = monoSamples.length / sampleRate

  let maxAbs = 0
  for (let i = 0; i < monoSamples.length; i++) {
    const a = Math.abs(monoSamples[i])
    if (a > maxAbs) maxAbs = a
  }

  if (maxAbs < 1e-6 || monoSamples.length < 2048) {
    return { bpm: 120, beatInterval: 0.5, offset: 0, duration, events: [] }
  }

  let sr = sampleRate
  let pcm
  if (sampleRate >= 40000) {
    const len = Math.floor(monoSamples.length / 2)
    pcm = new Float32Array(len)
    const inv = 0.5 / maxAbs
    for (let i = 0; i < len; i++) {
      pcm[i] = (monoSamples[i * 2] + monoSamples[i * 2 + 1]) * inv
    }
    sr = sampleRate / 2
  } else {
    pcm = new Float32Array(monoSamples.length)
    const inv = 1 / maxAbs
    for (let i = 0; i < monoSamples.length; i++) pcm[i] = monoSamples[i] * inv
  }

  const fftSize = 1024
  const hopSize = 256
  const hopSec = hopSize / sr
  const numBins = fftSize / 2 + 1
  const numFrames = Math.max(0, Math.floor(pcm.length / hopSize))
  const halfFft = fftSize >> 1

  if (numFrames < 16) {
    return { bpm: 120, beatInterval: 0.5, offset: 0, duration, events: [] }
  }

  const hann = new Float32Array(fftSize)
  for (let i = 0; i < fftSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)))
  }

  const tables = createFftTables(fftSize)
  const re = new Float32Array(fftSize)
  const im = new Float32Array(fftSize)
  const mag = new Float32Array(numFrames * numBins)

  const magScale = 4 / fftSize
  for (let t = 0; t < numFrames; t++) {
    const center = t * hopSize
    const start = center - halfFft
    for (let i = 0; i < fftSize; i++) {
      const idx = start + i
      re[i] = idx >= 0 && idx < pcm.length ? pcm[idx] * hann[i] : 0
      im[i] = 0
    }
    fftInPlace(re, im, fftSize, tables)
    const base = t * numBins
    for (let f = 0; f < numBins; f++) {
      mag[base + f] = Math.hypot(re[f], im[f]) * magScale
    }
  }
  onProgress?.(0.25, 'ANALYSING SPECTRUM…')

  // Median-filter HPSS (kernel size 9 across time for harmonic, frequency for percussive)
  const percMag = new Float32Array(numFrames * numBins)
  const hBuf = new Float32Array(9)
  const pBuf = new Float32Array(9)

  for (let t = 0; t < numFrames; t++) {
    const tBase = t * numBins
    for (let f = 0; f < numBins; f++) {
      for (let k = -4; k <= 4; k++) {
        const tt = Math.max(0, Math.min(numFrames - 1, t + k))
        hBuf[k + 4] = mag[tt * numBins + f]
      }
      const H = median9(hBuf)

      for (let k = -4; k <= 4; k++) {
        const ff = Math.max(0, Math.min(numBins - 1, f + k))
        pBuf[k + 4] = mag[tBase + ff]
      }
      const P = median9(pBuf)

      const p2 = P * P
      const h2 = H * H
      const mask = p2 / (p2 + h2 + 1e-12)
      percMag[tBase + f] = mag[tBase + f] * mask
    }
  }
  onProgress?.(0.6, 'SEPARATING DRUMS…')

  const hzToBin = (hz) => Math.max(1, Math.min(numBins - 1, Math.round((hz * fftSize) / sr)))
  const kickLo = hzToBin(40)
  const kickHi = hzToBin(115)
  const bodyLo = hzToBin(160)
  const bodyHi = hzToBin(380)
  const snapLo = hzToBin(1800)
  const snapHi = hzToBin(5500)
  const highLo = hzToBin(3500)
  const highHi = hzToBin(10500)
  const hatLo = hzToBin(6500)
  const hatHi = hzToBin(10500)

  const kickFlux = new Float32Array(numFrames)
  const snareFlux = new Float32Array(numFrames)
  const highFlux = new Float32Array(numFrames)
  const hatFlux = new Float32Array(numFrames)
  const totalPercFlux = new Float32Array(numFrames)
  const rawHighEnergy = new Float32Array(numFrames)
  const framePercEnergy = new Float32Array(numFrames)

  const highCount = Math.max(1, highHi - highLo + 1)
  const totalPercBins = Math.max(1, highHi - kickLo + 1)

  for (let t = 0; t < numFrames; t++) {
    const base = t * numBins
    let highSum = 0
    for (let f = highLo; f <= highHi; f++) highSum += mag[base + f]
    rawHighEnergy[t] = highSum / highCount

    let percSum = 0
    for (let f = kickLo; f <= highHi; f++) percSum += percMag[base + f]
    framePercEnergy[t] = percSum / totalPercBins

    if (t === 0) continue
    const prev = (t - 1) * numBins

    const kf = bandFluxMean(base, prev, percMag, kickLo, kickHi)
    const sb = bandFluxMean(base, prev, percMag, bodyLo, bodyHi)
    const ss = bandFluxMean(base, prev, percMag, snapLo, snapHi)
    const sf = Math.sqrt(sb * ss)
    const cf = bandFluxMean(base, prev, percMag, highLo, highHi)
    const hf = bandFluxMean(base, prev, percMag, hatLo, hatHi)

    kickFlux[t] = kf
    snareFlux[t] = sf
    highFlux[t] = cf
    hatFlux[t] = hf
    totalPercFlux[t] = kf + sf + 0.5 * cf
  }
  onProgress?.(0.8, 'FINDING DRUM HITS…')

  const tempo = estimateTempoFromFlux(totalPercFlux, hopSec)

  const percRef = positivePercentile(framePercEnergy, 0.95, 1e-5)
  const percGate = Math.max(1e-4, percRef * 0.2)

  const pickPeaks = (flux, { floorRatio, localMult, minGapSec, localHalfWin = 28 }) => {
    const n = flux.length
    const normRef = Math.max(1e-6, percentile(flux, 0.992))
    const globalFloor = normRef * floorRatio

    const prefix = new Float64Array(n + 1)
    for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + flux[i]

    const raw = []
    for (let t = 2; t < n - 2; t++) {
      if (framePercEnergy[t] < percGate) continue
      const val = flux[t]
      if (val < globalFloor) continue
      if (
        val <= flux[t - 1] ||
        val < flux[t + 1] ||
        val < flux[t - 2] ||
        val < flux[t + 2]
      ) {
        continue
      }

      const lo = Math.max(0, t - localHalfWin)
      const hi = Math.min(n - 1, t + localHalfWin)
      const localMean = (prefix[hi + 1] - prefix[lo]) / (hi - lo + 1)
      if (val < localMean * localMult + normRef * 0.08) continue

      const y0 = flux[t - 1]
      const y1 = val
      const y2 = flux[t + 1]
      const denom = y0 - 2 * y1 + y2
      const delta = denom === 0 ? 0 : Math.max(-0.5, Math.min(0.5, (0.5 * (y0 - y2)) / denom))

      raw.push({
        frame: t,
        t: (t + delta) * hopSec,
        rawVal: val,
        s: Math.min(1, val / normRef),
      })
    }

    const merged = []
    for (const hit of raw) {
      const last = merged[merged.length - 1]
      if (last && hit.t - last.t < minGapSec) {
        if (hit.rawVal > last.rawVal) {
          last.frame = hit.frame
          last.t = hit.t
          last.rawVal = hit.rawVal
          last.s = hit.s
        }
        continue
      }
      merged.push(hit)
    }
    return merged
  }

  const kickHits = pickPeaks(kickFlux, { floorRatio: 0.26, localMult: 1.85, minGapSec: 0.11 })
  const snareHits = pickPeaks(snareFlux, { floorRatio: 0.28, localMult: 1.95, minGapSec: 0.11 })
  const highHits = pickPeaks(highFlux, { floorRatio: 0.35, localMult: 1.85, minGapSec: 0.1 })
  const hatHits = pickPeaks(hatFlux, { floorRatio: 0.32, localMult: 1.85, minGapSec: 0.095 })

  const highEnergyRef = Math.max(1e-5, percentile(rawHighEnergy, 0.8))
  const crashHits = []
  for (const hit of highHits) {
    if (hit.s < 0.55) continue
    let preSum = 0
    let preCount = 0
    for (let f = Math.max(0, hit.frame - 12); f <= Math.max(0, hit.frame - 3); f++) {
      preSum += rawHighEnergy[f]
      preCount++
    }
    let postSum = 0
    let postCount = 0
    for (
      let f = Math.min(numFrames - 1, hit.frame + 6);
      f <= Math.min(numFrames - 1, hit.frame + 24);
      f++
    ) {
      postSum += rawHighEnergy[f]
      postCount++
    }
    const preEnergy = preCount ? preSum / preCount : 0
    const postEnergy = postCount ? postSum / postCount : 0

    if (postEnergy > preEnergy * 1.45 && postEnergy > highEnergyRef * 0.85) {
      const last = crashHits[crashHits.length - 1]
      if (last && hit.t - last.t < 1.2) {
        if (hit.s > last.s) {
          last.t = hit.t
          last.s = hit.s
        }
      } else {
        crashHits.push({ t: hit.t, s: hit.s, type: 'crash' })
      }
    }
  }

  const combined = [
    ...kickHits.map((h) => ({ t: h.t, s: h.s, type: 'kick' })),
    ...snareHits.map((h) => ({ t: h.t, s: h.s, type: 'snare' })),
    ...crashHits,
    ...hatHits.map((h) => ({ t: h.t, s: h.s, type: 'hat' })),
  ].sort((a, b) => a.t - b.t)

  const mergeWindow = 0.045
  const events = []
  for (const hit of combined) {
    const last = events[events.length - 1]
    if (last && hit.t - last.t < mergeWindow) {
      if (hit.type === 'crash' || last.type === 'crash') {
        last.type = 'crash'
        last.s = Math.max(last.s, hit.s)
        // Keep the earliest attack time so kick+crash downbeats stay right on the transient
        last.t = Math.min(last.t, hit.t)
      } else if (hit.s > last.s) {
        last.t = hit.t
        last.s = hit.s
        last.type = hit.type
      }
      continue
    }
    events.push({ ...hit })
  }

  for (const ev of events) {
    ev.t = Math.round(ev.t * 1000) / 1000
    ev.s = Math.round(ev.s * 1000) / 1000
  }

  onProgress?.(1, 'READY')
  return {
    bpm: tempo.bpm,
    beatInterval: tempo.beatInterval,
    offset: tempo.offset,
    duration,
    events,
  }
}

/**
 * Filter raw drum events for a given difficulty preset while keeping real drum onset times.
 *
 * @param {Array<{t:number, type:string, s:number}>} events
 * @param {{beatInterval:number, offset?:number}} tempo
 * @param {{useHats?:boolean, chartMinGap?:number, minGapBeats?:number, minStrength?:number}} preset
 */
export function filterEventsForDifficulty(events, tempo, preset = {}) {
  const useHats = Boolean(preset.useHats)
  const baseMinGap = preset.chartMinGap ?? 0.14
  const minGapBeats = preset.minGapBeats ?? 0
  const beatInterval = tempo?.beatInterval > 0 ? tempo.beatInterval : 0.5
  const minGap = Math.max(baseMinGap, beatInterval * minGapBeats)
  const minStrength = preset.minStrength ?? 0.32
  const crashFloor = Math.min(0.3, minStrength)

  const candidates = []
  for (const ev of events || []) {
    if (!ev || typeof ev.t !== 'number') continue
    if (ev.type === 'hat' && !useHats) continue

    const strength = ev.s ?? 1
    const floor = ev.type === 'crash' ? crashFloor : minStrength
    if (strength < floor) continue

    const priority = strength + (ev.type === 'crash' ? 0.35 : 0)
    candidates.push({ time: ev.t, type: ev.type, strength, priority })
  }

  // Pick strongest hits first (NMS) so a weak transient never blocks a real drum beat
  candidates.sort((a, b) => b.priority - a.priority || a.time - b.time)
  const selected = []
  for (const cand of candidates) {
    let conflict = false
    for (const kept of selected) {
      if (Math.abs(cand.time - kept.time) < minGap) {
        conflict = true
        break
      }
    }
    if (!conflict) {
      selected.push({ time: cand.time, type: cand.type, strength: cand.strength })
    }
  }

  selected.sort((a, b) => a.time - b.time)

  return {
    times: selected.map((n) => n.time),
    notes: selected,
    count: selected.length,
    firstNoteTime: selected.length ? selected[0].time : 0,
  }
}
