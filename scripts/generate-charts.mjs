// Offline generator for precomputed HPSS drum charts (Option A-2 Hybrid).
// Decodes each bundled MP3 via mpg123-decoder and writes public/charts/<id>.json.
//
// Usage: npm run generate-charts

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CONFIG } from '../src/config.js'
import { analyzeDrumTrack, filterEventsForDifficulty } from '../src/chart/drumAnalyzer.js'

const { MPEGDecoder } = await import('mpg123-decoder')

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const OUT_DIR = path.join(ROOT, 'public', 'charts')

const BUNDLED_FILES = {
  idontloveyou: 'public/songs/My Chemical Romance - I Don\'t Love You.mp3',
  dontlookbackinanger: 'public/songs/Oasis - Don\'t Look Back In Anger.mp3',
  masterofpuppets: 'public/songs/Metallica - Master of Puppets.mp3',
  sofaraway: 'public/songs/Avenged Sevenfold - So Far Away.mp3',
}

async function decodeMp3Mono(absPath) {
  const buf = fs.readFileSync(absPath)
  const decoder = new MPEGDecoder()
  await decoder.ready
  const { channelData, samplesDecoded, sampleRate } = decoder.decode(new Uint8Array(buf))
  decoder.free()
  const left = channelData[0]
  const right = channelData[1] ?? left
  const mono = new Float32Array(samplesDecoded)
  for (let i = 0; i < samplesDecoded; i++) mono[i] = (left[i] + right[i]) * 0.5
  return { mono, sampleRate }
}

fs.mkdirSync(OUT_DIR, { recursive: true })

for (const [songId, relPath] of Object.entries(BUNDLED_FILES)) {
  const absPath = path.join(ROOT, relPath)
  if (!fs.existsSync(absPath)) {
    console.warn(`[skip] Missing MP3: ${relPath}`)
    continue
  }

  const t0 = performance.now()
  const { mono, sampleRate } = await decodeMp3Mono(absPath)
  const analysis = analyzeDrumTrack(mono, sampleRate)
  const elapsedMs = Math.round(performance.now() - t0)

  const counts = { kick: 0, snare: 0, crash: 0, hat: 0 }
  for (const ev of analysis.events) {
    if (counts[ev.type] !== undefined) counts[ev.type]++
  }

  const tempo = { beatInterval: analysis.beatInterval, offset: analysis.offset }
  const easy = filterEventsForDifficulty(analysis.events, tempo, {
    ...CONFIG.difficulties.easy,
    minGapBeats: 0.65,
    minStrength: 0.35,
  })
  const hard = filterEventsForDifficulty(analysis.events, tempo, {
    ...CONFIG.difficulties.hard,
    chartMinGap: 0.13,
    minStrength: 0.25,
  })

  const payload = {
    version: 1,
    songId,
    bpm: Number(analysis.bpm.toFixed(2)),
    beatInterval: Number(analysis.beatInterval.toFixed(5)),
    offset: Number(analysis.offset.toFixed(4)),
    duration: Number(analysis.duration.toFixed(3)),
    source: 'precomputed-hpss',
    events: analysis.events,
  }

  const outPath = path.join(OUT_DIR, `${songId}.json`)
  fs.writeFileSync(outPath, JSON.stringify(payload))

  const mins = analysis.duration / 60
  console.log(`\n=== ${songId} (${path.basename(relPath)}) [${elapsedMs}ms] ===`)
  console.log(
    `BPM: ${payload.bpm} | duration: ${payload.duration.toFixed(1)}s | events: ${analysis.events.length} ` +
      `(kick ${counts.kick}, snare ${counts.snare}, crash ${counts.crash}, hat ${counts.hat})`,
  )
  console.log(
    `EASY: ${easy.count} notes (${(easy.count / mins).toFixed(0)}/min) | ` +
      `HARD: ${hard.count} notes (${(hard.count / mins).toFixed(0)}/min)`,
  )
  const preview = analysis.events
    .slice(0, 8)
    .map((e) => `${e.t.toFixed(2)}s:${e.type}`)
    .join(', ')
  console.log(`First 8 events: ${preview}`)
}
