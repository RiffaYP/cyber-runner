// Drum-chart diagnostic for a real MP3 using the HPSS + spectral-flux engine.
//
// Usage:
//   node scripts/diagnose-mp3.mjs "public/songs/<song>.mp3" [easy|hard]

import fs from 'node:fs'
import path from 'node:path'
import { analyzeDrumTrack, filterEventsForDifficulty } from '../src/chart/drumAnalyzer.js'

let MPEGDecoder
try {
  ;({ MPEGDecoder } = await import('mpg123-decoder'))
} catch {
  console.error('Missing dependency. Install it with:  npm i -D mpg123-decoder')
  process.exit(1)
}

const MODES = {
  easy: { useHats: false, chartMinGap: 0.26, minGapBeats: 0.65, minStrength: 0.35 },
  hard: { useHats: true, chartMinGap: 0.13, minGapBeats: 0, minStrength: 0.25 },
}

const [file, modeArg = 'easy'] = process.argv.slice(2)
if (!file) {
  console.error('usage: node scripts/diagnose-mp3.mjs <file.mp3> [easy|hard]')
  process.exit(1)
}
const preset = MODES[modeArg] ?? MODES.easy

const buf = fs.readFileSync(file)
const decoder = new MPEGDecoder()
await decoder.ready
const { channelData, samplesDecoded, sampleRate } = decoder.decode(new Uint8Array(buf))
decoder.free()

const left = channelData[0]
const right = channelData[1] ?? left
const mono = new Float32Array(samplesDecoded)
for (let i = 0; i < samplesDecoded; i++) mono[i] = (left[i] + right[i]) * 0.5

const t0 = performance.now()
const analysis = analyzeDrumTrack(mono, sampleRate)
const elapsed = Math.round(performance.now() - t0)

const counts = { kick: 0, snare: 0, crash: 0, hat: 0 }
for (const ev of analysis.events) {
  if (counts[ev.type] !== undefined) counts[ev.type]++
}

const filtered = filterEventsForDifficulty(
  analysis.events,
  { beatInterval: analysis.beatInterval, offset: analysis.offset },
  preset,
)

console.log(`Decoded ${path.basename(file)}: ${analysis.duration.toFixed(1)}s @ ${sampleRate}Hz (HPSS ${elapsed}ms)`)
console.log(
  `Tempo: ${analysis.bpm.toFixed(2)} BPM, beat ${analysis.beatInterval.toFixed(4)}s, offset ${analysis.offset.toFixed(3)}s`,
)
console.log(
  `Raw events (${analysis.events.length}): kick ${counts.kick}, snare ${counts.snare}, crash ${counts.crash}, hat ${counts.hat}`,
)
console.log(
  `Chart (${modeArg}): ${filtered.count} notes (${(filtered.count / (analysis.duration / 60)).toFixed(0)}/min), first at ${filtered.firstNoteTime.toFixed(2)}s\n`,
)
console.log('First 20 chart notes:')
for (const n of filtered.notes.slice(0, 20)) {
  console.log(`  ${n.time.toFixed(3).padStart(7)}s  ${n.type.padEnd(6)}  strength=${n.strength.toFixed(2)}`)
}
